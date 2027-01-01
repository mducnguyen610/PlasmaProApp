import { luminanceGrid } from './ghostFrame';
import {
  trackingFrame,
  inspectPreview,
  stampPreview,
  SCAN_INTERVAL,
  STAMP_TTL,
  type GuideSample,
  type StampPreview,
  lostReason,
  seenStamp,
  type SeenStamp,
} from './liveGuidance';
import { sample as readPatch } from './stampColor';
import { findStamps } from './colorGrid';
import { stampLight, type StampLight } from './stampLight';
import { TRACE, traceStamp } from './stampTrace';
import { LIVE_STAMP_SIDE } from './markerQuality';
import { refineCorners } from './stampRefine';
import { DEFAULT_FOCAL, stampNormal, viewOf, type ViewAngle } from './viewAngle';
import { cropFrame, SQUARE_RATIO } from './square';
import type { CameraView } from 'expo-camera';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { findNodeHandle, Platform } from 'react-native';

import { followAim, startAim, type Aim } from './aim';
import { CameraRefused, grabFrame, type SmallFrame } from './grabFrame';
import { getRecognizer } from '@/lib/ai';

import { bounded, nextBias, nextMetering, NO_BIAS, type Bias, type Metering } from './metering';
import { cameraGate } from './cameraGate';
import { FRAME_TIMEOUT_MS } from './cameraRevival';
import { coverMap, smoothDetection, type WoundDetection } from './woundDetect';

const meter =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<{
        meter(tag: number, x: number, y: number, focus: boolean): Promise<boolean>;
      }>('PlasmaMetering')
    : null;

/** Có ở cả Android và iPhone. Expo Go và trình duyệt không có, khi đó camera giữ độ sáng tự động. */
const exposure =
  Platform.OS === 'web'
    ? null
    : requireOptionalNativeModule<{ setBias?: (tag: number, ev: number) => Promise<boolean> }>('PlasmaMetering');

const TRACK_INTERVAL = 500;
/** Từ lúc gọi chụp khung tới lúc máy mở sáng, ước lượng. Dùng để khớp khung với cảm biến xoay. */
const EXPOSURE_DELAY_MS = 100;

/** Điểm chạm đang hiện trên khung xem. missed: chưa thấy bờ rõ ở điểm đó. */
export interface AimView {
  x: number;
  y: number;
  status: 'searching' | 'found' | 'missed';
}

export interface TrackedWound {
  detection: WoundDetection;
  at: number;
}

