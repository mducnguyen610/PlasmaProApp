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
  withClear,
  seenStamp,
  type SeenStamp,
} from './liveGuidance';
import { sample as readPatch } from './stampColor';
import { findStamps, luma } from './colorGrid';
import { stampLight, type StampLight } from './stampLight';
import { TRACE, traceStamp } from './stampTrace';
import { LIVE_STAMP_SIDE, MIN_STAMP_SIDE } from './markerQuality';
import { stampRegion } from './readFine';
import type { Motion } from './steadyHand';
import { refineCorners } from './stampRefine';
import { DEFAULT_FOCAL, stampPoses, trustedPoses, viewOf, type ViewAngle } from './viewAngle';
import { centerCrop, cropFrame, SQUARE_RATIO } from './square';
import type { Quad } from '../measure/stampCalibration';
import type { CameraView } from 'expo-camera';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { findNodeHandle, Platform } from 'react-native';

import { followAim, startAim, type Aim } from './aim';
import { CameraRefused, grabFrame, type SmallFrame } from './grabFrame';
import { getRecognizer } from '@/lib/ai';

import { bounded, focusWait, nextBias, nextMetering, NO_BIAS, type Bias, type Metering } from './metering';
import { cameraGate } from './cameraGate';
import { FRAME_TIMEOUT_MS } from './cameraRevival';
import { smoothDetection, type WoundDetection } from './woundDetect';

/** Chỉ ghi vào log gỡ lỗi, để biết khung xem có lúc sáng lúc tối không. */
const brightness = ({ data }: { data: ArrayLike<number> }) => {
  let sum = 0,
    n = 0;
  for (let i = 0; i + 2 < data.length; i += 4 * 97, n++) sum += luma(data[i], data[i + 1], data[i + 2]);
  return Math.round(sum / Math.max(1, n));
};

const meter =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<{
        meter(tag: number, x: number, y: number, focus: boolean): Promise<boolean>;
        upright?: (tag: number) => Promise<boolean>;
        /** Chống nháy theo điện 50 Hz. null: camera chưa mở xong. */
        antiband?: (tag: number) => Promise<boolean | null>;
      }>('PlasmaMetering')
    : null;

/** Có ở cả Android và iPhone. Expo Go và trình duyệt không có, khi đó camera giữ độ sáng tự động. */
const exposure =
  Platform.OS === 'web'
    ? null
    : requireOptionalNativeModule<{
        setBias?: (tag: number, ev: number) => Promise<boolean>;
        /** iPhone: lấy nét liên tục tại một điểm của khung xem. */
        focusAt?: (tag: number, x: number, y: number) => Promise<boolean>;
      }>('PlasmaMetering');

const TRACK_INTERVAL = 500;
/** Trên điện thoại khung nào cũng tìm tem: xen khung nhỏ không tìm tem thì vị trí tem thành cũ và viền xanh nhấp nháy. */
const SCAN_EVERY = Platform.OS === 'web' ? SCAN_INTERVAL : 0;
/** Trượt tem chưa quá mức này thì vẫn tránh khoanh vết quanh chỗ cũ của tem. */
const STAMP_HOLD_MS = 3000;
/** Nghỉ ít nhất một phần tư thời gian vừa xử lý, để máy chậm còn chỗ cho giao diện và không nóng lên. */
const rest = (spent: number, interval: number) => Math.max(60, interval - spent, Platform.OS === 'web' ? 0 : spent / 4);
/** Từ lúc gọi chụp khung tới lúc máy mở sáng, ước lượng. Dùng để khớp khung với cảm biến xoay. */
const EXPOSURE_DELAY_MS = 100;

