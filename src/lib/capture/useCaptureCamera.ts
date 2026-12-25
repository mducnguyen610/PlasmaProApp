import { useCameraPermissions, type CameraView } from 'expo-camera';
import * as Crypto from 'expo-crypto';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import {
  assessCapture,
  WOUND_MAX_AGE_MS,
  type ARCaptureData,
  type ARCaptureResult,
  type ARSessionError,
  type ARTrackingEvent,
} from './ar';
import { inspectCapabilities } from './capabilities';
import { captureGate, createShutter, gateRecord, guardedCapture, type GateRecord } from './gate';
import type { DeviceCapabilities } from './types';
import { frameMirrored } from './grabFrame';
import { useWoundTracker } from './useWoundTracker';
import { waitForFrame } from './waitForFrame';
import { coverMap } from './woundDetect';
import { squarePhoto, discardShot } from './squarePhoto';
import { readExposure, uprightSize } from './exposure';
import { nearEdge } from './protocol';
import type { PoseAnchor } from './relativePose';
import { useGhostFrame, usePhotoReference } from './useGhostFrame';
import { cameraGuidance, registerFrame } from './cameraGuidance';
import { localDay } from '../course';
import type { PickedPhoto } from '../photos';

/** Ảnh vừa qua cổng điều kiện. Chưa thuộc hồ sơ nào: màn gọi giữ trong bộ nhớ cho tới khi lưu hoặc hủy. */
export type CapturedPhoto = PickedPhoto & {
  imageSource: 'live_camera' | 'gallery';
  takenAt: string | null;
  ar?: ARCaptureData;
  sessionId: string;
  gate: GateRecord;
  shutter?: import('./types').CaptureMetadata['shutter'];
  /** Điểm vết bác sĩ đã chạm trên khung xem, tọa độ 0..1 của ảnh này. */
  target?: [number, number];
};

export interface CaptureOptions {
  scanEdge?: import('./ghostFrame').Edge;
  onCaptured: (photo: CapturedPhoto) => void | Promise<void>;
  onCapabilities?: (capabilities: DeviceCapabilities) => void;
  arViewInBuild: boolean;
  prefer?: 'camera' | 'library';
  primaryPhoto?: boolean;
  previous?: string;
  needTwo?: boolean;
  guideIndex?: number;
  instruction?: string;
  compact?: boolean;
}

export type CapturePhase = 'inactive' | 'permission' | 'idle' | 'opening' | 'blocked' | 'ready' | 'capturing' | 'error';