/** Bám theo vết thương trên khung xem trực tiếp. Lấy khung định kỳ: web đọc video, điện thoại chụp ảnh nhỏ im lặng. */
export function useWoundTracker(
  active: boolean,
  camera: RefObject<CameraView | null>,
  view: { width: number; height: number },
  shutter: RefObject<{ readonly locked: boolean }>,
  guideKey?: string,
  referenceUri?: string,
  ratio: number = SQUARE_RATIO,
  /** onFrame: vừa có khung. onStall: camera thôi trả khung. */
  health?: { onFrame: () => void; onStall: () => void },
  /** Có khi cần đo góc máy: chụp toàn vết. */
  angle?: ViewAngle,
) {
  const onFrame = health?.onFrame;
  const onStall = health?.onStall;
  const [tracked, setTracked] = useState<TrackedWound | null>(null);
  // A new step/reference must never register the last frame of the preceding step,
  // including the render before the sampling effect has had a chance to reset.
  const scope = useMemo(() => ({ active, guideKey, referenceUri }), [active, guideKey, referenceUri]);
  const [preview, setPreview] = useState<{ scope: typeof scope; value: StampPreview; light: StampLight | null } | null>(
    null,
  );
  const lastChart = useRef<StampPreview | null>(null);
  const lastLight = useRef<StampLight | null>(null);
  const lastSeen = useRef<SeenStamp | null>(null);
  const [guide, setGuide] = useState<{ scope: typeof scope; value: GuideSample & { band: Uint8Array | null } } | null>(
    null,
  );
  const prior = useRef<GuideSample | null>(null);
  const lastPreview = useRef(0);
  const lastTrack = useRef(0);
  const previous = useRef<WoundDetection | null>(null);
  const aim = useRef<Aim | null>(null);
  const lastMeter = useRef<Metering | null>(null);
  const bias = useRef<Bias>(NO_BIAS);
  const applyBias = useCallback(
    async (ev: number) => {
      // iPhone đổi thẳng trên camera của máy nên không cần khung xem, kể cả lúc rời buồng chụp.
      const tag = Platform.OS === 'ios' ? 0 : camera.current && findNodeHandle(camera.current);
      if (tag == null || !exposure?.setBias) return;
      await bounded(exposure.setBias(tag, ev), 1100, false).catch(() => false);
    },
    [camera],
  );
  // iPhone giữ mức bù sáng sau khi đóng camera. Trả về 0 để màn quét mã không bị tối theo.
  useEffect(
    () => () => {
      if (Platform.OS === 'ios') void applyBias(0);
    },
    [applyBias],
  );
  const [aimView, setAimView] = useState<AimView | null>(null);
  const aimAt = useCallback((x: number, y: number) => {
    aim.current = startAim([x, y], Date.now());
    lastTrack.current = 0;
    lastMeter.current = null;
    previous.current = null;
    setTracked(null);
    setAimView({ x, y, status: 'searching' });
  }, []);
  const pending = useRef<Promise<void> | null>(null);
  // Câu báo chưa thấy bờ tự tắt.
  useEffect(() => {
    if (aimView?.status !== 'missed') return;
    const timer = setTimeout(() => setAimView(null), 4000);
    return () => clearTimeout(timer);
  }, [aimView]);
  const waitForIdle = async () => {
    if (
      pending.current &&
      !(await bounded(
        pending.current.then(() => true),
        2500,
        false,
      ))
    ) {
      throw new Error('Camera đang bận. Giữ máy ổn định và thử lại.');
    }
  };

  const accept = useCallback(
    (frame: SmallFrame, takenAt: number) => {
      // Gọi bộ dò qua giao diện WoundRecognizer (TR10); mô-đun không có trackFrame thì không bám.
      const track = getRecognizer().trackFrame;

      let visible = cropFrame(frame, ratio);
      // Dùng chung một lần lấy khung. Số tem xem trước không quyết định điều kiện chụp hay màu lưu.
      if (visible.width >= 320 && visible.channels === 4 && Date.now() - lastPreview.current >= SCAN_INTERVAL) {
        lastPreview.current = Date.now();
        const raster = visible;
        const found = findStamps(raster, LIVE_STAMP_SIDE, true);
        const { corners } = found;
        const uneven = corners.map((q) => readPatch(raster, q, LIVE_STAMP_SIDE)?.bad === true);
        lastChart.current = stampPreview(corners, uneven, Date.now(), found.raster);
        const seen = seenStamp(lastChart.current, raster.width);
        if (seen) lastSeen.current = seen;
        else lastChart.current.lost = lostReason(lastSeen.current, Date.now());
        lastLight.current = stampLight(raster, found, LIVE_STAMP_SIDE);
        setPreview({ scope, value: lastChart.current, light: lastLight.current });
        const change = nextBias(lastLight.current?.issue ?? null, bias.current, takenAt, Date.now());
        if (change) {
          bias.current = change;
          void applyBias(change.ev);
        }
        // Bốn góc thô lệch góc nhìn tới gần 20 độ, nên chỉ đo trên góc đã khớp lại với bản vẽ tem. Tem nhòe mất khe thì không đo.
        const normals = corners
          .map((q, i) => {
            const fine = found.blurred[i] ? null : refineCorners(found.raster, q);
            return fine && stampNormal(fine, raster.width, raster.height, frame.focal ?? DEFAULT_FOCAL);
          })
          .filter((n) => n !== null);
        angle?.observe(normals, takenAt, Date.now());
        if (TRACE)
          traceStamp(corners.length ? 'found' : 'missed', frame.trace?.jpeg, {
            step: guideKey,
            ratio,
            takenAt,
            findMs: Date.now() - lastPreview.current,
            grabMs: frame.trace?.grabMs,
            photo: frame.trace?.photo,
            size: [raster.width, raster.height],
            blurred: found.blurred,
            pose: normals.map(viewOf),
            angle: angle?.read(Date.now()),
            shotMs: frame.trace?.shotMs,
            ev: bias.current.ev,
            light: lastLight.current,
            shown: lastChart.current,
          });
      }
      visible = trackingFrame(visible);
      const at = Date.now();
      const chart = lastChart.current;
      // Ô đỏ của tem không được tính là vết thương.
      const stamps = chart && at - chart.at < STAMP_TTL ? chart.corners : [];
      if (guideKey !== undefined) {
        const next = inspectPreview(visible, prior.current, at, stamps, stamps.length > 0 && !!lastLight.current?.read);
        prior.current = next;
        setGuide(next ? { scope, value: { ...next, band: luminanceGrid(cropFrame(visible, SQUARE_RATIO)) } } : null);
      }
      if (!track) return;
      // Dò vết tốn nhiều hơn phần còn lại. Trên điện thoại chỉ dò cách khung, kết quả vẫn mới hơn WOUND_MAX_AGE_MS.
      if (Platform.OS !== 'web' && at - lastTrack.current < TRACK_INTERVAL) return;
      lastTrack.current = at;
      if (aim.current) {
        const before = aim.current;
        const step = followAim(before, visible, stamps, at);
        aim.current = step.aim;
        if (step.aim && step.detection) {
          previous.current = smoothDetection(previous.current, step.detection, 0.75);
          setTracked({ detection: previous.current, at: Date.now() });
          setAimView({ x: step.aim.point[0], y: step.aim.point[1], status: 'found' });
        } else if (!step.aim) {
          previous.current = null;
          setAimView(before.seen === null ? { x: before.point[0], y: before.point[1], status: 'missed' } : null);
        }
        return;
      }
      const raw = track(visible.data, visible.width, visible.height, visible.channels, stamps);
      // Giữ vị trí cũ một nhịp khi lỡ mất dấu để khung không nhấp nháy.
      const next = smoothDetection(previous.current, raw, 0.75);
      previous.current = next.found ? next : null;
      setTracked({ detection: next, at: Date.now() });
    },
    [angle, applyBias, guideKey, ratio, scope],
  );

  useEffect(() => {
    previous.current = null;
    aim.current = null;
    lastMeter.current = null;
    lastPreview.current = 0;
    lastTrack.current = 0;
    lastChart.current = null;
    lastLight.current = null;
    lastSeen.current = null;
    prior.current = null;
    if (!active) return;
    let cancelled = false;
    const interval = Platform.OS === 'web' ? 120 : 300;
    let alive = Date.now();
    const sample = async () => {
      const current = camera.current;
      if (!current || shutter.current.locked) {
        alive = Date.now();
        return;
      }
      if (meter && view.width && view.height) {
        const d = previous.current;
        const point = aim.current
          ? { x: aim.current.point[0], y: aim.current.point[1] }
          : d?.found && d.center
            ? coverMap(d.width, d.height, view.width, view.height).toViewNormalized(d.center.x, d.center.y)
            : null;
        const request = nextMetering(point, lastMeter.current, Date.now());
        if (request) {
          lastMeter.current = request;
          try {
            const tag = findNodeHandle(current);
            if (tag != null) {
              if (request.focus) setTracked(null);
              await bounded(meter.meter(tag, request.x, request.y, request.focus), 1100, false);
            }
          } catch {
            /* CameraX không hỗ trợ đo theo điểm, giữ chế độ tự động. */
          }
        }
      }
      if (cancelled || cameraGate.holding || shutter.current.locked || current !== camera.current) return;
      const scan = Date.now() - lastPreview.current >= SCAN_INTERVAL;
      const asked = Date.now();
      const frame = await bounded<SmallFrame | null | 'stalled'>(
        // Từ chối lẻ tẻ thì thử lại. Từ chối liên tục quá lâu thì coi như camera đã dừng.
        cameraGate.track(Promise.resolve(grabFrame(current, scan))).catch((error: unknown) => {
          if (error instanceof CameraRefused) cameraGate.refused();
          if (error instanceof CameraRefused && Date.now() - alive >= FRAME_TIMEOUT_MS) return 'stalled';
          throw error;
        }),
        FRAME_TIMEOUT_MS,
        'stalled',
      );
      if (frame === 'stalled') {
        cameraGate.hung();
        if (!cancelled && current === camera.current && !shutter.current.locked) onStall?.();
        return;
      }
      alive = Date.now();
      if (frame) {
        cameraGate.framed();
        onFrame?.();
      }
      if (frame && !cancelled && current === camera.current && !shutter.current.locked)
        accept(frame, Math.min(Date.now(), asked + EXPOSURE_DELAY_MS));
    };
    const loop = async () => {
      await Promise.resolve();
      if (!cancelled) {
        setTracked(null);
        setPreview(null);
        setGuide(null);
        setAimView(null);
      }
      // Camera vừa gắn lại thì độ sáng về mặc định trên Android, còn iPhone giữ mức của lần mở trước.
      if (!cancelled && (bias.current.ev || Platform.OS === 'ios')) await applyBias(bias.current.ev);
      while (!cancelled) {
        const started = Date.now();
        if (!pending.current && !shutter.current.locked) {
          pending.current = sample()
            .catch(() => {
              /* thử lại ở khung sau */
            })
            .finally(() => {
              pending.current = null;
            });
          await pending.current;
        }
        await new Promise((resolve) => setTimeout(resolve, Math.max(60, interval - (Date.now() - started))));
      }
    };
    void loop();
    return () => {
      cancelled = true;
    };
  }, [accept, active, applyBias, camera, onFrame, onStall, shutter, view.height, view.width, referenceUri]);

  return {
    waitForIdle,
    guide: active && guide?.scope === scope ? guide.value : null,
    preview: active && preview?.scope === scope ? preview.value : null,
    /** Mức sáng đọc từ tem, cùng thời điểm với preview. */
    light: active && preview?.scope === scope ? preview.light : null,
    tracked: active ? tracked : null,
    aim: active ? aimView : null,
    aimAt,
    /** Điểm vết bác sĩ đã chỉ, đọc ngay lúc bấm chụp. */
    aimPoint: () => aim.current?.point ?? null,
  };
}
