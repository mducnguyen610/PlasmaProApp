import { useCameraPermissions, type CameraView } from 'expo-camera';
import * as Crypto from 'expo-crypto';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import type { ARCaptureData } from './ar';
import { inspectCapabilities } from './capabilities';
import { captureGate, createShutter, gateRecord, guardedCapture, lightOk, type GateRecord } from './gate';
import { STAMP_TTL } from './liveGuidance';
import { assessCapture, WOUND_MAX_AGE_MS } from './readiness';
import type { DeviceCapabilities } from './types';
import { frameMirrored } from './grabFrame';
import { useWoundTracker } from './useWoundTracker';
import { aimFrom, createViewAngle, type Toward, type View } from './viewAngle';
import { traceStamp } from './stampTrace';
import { observeRotation, waitSteady } from './observeRotation';
import { createMotion } from './steadyHand';
import { waitForFrame } from './waitForFrame';
import { cropPhoto, discardShot } from './cropPhoto';
import { awaitShot, SHOT_TIMEOUT_MS } from './cameraRevival';
import { cameraGate } from './cameraGate';
import { useCameraRevival } from './useCameraRevival';
import { discardTempPhoto } from './tempPhoto';
import { SQUARE_RATIO, WHOLE_RATIO } from './square';
import { isWhole, nearEdge, type Mode } from './protocol';
import { useGhostFrame, usePhotoReference } from './useGhostFrame';
import { cameraGuidance, registerFrame } from './cameraGuidance';
import { localDay } from '../plan/course';
import type { PickedPhoto } from '../images/photos';

/** Ảnh vừa qua cổng điều kiện. Chưa thuộc hồ sơ nào: màn gọi giữ trong bộ nhớ cho tới khi lưu hoặc hủy. */
export type CapturedPhoto = PickedPhoto & {
  imageSource: 'live_camera' | 'gallery';
  takenAt: string | null;
  /** Chỉ có khi mở lại bản nháp chụp bằng AR ở bản trước. */
  ar?: ARCaptureData;
  sessionId: string;
  gate: GateRecord;
  shutter?: import('./types').CaptureMetadata['shutter'];
  /** Điểm vết bác sĩ đã chạm trên khung xem, tọa độ 0..1 của ảnh này. */
  target?: [number, number];
  /** Góc máy so với mặt tem lúc bấm, độ. */
  viewAngle?: View;
};

export interface CaptureOptions {
  scanEdge?: import('./ghostFrame').Edge;
  onCaptured: (photo: CapturedPhoto) => void | Promise<void>;
  onCapabilities?: (capabilities: DeviceCapabilities) => void;
  prefer?: 'camera' | 'library';
  primaryPhoto?: boolean;
  previous?: string;
  mode?: Mode;
  guideIndex?: number;
  /** Góc của ảnh chính diện đã nhận, làm mốc cho bốn góc còn lại. */
  frontView?: View;
  instruction?: string;
  compact?: boolean;
  /** Đang kiểm tra ảnh vừa chụp và guideIndex đã là góc kế: cho ngắm tiếp trong lúc chờ. */
  lookAhead?: boolean;
}

export type CapturePhase = 'inactive' | 'permission' | 'idle' | 'opening' | 'blocked' | 'ready' | 'capturing' | 'error';