/** Vị trí tem cũ hơn mức này thì máy có thể đã dịch, không dùng để lấy nét. */
const SHARP_SPOT_MS = 5000;
const CLEAR_MS = 2500;
/** Mỗi chừng này lại tìm cả khung một lần để thấy tem mới đưa vào. */
const FULL_SCAN_MS = 2500;
/** Máy dịch nhanh thì khung nhòe, bỏ qua. Nhưng khung cách nhau quá xa thì không tự chụp được. */
const SKIP_LIMIT_MS = 800;
/** Tem mờ ngần này khung liền dù máy yên thì lấy nét lại vào tem. */
const BLUR_RUN = 3;
const REFOCUS_MS = 5000;

const pause = (ms: number) => (ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : undefined);

/** Đọc một tem trên vùng cắt nét gấp đôi khung nhỏ. null: máy không có vùng cắt. */
async function closeStamp(frame: SmallFrame, quad: Quad, ratio: number) {
  const { width: w, height: h } = frame;
  const cut = centerCrop(w, h, ratio);
  const whole = quad.map(([x, y]) => [(cut.originX + x * cut.width) / w, (cut.originY + y * cut.height) / h]) as Quad;
  // Tính trên khung lớn gấp 10 để làm tròn không lệch vùng cắt.
  const region = stampRegion(whole, w * 10, h * 10);
  const box = [region.originX / w, region.originY / h, region.width / w, region.height / h].map((v) => v / 10);
  const raster = await frame.patch?.(box[0], box[1], box[2], box[3]);
  if (!raster) return null;
  const found = findStamps(raster, MIN_STAMP_SIDE);
  const clear = found.corners.length === 1;
  return {
    /** Thấy rõ khe tem. */
    clear,
    poses() {
      const fine = clear ? refineCorners(found.raster, found.corners[0]) : null;
      const corners = fine?.map(([x, y]) => [box[0] + x * box[2], box[1] + y * box[3]]) as Quad | undefined;
      return corners ? stampPoses(corners, w, h, frame.focal ?? DEFAULT_FOCAL) : [];
    },
  };
}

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
  motion?: Motion,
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
  /** Lệnh lấy nét gần nhất. Không xóa khi khung xem dừng, vì bấm chụp cũng làm khung xem dừng. */
  const focusedAt = useRef(-Infinity);
  /** Chỗ cần nét khi chụp: giữa tem vừa thấy. Giữ lại khi khung xem dừng. */
  const sharpSpot = useRef<{ x: number; y: number; at: number } | null>(null);
  /** Điểm cần lấy nét ở nhịp tới: người dùng vừa chạm, hoặc tem mờ kéo dài. */
  const wantFocus = useRef<{ x: number; y: number } | null>(null);
  const blurs = useRef(0);
  /** Lần gần nhất thấy rõ khe tem, tức là camera đang nét đúng chỗ. */
  const clearAt = useRef(-Infinity);
  /** Góc tem của khung gần nhất đọc được tem. Khung sau trượt thì vẫn biết tem ở quanh đó. */
  const stampsAt = useRef<{ corners: Quad[]; at: number } | null>(null);
  const near = useRef<{ corners: Quad[]; fullAt: number } | null>(null);
  const grabbedAt = useRef(-Infinity);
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
  const focusIphone = useCallback(
    (x: number, y: number) => {
      const tag = Platform.OS === 'ios' && exposure?.focusAt && camera.current && findNodeHandle(camera.current);
      if (tag) void exposure!.focusAt!(tag, x, y).catch(() => false);
    },
    [camera],
  );
  const aimAt = useCallback(
    (x: number, y: number) => {
      wantFocus.current = { x, y };
      focusIphone(x, y);
      aim.current = startAim([x, y], Date.now());
      lastTrack.current = 0;
      lastMeter.current = null;
      previous.current = null;
      setTracked(null);
      setAimView({ x, y, status: 'searching' });
    },
    [focusIphone],
  );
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
  /**
   * Android: khung vừa rồi thấy rõ khe tem thì chụp luôn, không ra lệnh lấy nét nữa. Chưa rõ thì lấy nét vào tem và chờ xong.
   * Chụp ngay sau lệnh lấy nét thì ảnh có thể không bao giờ về.
   */
  const focusShot = async () => {
    const spot = sharpSpot.current;
    const tag = meter && camera.current && findNodeHandle(camera.current);
    const clear = Date.now() - clearAt.current < CLEAR_MS;
    if (meter && tag != null && !clear && spot && Date.now() - spot.at < SHARP_SPOT_MS) {
      focusedAt.current = Date.now();
      await bounded(meter.meter(tag, spot.x, spot.y, true), 1500, false).catch(() => false);
    }
    await pause(focusWait(focusedAt.current, Date.now()));
  };
  /** Gọi ngay trước khi chụp. Ảnh giữ đúng chiều của khung xem dù máy đang nằm ngang mặt bàn. */
  const keepUpright = async () => {
    const tag = meter?.upright && camera.current && findNodeHandle(camera.current);
    if (tag != null) await bounded(meter!.upright!(tag), 500, false).catch(() => false);
  };

  const accept = useCallback(
    /** Trả về phần đo góc còn lại, vì phải chờ vùng cắt từ máy. */
    (frame: SmallFrame, takenAt: number): ((alive: () => boolean) => Promise<void>) | undefined => {
      let measure: ((alive: () => boolean) => Promise<void>) | undefined;
      // Gọi bộ dò qua giao diện WoundRecognizer (TR10); mô-đun không có trackFrame thì không bám.
      const track = getRecognizer().trackFrame;

      let visible = cropFrame(frame, ratio);
      // Dùng chung một lần lấy khung. Số tem xem trước không quyết định điều kiện chụp hay màu lưu.
      if (visible.width >= 320 && visible.channels === 4 && Date.now() - lastPreview.current >= SCAN_EVERY) {
        lastPreview.current = Date.now();
        const raster = visible;
        const known = near.current;
        const close = known && lastPreview.current - known.fullAt < FULL_SCAN_MS ? known.corners : undefined;
        const found = findStamps(raster, LIVE_STAMP_SIDE, true, close);
        const { corners } = found;
        near.current = corners.length ? { corners, fullAt: close ? known!.fullAt : lastPreview.current } : null;
        const uneven = corners.map((q) => readPatch(raster, q, LIVE_STAMP_SIDE)?.bad === true);
        lastChart.current = stampPreview(corners, uneven, Date.now(), found.raster);
        const seen = seenStamp(lastChart.current, raster.width);
        if (corners.length) {
          stampsAt.current = { corners, at: Date.now() };
          const at = (k: 0 | 1) => corners[0].reduce((sum, p) => sum + p[k], 0) / 4;
          sharpSpot.current = { x: at(0), y: at(1), at: Date.now() };
        }
        if (seen) lastSeen.current = seen;
        else lastChart.current.lost = lostReason(lastSeen.current, Date.now());
        lastLight.current = stampLight(raster, found, LIVE_STAMP_SIDE);
        setPreview({ scope, value: lastChart.current, light: lastLight.current });
        const change = nextBias(
          lastLight.current?.issue ?? null,
          bias.current,
          takenAt,
          Date.now(),
          lastLight.current?.room,
        );
        const changed = change.ev !== bias.current.ev;
        bias.current = change;
        if (changed) void applyBias(change.ev);
        // Bốn góc thô lệch góc nhìn tới gần 20 độ, nên chỉ đo trên góc đã khớp lại với bản vẽ tem. Tem nhòe mất khe thì không đo.
        const shown = lastChart.current;
        const due = !!angle?.due(Date.now());
        // Vùng cắt tốn thêm một lần giải nén, nên chỉ lấy khi cần góc hoặc khi khung nhỏ chưa rõ khe tem.
        const readStampAt = async (q: Quad, i: number) => {
          const vague = found.blurred[i] || !!shown.markers[i]?.issues.includes('unclear');
          const close = due || vague ? await closeStamp(frame, q, ratio).catch(() => null) : null;
          let poses = due ? (close?.poses() ?? []) : [];
          if (due && !poses.length && !found.blurred[i]) {
            const fine = refineCorners(found.raster, q);
            if (fine) poses = stampPoses(fine, raster.width, raster.height, frame.focal ?? DEFAULT_FOCAL);
          }
          poses = trustedPoses(poses, () => stampPoses(q, raster.width, raster.height, frame.focal ?? DEFAULT_FOCAL));
          return { poses, clear: close ? close.clear : !vague, checked: !!close };
        };
        const findMs = Date.now() - lastPreview.current;
        const light = lastLight.current;
        measure = async (alive) => {
          const began = Date.now();
          const reads = [];
          for (const [i, q] of corners.entries()) reads.push(await readStampAt(q, i));
          if (!alive()) return;
          const stamps = reads.map((r) => r.poses).filter((p) => p.length);
          const now = Date.now();
          if (reads.some((r) => r.clear)) {
            clearAt.current = now;
            blurs.current = 0;
          } else if (reads.some((r) => r.checked) && motion?.calm(now, 300)) {
            blurs.current++;
            if (blurs.current >= BLUR_RUN && now - focusedAt.current > REFOCUS_MS && sharpSpot.current) {
              wantFocus.current = { x: sharpSpot.current.x, y: sharpSpot.current.y };
              blurs.current = 0;
            }
          } else blurs.current = 0;
          if (reads.some((r) => r.checked && r.clear) && lastChart.current === shown) {
            lastChart.current = withClear(
              shown,
              reads.map((r) => r.clear),
            );
            setPreview({ scope, value: lastChart.current, light });
          }
          angle?.observe(stamps, takenAt, Date.now());
          if (!TRACE) return;
          traceStamp(corners.length ? 'found' : 'missed', frame.trace?.jpeg, {
            step: guideKey,
            ratio,
            takenAt,
            findMs,
            angleMs: Date.now() - began,
            grabMs: frame.trace?.grabMs,
            photo: frame.trace?.photo,
            size: [raster.width, raster.height],
            blurred: found.blurred,
            clear: reads.map((r) => r.clear),
            due,
            near: !!close,
            pose: stamps.map((s) => s.map((p) => ({ ...viewOf(p.normal), error: p.error }))),
            focal: frame.focal ?? DEFAULT_FOCAL,
            angle: angle?.read(Date.now()),
            angleDetail: angle?.detail(Date.now()),
            shotMs: frame.trace?.shotMs,
            ev: bias.current.ev,
            mean: brightness(raster),
            metered: lastMeter.current?.at,
            light,
            shown,
          });
        };
      }
      visible = trackingFrame(visible);
      const chart = lastChart.current;
      // Tem và độ yên lấy từ cùng một khung thì cùng một mốc giờ. Lệch vài mili giây là vị trí tem bị coi là cũ mỗi khi máy dịch.
      const at = measure && chart ? chart.at : Date.now();
      // Ô đỏ của tem không được tính là vết thương.
      const stamps = chart && at - chart.at < STAMP_TTL ? chart.corners : [];
      if (guideKey !== undefined) {
        const sharp =
          at - clearAt.current < CLEAR_MS ||
          (stamps.length > 0 && !chart!.markers.some((m) => m.issues.includes('unclear')));
        const next = inspectPreview(
          visible,
          prior.current,
          at,
          stamps,
          stamps.length > 0 && !!lastLight.current?.read,
          sharp,
        );
        prior.current = next;
        setGuide(next ? { scope, value: { ...next, band: luminanceGrid(cropFrame(visible, SQUARE_RATIO)) } } : null);
      }
      if (!track) return measure;
      // Dò vết tốn nhiều hơn phần còn lại. Trên điện thoại chỉ dò cách khung, kết quả vẫn mới hơn WOUND_MAX_AGE_MS.
      if (Platform.OS !== 'web' && at - lastTrack.current < TRACK_INTERVAL) return measure;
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
        return measure;
      }
      // Khung này trượt tem: ô đỏ và cam của tem không được thành vết.
      const held = stampsAt.current;
      const recent = !stamps.length && held && at - held.at < STAMP_HOLD_MS ? held.corners : [];
      const raw = track(visible.data, visible.width, visible.height, visible.channels, stamps, recent);
      // Giữ vị trí cũ một nhịp khi lỡ mất dấu để khung không nhấp nháy.
      const next = smoothDetection(previous.current, raw, 0.75);
      previous.current = next.found ? next : null;
      setTracked({ detection: next, at: Date.now() });
      return measure;
    },
    [angle, applyBias, guideKey, motion, ratio, scope],
  );

  useEffect(() => {
    previous.current = null;
    aim.current = null;
    lastMeter.current = null;
    wantFocus.current = null;
    near.current = null;
    stampsAt.current = null;
    blurs.current = 0;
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
    // Gắn lại camera thì phải đặt lại. iPhone tự chống nháy, không có lệnh để đặt.
    let banded: unknown = null;
    const sample = async () => {
      const current = camera.current;
      if (!current || shutter.current.locked) {
        alive = Date.now();
        return;
      }
      if (meter?.antiband && banded !== current) {
        const tag = findNodeHandle(current);
        const set = tag == null ? null : await bounded(meter.antiband(tag), 500, null).catch(() => false);
        if (set !== null) banded = current;
      }
      // Máy đang dịch nhanh: khung sẽ nhòe nên chưa dò.
      if (motion?.fast(Date.now()) && Date.now() - grabbedAt.current < SKIP_LIMIT_MS) return;
      if (meter) {
        const request = nextMetering(wantFocus.current, lastMeter.current, Date.now());
        if (request) {
          lastMeter.current = request;
          wantFocus.current = null;
          try {
            const tag = findNodeHandle(current);
            if (tag != null) {
              focusedAt.current = Date.now();
              await bounded(meter.meter(tag, request.x, request.y, true), 1100, false);
            }
          } catch {
            /* CameraX không hỗ trợ đo theo điểm, giữ chế độ tự động. */
          }
        }
      }
      if (cancelled || cameraGate.holding || shutter.current.locked || current !== camera.current) return;
      const usable = () => !cancelled && current === camera.current && !shutter.current.locked;
      const mayShoot = async () => {
        await pause(focusWait(focusedAt.current, Date.now()));
        return usable() && !cameraGate.holding;
      };
      const scan = Date.now() - lastPreview.current >= SCAN_EVERY;
      const asked = Date.now();
      grabbedAt.current = asked;
      const frame = await bounded<SmallFrame | null | 'stalled'>(
        // Từ chối lẻ tẻ thì thử lại. Từ chối liên tục quá lâu thì coi như camera đã dừng.
        cameraGate.track(Promise.resolve(grabFrame(current, scan, mayShoot))).catch((error: unknown) => {
          if (error instanceof CameraRefused) cameraGate.refused();
          if (error instanceof CameraRefused && Date.now() - alive >= FRAME_TIMEOUT_MS) return 'stalled';
          throw error;
        }),
        FRAME_TIMEOUT_MS,
        'stalled',
      );
      if (frame === 'stalled') {
        cameraGate.hung();
        if (usable()) onStall?.();
        return;
      }
      alive = Date.now();
      if (frame) {
        cameraGate.framed();
        onFrame?.();
      }
      if (frame && usable()) await accept(frame, Math.min(Date.now(), asked + EXPOSURE_DELAY_MS))?.(usable);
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
      if (!cancelled) focusIphone(0.5, 0.5);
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
        await new Promise((resolve) => setTimeout(resolve, rest(Date.now() - started, interval)));
      }
    };
    void loop();
    return () => {
      cancelled = true;
    };
  }, [
    accept,
    active,
    applyBias,
    camera,
    focusIphone,
    motion,
    onFrame,
    onStall,
    shutter,
    view.height,
    view.width,
    referenceUri,
  ]);

  return {
    waitForIdle,
    focusShot,
    keepUpright,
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