export function useCaptureCamera({
  onCaptured,
  onCapabilities,
  prefer,
  primaryPhoto,
  previous,
  scanEdge,
  needTwo,
  guideIndex,
  instruction = 'Hướng camera vào vết thương',
  compact = false,
  arViewInBuild,
}: CaptureOptions) {
  const [permission, requestPermission, refreshPermission] = useCameraPermissions();
  const focused = useIsFocused();
  const camera = useRef<CameraView>(null);
  const arCamera = useRef<{ capture(): Promise<ARCaptureResult> }>(null);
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
  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(null);
  const [error, setError] = useState('');
  // 08/12/2026: lỗi camera theo bảng sự cố chung (errorCatalog), có nút xử lý ngay.
  const [issueCode, setIssueCode] = useState<'camera_denied' | 'camera_unavailable' | null>(null);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [cameraMode, setCameraMode] = useState<'ar' | 'standard'>('ar');
  const [tracking, setTracking] = useState<{ event: ARTrackingEvent; at: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [view, setView] = useState({ width: 0, height: 0 });

  const [primary, setPrimary] = useState<{ uri: string; anchor: PoseAnchor | null } | null>(null);
  const comparePrimary = compact && !needTwo && !!guideIndex && focused && active && live;
  const { reference, dispatch, grid } = useGhostFrame(compact && needTwo ? previous : undefined, scanEdge);
  const guideKey = guideIndex === undefined ? undefined : `${needTwo ? 'sections' : 'standard'}:${guideIndex}`;
  const arAvailable = arViewInBuild && capabilities?.arAdapter === 'available';
  const useAr = arAvailable && cameraMode === 'ar';
  const liveVisible = live && focused && active;
  const tracker = useWoundTracker(
    liveVisible && ready && !busy,
    useAr ? 'ar' : 'camera',
    camera,
    view,
    shutter,
    guideKey,
    previous,
  );
  const primaryGrid = usePhotoReference(comparePrimary && !useAr ? primary?.uri : undefined)?.grid ?? null;
  const band = tracker.guide?.band ?? null;
  const registered = useMemo(
    () => registerFrame(grid, primaryGrid, band, reference.edge),
    [grid, primaryGrid, band, reference.edge],
  );
  const pushFrame = useRef(tracker.pushBase64Frame);
  useEffect(() => {
    pushFrame.current = tracker.pushBase64Frame;
  }, [tracker.pushBase64Frame]);
  const clock = Math.max(now, tracker.tracked?.at ?? 0, tracker.guide?.at ?? 0, tracker.preview?.at ?? 0);
  const liveWound =
    tracker.tracked && clock - tracker.tracked.at <= WOUND_MAX_AGE_MS ? tracker.tracked.detection : null;
  const assessAt = (now: number) =>
    assessCapture({
      ar: useAr,
      tracking: tracking?.event ?? null,
      trackingAt: tracking?.at ?? null,
      wound: liveWound,
      woundAt: tracker.tracked?.at ?? null,
      now,
    });
  const readiness = assessAt(clock);
  const gate = captureGate({ ar: useAr, cameraReady: liveVisible && ready, readiness });
  // Hàm chụp đọc cổng mới nhất qua ref (không dùng giá trị cũ của lần vẽ trước).
  const checkNow = () => captureGate({ ar: useAr, cameraReady: liveVisible && ready, readiness: assessAt(Date.now()) });
  const gateRef = useRef(checkNow);
  useLayoutEffect(() => {
    gateRef.current = checkNow;
  });
  const focusPoint = tracker.aim && tracker.aim.status !== 'missed' ? [tracker.aim.x, tracker.aim.y]
    : liveWound?.found && liveWound.center && view.width
      ? (() => {
          const f = coverMap(liveWound.width, liveWound.height, view.width, view.height).toViewNormalized(
            liveWound.center.x,
            liveWound.center.y,
          );
          return [f.x, f.y];
        })()
      : undefined;

  useEffect(() => {
    if (!liveVisible) return;
    const timer = setInterval(() => setNow(Date.now()), 400);
    return () => clearInterval(timer);
  }, [liveVisible]);
  const onTracking = useCallback((event: ARTrackingEvent) => {
    const at = Date.now();
    setTracking({ event, at });
    setNow(at);
    if (event.frame) pushFrame.current(event.frame);
    if (mounted.current) setReady(true);
  }, []);
  const onARError = useCallback((e: ARSessionError) => {
    setLive(false);
    setReady(false);
    setPrimary(null);
    setTracking(null);
    setError(e.message);
    if (e.code === 'unsupported' || e.code === 'install_declined') setCameraMode('standard');
    else setIssueCode('camera_unavailable');
  }, []);
  useLayoutEffect(() => {
    generation.current++;
  }, [guideKey, useAr, previous]);
  useFocusEffect(
    useCallback(
      () => () => {
        generation.current++;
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
        if (alive) {
          setCapabilities(c);
          onCapabilities?.(c);
        }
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
      }
      if (state === 'active')
        void refreshPermission()
          .then((perm) => {
            if (perm.granted && mounted.current) setIssueCode((code) => (code === 'camera_denied' ? null : code));
          })
          .catch(() => undefined);
      if (state === 'background') {
        setLive(false);
        session.current = Crypto.randomUUID();
      }
    });
    return () => {
      sub.remove();
    };
  }, [refreshPermission]);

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
      setTracking(null);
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
      setTracking(null);
      setReady(false);
      setLive(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [compact, prefer, permission?.granted, focused, active, live, issueCode, busy]);

  // Đường chụp duy nhất. Không có tham số hay nút nào bỏ qua điều kiện.
  const take = async (autoHoldMs?: number) => {
    if (!mounted.current || busy || inFlight.current || shutter.current.locked) return;
    inFlight.current = true;
    setError('');
    setBlocked([]);
    setBusy(true);
    const token = generation.current;
    // Đọc trước khi khung xem dừng, vì lúc đó điểm chạm bị xóa.
    const aimed = needTwo ? null : tracker.aimPoint();
    const target: [number, number] | undefined = aimed ? [frameMirrored() ? 1 - aimed[0] : aimed[0], aimed[1]] : undefined;
    try {
      const out = await guardedCapture(
        shutter.current,
        () => gateRef.current(),
        async (g) => {
          if (useAr) {
            const capturedAt = new Date().toISOString();
            if (!arCamera.current) throw new Error('Camera AR chưa sẵn sàng.');
            const shot = await arCamera.current.capture();
            return {
              g,
              capturedAt,
              tagged: false,
              exposure: undefined,
              photo: {
                uri: shot.uri,
                ext: 'jpg' as const,
                captureDate: localDay(capturedAt),
                width: shot.width,
                height: shot.height,
                sourceDateKnown: true,
                ar: shot.ar,
              },
            };
          }
          // Chờ vòng lấy khung bám vết thương dừng hẳn trước khi chụp ảnh thật.
          if (Platform.OS === 'android') await tracker.waitForIdle();
          else await new Promise((resolve) => setTimeout(resolve, Platform.OS === 'web' ? 50 : 450));
          await waitForFrame();
          if (!mounted.current || token !== generation.current || !camera.current)
            throw new Error('Camera chưa sẵn sàng.');
          const capturedAt = new Date().toISOString();
          // Busy pauses preview tracking. Recheck the age of the frame that armed this shot.
          if (autoHoldMs && !checkNow().allowed) throw new Error('Điều kiện đã thay đổi. Hãy căn lại ảnh.');
          const picture = await camera.current.takePictureAsync({
            quality: 1,
            imageType: 'jpg',
            // Chỉ để đọc thông số phơi sáng. Xem uprightSize về chiều ảnh.
            exif: true,
            skipProcessing: false,
          });
          if (!picture?.uri) throw new Error('Camera chưa trả về ảnh.');
          const { tagged, ...size } = uprightSize(picture.width, picture.height, picture.exif, Platform.OS);
          return {
            g,
            capturedAt,
            tagged,
            exposure: readExposure(picture.exif),
            photo: {
              uri: picture.uri,
              ext: 'jpg' as const,
              captureDate: localDay(capturedAt),
              ...size,
              sourceDateKnown: true,
            },
          };
        },
      );
      if (!out.ok) {
        if (out.reason === 'blocked') setBlocked(out.gate?.reasons ?? []);
        return;
      }
      const { g, capturedAt, tagged, exposure } = out.value;
      const photo = await squarePhoto(out.value.photo, tagged);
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
      // Keep only the reference to shot 1 in this mounted camera. The next step
      // activates it only if the caller accepts the shot and advances the index.
      if (compact && !needTwo && guideIndex === 0) {
        const ar = photo.ar;
        setPrimary({
          uri: photo.uri,
          anchor: ar
            ? { sessionId: ar.sessionId, viewMatrix: ar.viewMatrix, frameTimestampNs: ar.frameTimestampNs }
            : null,
        });
      }
      await onCaptured({
        ...photo,
        imageSource: 'live_camera',
        takenAt: capturedAt,
        sessionId: session.current,
        target,
        gate: gateRecord(g, capturedAt),
        shutter: {
          ...(autoHoldMs
            ? { trigger: 'steady_auto' as const, stabilitySource: 'preview_frames' as const, holdMs: autoHoldMs }
            : { trigger: 'manual' as const, stabilitySource: null, holdMs: null }),
          sceneConfirmed: true,
          ...(exposure ? { exposure } : {}),
        },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa chụp được ảnh.');
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const firstBlock = gate.checks.find((c) => (c.required ? c.ok !== true : c.key === 'angle' && c.ok === false));
  const statusText = !ready
    ? 'Đang mở camera…'
    : gate.allowed
      ? 'Đạt yêu cầu · có thể chụp'
      : (firstBlock?.detail ?? readiness.headline);
  const allowed = gate.allowed;
  const needsPermission = compact && !live && !issueCode && !permission?.granted;
  const opening = compact && !live && !issueCode && !!permission?.granted;

  const switchCamera = () => {
    if (busy || !arAvailable) return;
    generation.current++;
    setLive(false);
    setReady(false);
    setPrimary(null);
    setTracking(null);
    setCameraMode(useAr ? 'standard' : 'ar');
  };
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
      mode: needTwo ? 'sections' : 'standard',
      index: guideIndex,
      allowed,
      busy,
      edge: reference.edge,
      referenceVisible: reference.visible,
      holding: reference.holding,
      fallback: reference.status === 'fallback',
      referenceGrid: grid,
      anchor: comparePrimary && useAr ? primary?.anchor : null,
      primaryGrid,
      guide: tracker.guide,
      preview: tracker.preview,
      tracking: useAr ? tracking : null,
      nearEdge: !!(compact && primaryPhoto && liveWound?.box && nearEdge(liveWound.box)),
      manualOutline: !compact && allowed && !liveWound?.found,
      instruction,
    },
    registered,
  );
  return {
    phase,
    canTake: allowed && !busy && liveVisible,
    live,
    liveVisible,
    ready,
    busy,
    allowed,
    opening,
    needsPermission,
    permission: permission?.status ?? null,
    arAvailable,
    useAr,
    view,
    liveWound,
    aim: tracker.aim,
    canAim: liveVisible && ready && !busy && !needTwo,
    gate,
    statusText,
    firstBlock,
    error,
    issueCode,
    blocked,
    guidance,
    reference,
    bindings: { camera, arCamera, focusPoint, onCameraReady, onCameraError, onTracking, onARError, setView },
    actions: { start, take, switchCamera, dispatch, aimAt: tracker.aimAt },
  };
}

export type CaptureController = ReturnType<typeof useCaptureCamera>;