export function useCaptureCamera({
  onCaptured,
  onCapabilities,
  prefer,
  primaryPhoto,
  previous,
  scanEdge,
  mode = 'standard',
  guideIndex,
  frontView,
  instruction = 'Hướng camera vào vết thương',
  compact = false,
  lookAhead = false,
}: CaptureOptions) {
  const scan = mode === 'sections';
  const [permission, requestPermission, refreshPermission] = useCameraPermissions();
  const focused = useIsFocused();
  const camera = useRef<CameraView>(null);
  const session = useRef('');
  const generation = useRef(0);
  const shutter = useRef(createShutter());
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Từ lúc bấm tới khi có ảnh. Sau đó máy có thể dịch, chỉ còn kiểm tra ảnh. */
  const [shooting, setShooting] = useState(false);
  const [error, setError] = useState('');
  // Lỗi camera theo bảng sự cố chung (errorCatalog), có nút xử lý ngay.
  const [issueCode, setIssueCode] = useState<'camera_denied' | 'camera_unavailable' | 'camera_silent' | null>(null);
  /** Thôi chờ ảnh đang chụp khi camera bị ngắt. */
  const interruptShot = useRef<(() => void) | null>(null);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [view, setView] = useState({ width: 0, height: 0 });

  const [primary, setPrimary] = useState<{ uri: string } | null>(null);
  /** Góc ảnh chính diện vừa chụp. Có ngay trong lúc kiểm tra ảnh để vòng đích không nhảy khi ảnh được nhận. */
  const [shotFront, setShotFront] = useState<View | null>(null);
  const front = shotFront ?? frontView ?? null;
  const comparePrimary = compact && isWhole(mode) && !!guideIndex && focused && active && live;
  const { reference, dispatch, grid } = useGhostFrame(compact && scan ? previous : undefined, scanEdge);
  // Khung ngắm, bộ dò và ảnh lưu dùng cùng một tỷ lệ: thấy gì trên khung thì có đúng phần đó trong ảnh.
  const ratio = compact && !scan ? WHOLE_RATIO : SQUARE_RATIO;
  const guideKey = guideIndex === undefined ? undefined : `${mode}:${guideIndex}`;
  const revival = useCameraRevival(live && focused && active, !ready && !busy, {
    onReopen: () => {
      generation.current++;
      setReady(false);
    },
    onDead: () => {
      generation.current++;
      setPrimary(null);
      setLive(false);
      setReady(false);
      setIssueCode('camera_silent');
    },
  });
  const { healthy, revive } = revival;
  const liveVisible = revival.shown;
  const [angle] = useState(createViewAngle);
  const [motion] = useState(createMotion);
  const measuring = compact && isWhole(mode) && guideIndex !== undefined;
  // Ảnh đã có, chỉ còn kiểm tra: khung ngắm chạy tiếp để bác sĩ đưa máy tới góc kế. Nút chụp vẫn khóa tới khi kiểm xong.
  // Giữ tới hết lượt, vì tắt khung ngắm giữa chừng là mất cả giây để đọc lại tem.
  const [released, setReleased] = useState(false);
  if (released ? !busy : lookAhead && busy && !shooting) setReleased(!released);
  const working = busy && !released;
  // Đo góc chờ đọc tem xong, vì hai việc giành nhau bộ xử lý. Hình xem trước và lời hướng dẫn vẫn chạy.
  const tracking = liveVisible && ready && !busy;
  const tracker = useWoundTracker(
    tracking,
    camera,
    view,
    shutter,
    guideKey,
    previous,
    ratio,
    { onFrame: healthy, onStall: revive },
    measuring ? angle : undefined,
    motion,
  );
  useLayoutEffect(() => {
    angle.from(front);
    if (guideIndex !== undefined) angle.aim(guideIndex);
  }, [angle, guideIndex, front]);
  // Giữ cảm biến và góc đã theo dõi trong lúc chụp và kiểm tra ảnh. Xóa đi thì ngay sau mỗi ảnh app phải đoán lại hướng nghiêng
  // từ một khung, mà một khung thường khớp được với hai hướng đối nhau.
  const sensing = liveVisible && ready;
  useEffect(() => {
    if (!sensing) return;
    const stop = observeRotation((rate, at) => {
      motion.rotate(rate, Date.now(), at);
      if (measuring) angle.rotate(rate, at);
    });
    return () => {
      stop();
      angle.reset();
    };
  }, [angle, measuring, motion, sensing]);
  // Chỉ vẽ lại khi đổi kết luận, không theo từng nhịp cảm biến.
  const angleKey = useSyncExternalStore(
    angle.subscribe,
    () => {
      const s = measuring && tracking ? angle.status(Date.now()) : null;
      return s && (s.inside ? 'inside' : s.toward);
    },
    () => null,
  );
  const quiet = useSyncExternalStore(
    motion.subscribe,
    () => (tracking ? motion.quiet(Date.now()) : null),
    () => null,
  );
  const primaryGrid = usePhotoReference(comparePrimary ? primary?.uri : undefined)?.grid ?? null;
  const band = tracker.guide?.band ?? null;
  const registered = useMemo(
    () => registerFrame(grid, primaryGrid, band, reference.edge),
    [grid, primaryGrid, band, reference.edge],
  );
  const clock = Math.max(now, tracker.tracked?.at ?? 0, tracker.guide?.at ?? 0, tracker.preview?.at ?? 0);
  const liveWound =
    tracker.tracked && clock - tracker.tracked.at <= WOUND_MAX_AGE_MS ? tracker.tracked.detection : null;
  const assessAt = (now: number) =>
    assessCapture({
      wound: liveWound,
      woundAt: tracker.tracked?.at ?? null,
      now,
      stamp: tracker.preview && now - tracker.preview.at < STAMP_TTL ? tracker.light : null,
    });
  const gate = captureGate({ cameraReady: liveVisible && ready, checks: assessAt(clock) });
  // Hàm chụp đọc cổng mới nhất qua ref (không dùng giá trị cũ của lần vẽ trước).
  const checkNow = () => captureGate({ cameraReady: liveVisible && ready, checks: assessAt(Date.now()) });
  const gateRef = useRef(checkNow);
  useLayoutEffect(() => {
    gateRef.current = checkNow;
  });
  useEffect(() => {
    if (!liveVisible) return;
    const timer = setInterval(() => setNow(Date.now()), 400);
    return () => clearInterval(timer);
  }, [liveVisible]);
  useLayoutEffect(() => {
    generation.current++;
  }, [guideKey, previous]);
  useFocusEffect(
    useCallback(
      () => () => {
        generation.current++;
        interruptShot.current?.();
        setPrimary(null);
        setLive(false);
        setReady(false);
      },
      [],
    ),
  );
  useEffect(() => {
    let alive = true;
    inspectCapabilities(permission?.status ?? 'unknown')
      .then((c) => {
        if (alive) onCapabilities?.(c);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [permission?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
      if (state !== 'active') {
        setPrimary(null);
        setReady(false);
        generation.current++;
        interruptShot.current?.();
      }
      if (state === 'active') {
        // Quay lại ứng dụng thì thử mở lại từ đầu.
        healthy();
        setIssueCode((code) => (code === 'camera_silent' ? null : code));
        void refreshPermission()
          .then((perm) => {
            if (perm.granted && mounted.current) setIssueCode((code) => (code === 'camera_denied' ? null : code));
          })
          .catch(() => undefined);
      }
      if (state === 'background') {
        setLive(false);
        session.current = Crypto.randomUUID();
      }
    });
    return () => {
      sub.remove();
    };
  }, [healthy, refreshPermission]);

  const onCameraReady = useCallback(() => {
    const token = generation.current;
    void waitForFrame()
      .then(() => {
        if (mounted.current && token === generation.current) setReady(true);
      })
      .catch(() => {
        if (mounted.current && token === generation.current) {
          setLive(false);
          setReady(false);
          setIssueCode('camera_unavailable');
        }
      });
  }, []);
  const onCameraError = useCallback(() => {
    setLive(false);
    setReady(false);
    setIssueCode('camera_unavailable');
  }, []);

  const start = async () => {
    if (!mounted.current || inFlight.current || (live && !issueCode)) return;
    setError('');
    setBlocked([]);
    setIssueCode(null);
    healthy();
    try {
      const perm = permission?.granted ? permission : await requestPermission();
      if (!mounted.current) return;
      if (!perm.granted) {
        setIssueCode('camera_denied');
        return;
      }
      generation.current++;
      session.current = Crypto.randomUUID();
      setReady(false);
      setLive(true);
    } catch {
      setIssueCode('camera_unavailable');
    }
  };

  // Đợi màn hình có tiêu điểm. Không gọi requestPermission khi tự mở hoặc trở về từ Cài đặt.
  useEffect(() => {
    if ((!compact && prefer !== 'camera') || !permission?.granted || !focused || !active || live || issueCode || busy)
      return;
    const frame = requestAnimationFrame(() => {
      generation.current++;
      session.current = Crypto.randomUUID();
      setReady(false);
      setLive(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [compact, prefer, permission?.granted, focused, active, live, issueCode, busy]);

  // Đường chụp duy nhất.
  const take = async (autoHoldMs?: number) => {
    if (!mounted.current || busy || inFlight.current || shutter.current.locked) return;
    inFlight.current = true;
    traceStamp('gate', undefined, { shutter: autoHoldMs ? 'auto' : 'manual' });
    setError('');
    setBlocked([]);
    setBusy(true);
    setShooting(true);
    let viewAtShot: View | null = null;
    const token = generation.current;
    // Đọc trước khi khung xem dừng, vì lúc đó điểm chạm bị xóa.
    const aimed = scan ? null : tracker.aimPoint();
    const target: [number, number] | undefined = aimed
      ? [frameMirrored() ? 1 - aimed[0] : aimed[0], aimed[1]]
      : undefined;
    try {
      const out = await guardedCapture(
        shutter.current,
        () => gateRef.current(),
        async (g) => {
          // Chờ vòng lấy khung bám vết thương dừng hẳn trước khi chụp ảnh thật.
          // Chờ tay yên cùng lúc, không nối đuôi, để ảnh tới sớm hơn.
          const settle = async () => {
            if (Platform.OS === 'android') {
              await tracker.waitForIdle();
              await tracker.focusShot();
            } else await new Promise((resolve) => setTimeout(resolve, Platform.OS === 'web' ? 50 : 450));
          };
          await waitSteady(settle());
          await waitForFrame();
          await tracker.keepUpright();
          if (!mounted.current || token !== generation.current || !camera.current)
            throw new Error('Camera chưa sẵn sàng.');
          const capturedAt = new Date().toISOString();
          // Busy pauses preview tracking. Recheck the age of the frame that armed this shot.
          if (autoHoldMs && !lightOk(checkNow())) throw new Error('Điều kiện đã thay đổi. Hãy căn lại ảnh.');
          viewAtShot = measuring ? angle.read(Date.now()) : null;
          traceStamp('gate', undefined, { shotView: viewAtShot, aim: aimFrom(guideIndex ?? 0, front) });
          const shot = await awaitShot(
            cameraGate.track(
              camera.current.takePictureAsync({
                quality: 1,
                imageType: 'jpg',
                exif: false,
                skipProcessing: false,
              }),
            ),
            SHOT_TIMEOUT_MS,
            (interrupt) => {
              interruptShot.current = interrupt;
            },
            (late) => {
              if (late?.uri) void discardTempPhoto([late.uri]);
            },
          );
          interruptShot.current = null;
          if (shot.kind === 'interrupted') return null;
          if (shot.kind === 'timeout') {
            cameraGate.hung();
            revive();
            throw new Error('Camera chưa trả về ảnh. Hãy chụp lại.');
          }
          healthy();
          const picture = shot.value;
          setShooting(false);
          if (!picture?.uri) throw new Error('Camera chưa trả về ảnh.');
          // Ảnh nằm ngang mà cắt theo khung dọc thì mất hai mép, tem ở mép bị cắt theo.
          if (Platform.OS === 'android' && picture.width > picture.height) {
            await discardTempPhoto([picture.uri]);
            throw new Error('Ảnh bị xoay ngang. Hãy dựng đầu máy lên một chút rồi chụp lại.');
          }
          return {
            g,
            capturedAt,
            photo: {
              uri: picture.uri,
              ext: 'jpg' as const,
              captureDate: localDay(capturedAt),
              width: picture.width,
              height: picture.height,
              sourceDateKnown: true,
            },
          };
        },
      );
      if (!out.ok) {
        if (out.reason === 'blocked') setBlocked(out.gate?.reasons ?? []);
        return;
      }
      // Bị ngắt giữa chừng: chưa có ảnh, camera tự mở lại khi quay về.
      if (!out.value) return;
      const { g, capturedAt } = out.value;
      const photo = await cropPhoto(out.value.photo, ratio);
      if (token !== generation.current || !mounted.current) {
        await discardShot(photo);
        return;
      }
      // Giữ phiên camera và khóa nút chụp cho tới khi phân tích xong.
      if (!compact) {
        generation.current++;
        setPrimary(null);
        setLive(false);
        setReady(false);
      }
      // Keep only the reference to the frontal shot in this mounted camera. The next step
      // activates it only if the caller accepts the shot and advances the index.
      if (compact && isWhole(mode) && guideIndex === 0) {
        setPrimary({ uri: photo.uri });
        setShotFront(viewAtShot);
      }
      await onCaptured({
        ...photo,
        imageSource: 'live_camera',
        takenAt: capturedAt,
        ...(viewAtShot ? { viewAngle: viewAtShot } : {}),
        sessionId: session.current,
        target,
        gate: gateRecord(g, capturedAt),
        shutter: autoHoldMs
          ? { trigger: 'steady_auto', stabilitySource: 'preview_frames', holdMs: autoHoldMs, sceneConfirmed: true }
          : undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa chụp được ảnh.');
    } finally {
      inFlight.current = false;
      interruptShot.current = null;
      if (mounted.current) {
        setBusy(false);
        setShooting(false);
      }
    }
  };

  const firstBlock = gate.checks.find((c) => c.required && c.ok !== true);
  const light = gate.checks.find((c) => c.key === 'light');
  const statusText = !ready
    ? 'Đang mở camera…'
    : (firstBlock?.detail ?? (light?.ok === false ? light.detail : 'Có thể chụp'));
  const allowed = gate.allowed;
  const needsPermission = compact && !live && !issueCode && !permission?.granted;
  const opening = compact && !live && !issueCode && !!permission?.granted;

  const phase: CapturePhase =
    !focused || !active
      ? 'inactive'
      : busy
        ? 'capturing'
        : issueCode
          ? 'error'
          : !live && !permission?.granted
            ? 'permission'
            : opening || (live && !ready)
              ? 'opening'
              : !live
                ? 'idle'
                : allowed
                  ? 'ready'
                  : 'blocked';
  const guidance = cameraGuidance(
    {
      now: clock,
      mode,
      index: guideIndex,
      allowed,
      busy: working,
      edge: reference.edge,
      referenceVisible: reference.visible,
      holding: reference.holding,
      fallback: reference.status === 'fallback',
      referenceGrid: grid,
      primaryGrid,
      guide: tracker.guide,
      preview: tracker.preview,
      nearEdge: !!(compact && primaryPhoto && liveWound?.box && nearEdge(liveWound.box)),
      manualOutline: !compact && allowed && !liveWound?.found,
      instruction,
      posed: !!angleKey,
      quiet,
    },
    registered,
  );
  return {
    phase,
    canTake: allowed && !busy && liveVisible,
    live,
    liveVisible,
    /** Có gắn CameraView không. Còn gắn thêm chút sau liveVisible để ảnh dở kịp xong. */
    cameraMounted: revival.mounted,
    ready,
    busy: working,
    /** Nút chụp còn khóa: đang chụp hoặc đang kiểm tra ảnh. */
    locked: busy,
    shooting,
    allowed,
    opening,
    needsPermission,
    permission: permission?.status ?? null,
    /** Đủ sáng để tự chụp. Chụp tay không phụ thuộc giá trị này. */
    lit: lightOk(gate),
    view,
    liveWound,
    aim: tracker.aim,
    canAim: liveVisible && ready && !working && !scan,
    gate,
    statusText,
    firstBlock,
    error,
    issueCode,
    blocked,
    guidance,
    reference,
    /** Đĩa góc chỉ có khi chụp toàn vết. */
    dial: measuring && liveVisible ? angle : null,
    /** Góc cần chụp, lấy ảnh chính diện làm mốc. */
    aimView: aimFrom(guideIndex ?? 0, front),
    /** Đĩa góc đang được đo. false khi đang chụp hoặc đọc ảnh. */
    dialLive: tracking,
    /** Góc máy đo từ tem. null: chưa đo được, bác sĩ tự xác nhận góc. */
    angle: angleKey && {
      inside: angleKey === 'inside',
      toward: angleKey === 'inside' ? null : (angleKey as Toward),
    },
    bindings: { camera, onCameraReady, onCameraError, setView },
    actions: { start, take, dispatch, aimAt: tracker.aimAt },
  };
}

export type CaptureController = ReturnType<typeof useCaptureCamera>;
