import { luminanceGrid } from './ghostFrame';
import { colorGrids } from './colorGrid';
import { trackingFrame, inspectPreview, stampPreview, SCAN_INTERVAL, STAMP_TTL, type GuideSample, type StampPreview } from './liveGuidance';
import { sample as readPatch } from './stampColor';
import { LIVE_STAMP_SIDE } from './markerQuality';
import { squareFrame } from './square';
import type { CameraView } from 'expo-camera';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { findNodeHandle, Platform } from 'react-native';

import { base64ToBytes, grabFrame, type SmallFrame } from './grabFrame';
import { getRecognizer } from '@/lib/ai';

import { bounded, nextMetering, type Metering } from './metering';
import { coverMap, smoothDetection, type WoundDetection } from './woundDetect';

const meter = Platform.OS === 'android' ? requireOptionalNativeModule<{
  meter(tag: number, x: number, y: number, focus: boolean): Promise<boolean>;
}>('PlasmaMetering') : null;

const TRACK_INTERVAL = 500;

export interface TrackedWound { detection: WoundDetection; at: number }

/**
 * Bám theo vết thương trên khung xem trực tiếp.
 * - AR: khung nhỏ đến từ phiên AR (pushBase64Frame).
 * - Camera thường: lấy khung định kỳ (web đọc video, Expo Go chụp ảnh nhỏ im lặng).
 */
export function useWoundTracker(active: boolean, mode: 'ar' | 'camera', camera: RefObject<CameraView | null>,
  view: { width: number; height: number }, shutter: RefObject<{ readonly locked: boolean }>, guideKey?: string, referenceUri?: string) {
  const [tracked, setTracked] = useState<TrackedWound | null>(null);
  // A new step/reference must never register the last frame of the preceding step,
  // including the render before the sampling effect has had a chance to reset.
  const scope = useMemo(() => ({active, mode, guideKey, referenceUri}), [active, mode, guideKey, referenceUri]);
  const [preview, setPreview] = useState<{scope: typeof scope; value: StampPreview} | null>(null);
  const lastChart = useRef<StampPreview | null>(null);
  const [guide, setGuide] = useState<{scope: typeof scope; value: GuideSample & {band:Uint8Array|null}} | null>(null);
  const prior = useRef<GuideSample | null>(null);
  const lastPreview = useRef(0);
  const lastTrack = useRef(0);
  const previous = useRef<WoundDetection | null>(null);
  const pending = useRef<Promise<void> | null>(null);
  const waitForIdle = async () => {
    if (pending.current && !await bounded(pending.current.then(() => true), 2500, false)) {
      throw new Error('Camera đang bận. Giữ máy ổn định và thử lại.');
    }
  };
  const busy = useRef(false);

  const accept = useCallback((frame: SmallFrame) => {
    // Gọi bộ dò qua giao diện WoundRecognizer (TR10); mô-đun không có trackFrame thì không bám.
    const track = getRecognizer().trackFrame;

    let visible = squareFrame(frame);
    // Dùng chung một lần lấy khung. Số tem xem trước không quyết định điều kiện chụp hay màu lưu.
    if (visible.width>=320 && visible.channels===4 && (mode === 'ar' || Date.now()-lastPreview.current>=SCAN_INTERVAL)) {
      lastPreview.current=Date.now();
      const raster = visible;
      const corners = colorGrids(raster, LIVE_STAMP_SIDE);
      const uneven = corners.map(q => readPatch(raster,q,LIVE_STAMP_SIDE)?.bad === true);
      lastChart.current = stampPreview(corners,uneven,Date.now(),raster);
      setPreview({scope, value: lastChart.current});
    }
    visible = trackingFrame(visible);
    const at=Date.now();
    const chart=lastChart.current;
    // Ô đỏ của tem không được tính là vết thương.
    const stamps=chart && at-chart.at<STAMP_TTL ? chart.corners : [];
    if (guideKey !== undefined) {
      const next=inspectPreview(visible, prior.current, at, stamps);
      prior.current=next;
      setGuide(next ? {scope, value: {...next,band:luminanceGrid(visible)}} : null);
    }
    if (!track) return;
    // Dò vết tốn nhiều hơn phần còn lại. Trên điện thoại chỉ dò cách khung, kết quả vẫn mới hơn WOUND_MAX_AGE_MS.
    if (Platform.OS !== 'web' && at - lastTrack.current < TRACK_INTERVAL) return;
    lastTrack.current = at;
    const raw = track(visible.data, visible.width, visible.height, visible.channels, stamps);
    // Giữ vị trí cũ một nhịp khi lỡ mất dấu để khung không nhấp nháy.
    const next = smoothDetection(previous.current, raw, 0.75);
    previous.current = next.found ? next : null;
    setTracked({ detection: next, at: Date.now() });
  }, [guideKey, mode, scope]);

  const pushBase64Frame = useCallback((frame: { width: number; height: number; channels: number; data: string }) => {
    if (!active || mode !== 'ar' || busy.current) return;
    busy.current = true;
    try { accept({ ...frame, data: base64ToBytes(frame.data) }); } catch { /* bỏ qua khung lỗi */ } finally { busy.current = false; }
  }, [accept, active, mode]);

  useEffect(() => {
    previous.current = null;
    lastPreview.current=0;
    lastTrack.current=0;
    lastChart.current=null;
    prior.current=null;
    if (!active) return;
    let cancelled = false;
    const interval = Platform.OS === 'web' ? 120 : 300;
    let last: Metering | null = null;
    const sample = async () => {
      const current = camera.current;
      if (!current || shutter.current.locked) return;
      if (meter && view.width && view.height) {
        const d = previous.current;
        const point = d?.found && d.center
          ? coverMap(d.width, d.height, view.width, view.height).toViewNormalized(d.center.x, d.center.y)
          : null;
        const request = nextMetering(point, last, Date.now());
        if (request) {
          last = request;
          try {
            const tag = findNodeHandle(current);
            if (tag != null) {
              if (request.focus) setTracked(null);
              await bounded(meter.meter(tag, request.x, request.y, request.focus), 1100, false);
            }
          } catch { /* CameraX không hỗ trợ đo theo điểm, giữ chế độ tự động. */ }
        }
      }
      if (cancelled || shutter.current.locked || current !== camera.current) return;
      const scan = Date.now()-lastPreview.current>=SCAN_INTERVAL;
      const frame = await grabFrame(current,scan);
      if (frame && !cancelled && current === camera.current && !shutter.current.locked) accept(frame);
    };
    const loop = async () => {
      await Promise.resolve();
      if (!cancelled) { setTracked(null); setPreview(null); setGuide(null); }
      if (mode !== 'camera') return;
      while (!cancelled) {
        const started = Date.now();
        if (!pending.current && !shutter.current.locked) {
          pending.current = sample().catch(() => { /* thử lại ở khung sau */ })
            .finally(() => { pending.current = null; });
          await pending.current;
        }
        await new Promise(resolve => setTimeout(resolve, Math.max(60, interval - (Date.now() - started))));
      }
    };
    void loop();
    return () => { cancelled = true; };
  }, [accept, active, camera, mode, shutter, view.height, view.width, referenceUri]);

  return {
    waitForIdle,
    guide: active && guide?.scope === scope ? guide.value : null,
    preview: active && preview?.scope === scope ? preview.value : null,
    tracked: active ? tracked : null,
    pushBase64Frame,
  };
}
