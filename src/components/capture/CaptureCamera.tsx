import { ShotGuide } from './ShotGuide';
import { LiveGuide, ReferenceBand, useReferenceLines, type Layer } from './LiveGuide';
import { holdProgress, MAX_GAP, movement } from '@/lib/capture/liveGuidance';
import { squarePhoto, discardShot } from '@/lib/capture/squarePhoto';
import { nearEdge } from '@/lib/capture/protocol';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Crypto from 'expo-crypto';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppState, Pressable, Platform, useWindowDimensions, View } from 'react-native';

import { IssueNotice } from '@/components/RecordParts';
import { ARCameraView, arViewInBuild, type ARCameraHandle } from '@/components/ARCameraView';
import { useInk, useSurface } from '@/components/surface';
import { Text } from '@/components/Text';
import { ActionPressable, Button, Card, Disclosure, Muted } from '@/components/ui';
import { WoundOverlay } from '@/components/WoundOverlay';
import { assessCapture, CAPTURE_DISTANCE, RECOMMENDED_MAX_M, type ARCaptureData, type ARSessionError, type ARTone, type ARTrackingEvent } from '@/lib/capture/ar';
import { inspectCapabilities } from '@/lib/capture/capabilities';
import { CAPTURE_PROFILE_LABEL, captureGate, createShutter, gateRecord, guardedCapture, type GateCheck, type GateRecord, type GateResult } from '@/lib/capture/gate';
import type { DeviceCapabilities } from '@/lib/capture/types';
import { useWoundTracker } from '@/lib/capture/useWoundTracker';
import { waitForFrame } from '@/lib/capture/waitForFrame';
import { coverMap } from '@/lib/capture/woundDetect';
import { localDay } from '@/lib/course';
import type { PickedPhoto } from '@/lib/photos';
import { C, space, stage, T, type Ink } from '@/theme';

/** Ảnh vừa qua cổng điều kiện. Chưa thuộc hồ sơ nào: màn gọi giữ trong bộ nhớ cho tới khi lưu hoặc hủy. */
export type CapturedPhoto = PickedPhoto & {
  imageSource: 'live_camera' | 'gallery';
  takenAt: string | null;
  ar?: ARCaptureData;
  sessionId: string;
  gate: GateRecord;
};

const toneColor = (K: Ink): Record<ARTone, string> => ({ green: K.green, amber: K.amber, red: K.red, gray: K.textSoft });

/**
 * 14/12/2026: khung ngắm kiểu Face ID trên màn camera của buồng chụp nền tối: bốn góc sáng nhẹ và làm tối phần ngoài khung.
 * Chỉ là lớp phủ hướng dẫn trên màn hình (pointerEvents none); ảnh chụp lấy từ camera nên không chứa lớp phủ này.
 */
export function Viewfinder({ testID = 'khung-ngam' }: { testID?: string }) {
  const inset = { x: '10%', y: '10%' } as const;
  const arm = 30, thick = 3;
  const corner = (pos: 'tl' | 'tr' | 'bl' | 'br') => {
    const top = pos[0] === 't', left = pos[1] === 'l';
    return <View key={pos} style={{ position: 'absolute', width: arm, height: arm, [top ? 'top' : 'bottom']: -thick, [left ? 'left' : 'right']: -thick,
      [top ? 'borderTopWidth' : 'borderBottomWidth']: thick, [left ? 'borderLeftWidth' : 'borderRightWidth']: thick, borderColor: stage.corner,
      [`border${top ? 'Top' : 'Bottom'}${left ? 'Left' : 'Right'}Radius`]: 10, opacity: 0.92 }} />;
  };
  return <View pointerEvents="none" testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: inset.y, backgroundColor: stage.dim }} />
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: inset.y, backgroundColor: stage.dim }} />
    <View style={{ position: 'absolute', left: 0, top: inset.y, bottom: inset.y, width: inset.x, backgroundColor: stage.dim }} />
    <View style={{ position: 'absolute', right: 0, top: inset.y, bottom: inset.y, width: inset.x, backgroundColor: stage.dim }} />
    <View style={{ position: 'absolute', left: inset.x, right: inset.x, top: inset.y, bottom: inset.y }}>
      {(['tl', 'tr', 'bl', 'br'] as const).map(corner)}
    </View>
  </View>;
}

function GateList({ checks }: { checks: GateCheck[] }) {
  const C = useInk();
  const TONE_COLOR = toneColor(C);
  return <View style={{ gap: 8 }} testID="dieu-kien-chup">
    {checks.map((c) => {
      const color = c.ok === true ? TONE_COLOR.green : c.ok === false ? TONE_COLOR.amber : TONE_COLOR.gray;
      return <View key={c.key} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }} accessibilityLabel={`${c.label}: ${c.ok === true ? 'đạt' : c.ok === false ? 'chưa đạt' : 'chưa xác định'}. ${c.detail}`}>
        <Ionicons name={c.ok === true ? 'checkmark-circle' : c.ok === false ? 'alert-circle' : 'ellipsis-horizontal-circle'} size={22} color={color} />
        <Text style={{ minWidth: 92, maxWidth: '40%', color: C.text, fontWeight: '700' }}>{c.label}</Text>
        <Text style={{ flex: 1, color }}>{c.detail}</Text>
      </View>;
    })}
  </View>;
}

/**
 * 01/12/2026 (mục 7): bước chụp dùng chung cho luồng A và luồng B. Tách từ guided-capture cũ; đã bỏ hẳn nút chụp không qua điều kiện của bản cũ.
 * Nút chụp chỉ bật khi cổng điều kiện của đúng chế độ đạt; hàm chụp kiểm lại cổng ngay lúc bấm (guardedCapture).
 */
/**
 * 07/12/2026 (FR9): prefer cho biết lần mở lại sau ảnh mờ. 'camera': mở camera ngay khi đã có quyền (chụp lại là thao tác chính).
 */
export function CaptureCamera({ onCaptured, feedback, onCapabilities, prefer, primaryPhoto, previous, needTwo, guideIndex, direction, instruction = 'Hướng camera vào vết thương', compact = false, adding = false, onControls }: {
  onControls?: (controls: SetControls | null) => void;
  feedback: boolean;

  onCaptured: (photo: CapturedPhoto) => void | Promise<void>; onCapabilities?: (c: DeviceCapabilities) => void; prefer?: 'camera' | 'library';
  /** 09/12/2026: một hướng dẫn chính, hiện trên khung camera. Không báo đã nhận diện nhãn hay tỷ lệ (mô-đun chưa trả các trạng thái này). */
  direction?: keyof typeof Ionicons.glyphMap;
  guideIndex?: number;
  instruction?: string;
  primaryPhoto?: boolean;
  previous?: string;
  needTwo?: boolean;
  /** 16/12/2026: buồng chụp bộ ảnh có thêm dải 5 ô: khung camera thấp hơn để nút Mở camera nằm trong màn 844 không cần cuộn. */
  compact?: boolean;
  adding?: boolean;
}) {
  const [permission, requestPermission, refreshPermission] = useCameraPermissions();
  const focused = useIsFocused();
  const camera = useRef<CameraView>(null);
  const arCamera = useRef<ARCameraHandle>(null);
  const session = useRef(Crypto.randomUUID());
  const generation = useRef(0);
  const shutter = useRef(createShutter());
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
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
  const { height: winH, width: winW, fontScale } = useWindowDimensions();
  const [ghost, setGhost] = useState(true);
  const [edgeIndex,setEdgeIndex]=useState(0);
  const [layer,setLayer]=useState<Layer>('Mờ');
  const lines=useReferenceLines(compact && ghost && layer==='Viền' ? previous : undefined);
  const [holding,setHolding]=useState(false);
  const sides=['trái','trên','phải','dưới'];
  const onStage = useSurface() === 'stage';
  const insets = useSafeAreaInsets();
  const controlsHeight = previous ? 390 : 364;
  const cameraSide = compact && onStage
    ? Math.max(146, Math.min(winW - 8, winH - insets.top - insets.bottom - controlsHeight - Math.max(0, fontScale - 1) * 110 - (feedback ? 34 : 0)))
    : Math.max(280, Math.min(440, Math.round(winH * (onStage ? 0.42 : 0.5))));

  const arAvailable = arViewInBuild && capabilities?.arAdapter === 'available';
  const useAr = arAvailable && cameraMode === 'ar';
  const liveVisible = live && focused && active;
  const tracker = useWoundTracker(liveVisible && ready && !busy, useAr ? 'ar' : 'camera', camera, view, shutter, guideIndex);
  const pushFrame = useRef(tracker.pushBase64Frame);
  useEffect(() => { pushFrame.current = tracker.pushBase64Frame; }, [tracker.pushBase64Frame]);
  const liveWound = tracker.tracked?.detection ?? null;
  const readiness = assessCapture({
    ar: useAr, tracking: tracking?.event ?? null, trackingAt: tracking?.at ?? null,
    wound: liveWound, woundAt: tracker.tracked?.at ?? null, now,
  });
  const gate = captureGate({ ar: useAr, cameraReady: liveVisible && ready, readiness });
  // Hàm chụp đọc cổng mới nhất qua ref (không dùng giá trị cũ của lần vẽ trước).
  const gateRef = useRef<GateResult>(gate);
  useEffect(() => { gateRef.current = gate; });
  const focusPoint = liveWound?.found && liveWound.center && view.width
    ? (() => { const f = coverMap(liveWound.width, liveWound.height, view.width, view.height).toViewNormalized(liveWound.center.x, liveWound.center.y); return [f.x, f.y]; })()
    : undefined;

  useEffect(() => {
    if (!liveVisible) return;
    const timer = setInterval(() => setNow(Date.now()), 400);
    return () => clearInterval(timer);
  }, [liveVisible]);
  const onTracking = useCallback((event: ARTrackingEvent) => {
    const at = Date.now();
    setTracking({ event, at }); setNow(at);
    if (event.frame) pushFrame.current(event.frame);
    if (mounted.current) setReady(true);
  }, []);
  const onARError = useCallback((e: ARSessionError) => {
    setLive(false); setReady(false); setTracking(null); setError(e.message);
    if (e.code === 'unsupported' || e.code === 'install_declined') setCameraMode('standard');
    else setIssueCode('camera_unavailable');
  }, []);
  useFocusEffect(useCallback(() => () => { generation.current++; setLive(false); setReady(false); }, []));
  useEffect(() => {
    let alive = true;
    inspectCapabilities(permission?.status ?? 'unknown').then((c) => { if (alive) { setCapabilities(c); onCapabilities?.(c); } }).catch(() => {});
    return () => { alive = false; };
  }, [permission?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
      if (state !== 'active') { setReady(false); generation.current++; }
      if (state === 'active') void refreshPermission().then((perm) => {
        if (perm.granted && mounted.current) setIssueCode((code) => code === 'camera_denied' ? null : code);
      }).catch(() => undefined);
      if (state === 'background') { setLive(false); session.current = Crypto.randomUUID(); }
    });
    return () => { sub.remove(); };
  }, [refreshPermission]);

  const onCameraReady = useCallback(() => {
    const token = generation.current;
    void waitForFrame().then(() => { if (mounted.current && token === generation.current) setReady(true); }).catch(() => { if (mounted.current && token === generation.current) { setLive(false); setReady(false); setIssueCode('camera_unavailable'); } });
  }, []);
  const onCameraError = useCallback(() => { setLive(false); setReady(false); setIssueCode('camera_unavailable'); }, []);

  const start = async () => {
    setError(''); setBlocked([]); setIssueCode(null);
    try {
      const perm = permission?.granted ? permission : await requestPermission();
      if (!perm.granted) { setIssueCode('camera_denied'); return; }
      generation.current++; session.current = Crypto.randomUUID(); setReady(false); setTracking(null); setLive(true);
    } catch { setIssueCode('camera_unavailable'); }
  };

  // Đợi màn hình có tiêu điểm. Không gọi requestPermission khi tự mở hoặc trở về từ Cài đặt.
  useEffect(() => {
    if ((!compact && prefer !== 'camera') || !permission?.granted || !focused || !active || live || issueCode || busy) return;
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
  const take = async () => {
    if (busy || shutter.current.locked) return;
    setError(''); setBlocked([]); setBusy(true);
    const token = generation.current;
    try {
      const out = await guardedCapture(shutter.current, () => gateRef.current, async (g) => {
        if (useAr) {
          const capturedAt = new Date().toISOString();
          if (!arCamera.current) throw new Error('Camera AR chưa sẵn sàng.');
          const shot = await arCamera.current.capture();
          return { g, capturedAt, photo: { uri: shot.uri, ext: 'jpg' as const, captureDate: localDay(capturedAt), width: shot.width, height: shot.height, sourceDateKnown: true, ar: shot.ar } };
        }
        // Chờ vòng lấy khung bám vết thương dừng hẳn trước khi chụp ảnh thật.
        if (Platform.OS === 'android') await tracker.waitForIdle();
        else await new Promise((resolve) => setTimeout(resolve, Platform.OS === 'web' ? 50 : 450));
        await waitForFrame();
        if (!mounted.current || token !== generation.current || !camera.current) throw new Error('Camera chưa sẵn sàng.');
        const capturedAt = new Date().toISOString();
        const picture = await camera.current.takePictureAsync({ quality: 1, imageType: 'jpg', exif: false, skipProcessing: false });
        if (!picture?.uri) throw new Error('Camera chưa trả về ảnh.');
        return { g, capturedAt, photo: { uri: picture.uri, ext: 'jpg' as const, captureDate: localDay(capturedAt), width: picture.width, height: picture.height, sourceDateKnown: true } };
      });
      if (!out.ok) {
        if (out.reason === 'blocked') setBlocked(out.gate?.reasons ?? []);
        return;
      }
      const { g, capturedAt } = out.value;
      const photo = await squarePhoto(out.value.photo);
      if (token !== generation.current || !mounted.current) { await discardShot(photo); return; }
      // Giữ phiên camera và khóa nút chụp cho tới khi phân tích xong.
      if (!compact) { generation.current++; setLive(false); setReady(false); }
      await onCaptured({ ...photo, imageSource: 'live_camera', takenAt: capturedAt, sessionId: session.current, gate: gateRecord(g, capturedAt) });
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa chụp được ảnh.'); }
    finally { if (mounted.current) setBusy(false); }
  };

  const K = useInk();
  const TONE_COLOR = toneColor(K);
  const overlayColor = TONE_COLOR[gate.allowed ? 'green' : liveWound?.found ? 'amber' : 'gray'];
  const firstBlock = gate.checks.find((c) => c.required ? c.ok !== true : c.key === 'angle' && c.ok === false);
  const statusText = !ready ? 'Đang mở camera…' : gate.allowed ? 'Đạt yêu cầu · có thể chụp' : firstBlock?.detail ?? readiness.headline;
  // Giữ các thao tác ở chân màn, không chuyển camera hoặc bộ kiểm tra chất lượng ra ngoài.
  const actions = useRef({ start, take });
  useLayoutEffect(() => { actions.current = { start, take }; });
  const allowed = gate.allowed;
  const needsPermission = compact && !live && !issueCode && !permission?.granted;
  const opening = compact && !live && !issueCode && !!permission?.granted;

  useLayoutEffect(() => {
    if (!onControls) return;
    onControls({
      busy, needsPermission,
      shutter: <ActionPressable testID="nut-chup-bo" accessibilityRole="button"
        accessibilityLabel={live ? (allowed ? (adding ? 'Chụp thêm' : 'Chụp ảnh') : 'Chờ đạt điều kiện') : (useAr ? 'Mở camera AR' : 'Mở camera')}
        accessibilityState={{ disabled: opening || busy || (live && !allowed), busy }}
        disabled={opening || busy || (live && !allowed)} onPress={() => live ? actions.current.take() : actions.current.start()}
        style={({ pressed }) => ({ width: 70, height: 70, borderRadius: 35, borderWidth: 3, borderColor: stage.text,
          opacity: pressed || busy || (live && !allowed) ? 0.5 : 1, alignItems: 'center', justifyContent: 'center' })}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: stage.text, alignItems: 'center', justifyContent: 'center' }}>
          {!live && !opening ? <Ionicons name="camera" size={28} color={stage.bg} /> : null}
        </View>
      </ActionPressable>,
    });
    return () => onControls(null);
  }, [onControls, needsPermission, opening, live, allowed, busy, useAr, prefer, adding]);
  const shootRow = onControls ? null : <CameraActions {...{ live, allowed, busy, useAr, adding, start, take }} />;
  if (needsPermission && !permission) return <View />;
  if (needsPermission) return <View testID="cap-quyen-camera" style={{ minHeight: winH * 0.44, gap: 16, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: K.text, fontWeight: '700', textAlign: 'center', fontSize: T.titleM }}>Cho phép sử dụng camera</Text>
    <Text style={{ color: K.textSoft, textAlign: 'center', fontSize: T.small }}>Tránh chụp khuôn mặt và thông tin cá nhân.</Text>
    <Button label="Cấp quyền" onPress={() => void start()} />
  </View>;
  const distance = useAr ? tracking?.event.centerDistanceM : undefined;
  const farther = gate.allowed && distance != null && distance > RECOMMENDED_MAX_M;
  const edge = primaryPhoto && liveWound?.box && nearEdge(liveWound.box);
  const guidance = compact ? (edge ? 'Giữ trọn bờ vết thương trong khung' : farther ? 'Đưa máy lại gần nếu vẫn lấy đủ bờ' : instruction) : gate.allowed && !liveWound?.found ? 'Chụp rồi khoanh thủ công.' : instruction;
  const clock=Math.max(now,tracker.guide?.at ?? 0);
  const chart=tracker.preview && clock-tracker.preview.at<1400 ? tracker.preview : null;
  const count=chart?.count ?? null;
  const sample=tracker.guide && clock-tracker.guide.at<=MAX_GAP ? tracker.guide : null;
  const move=movement(!!needTwo,guideIndex ?? 0,edgeIndex);
  const missing=count!==null && count<(needTwo?2:1);
  const warning=sample?.hint || chart?.hint;
  const progress=allowed && !busy && !holding && !missing && !warning ? holdProgress(sample,clock) : 0;
  const message=holding ? 'Thả tay để quay lại camera' :
    warning || (missing ? 'Lấy rõ cả 4 góc mỗi tem.' :
    layer==='Viền' && ghost && previous && lines==='' ? 'Không rõ viền. Đang dùng ảnh mờ.' :
    progress===1 ? 'Khung hình ổn định' : 'Giữ yên khi đã căn khung');
  const tip=previous && move && ghost && guidance===instruction
    ? (guideIndex===4?'Lấy bờ cuối, giữ vùng chung':'Dịch '+move+', giữ vùng chung') : guidance;
  const stampHint=count===null ? 'Kiểm tra tem khi chụp' : !count ? 'Chưa thấy tem' : needTwo && count<2 ? 'Mới thấy 1/2 tem' : `Thấy ${count} tem`;
  const instructionText = <View style={{ alignItems: 'center', gap: space.xxs }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
      {direction && allowed && guidance === instruction && <Ionicons name={direction} size={22} color={K.text} />}
      <Text testID="huong-dan-chup" style={{ flexShrink: 1, fontSize: T.body, fontWeight: '700', textAlign: 'center', color: K.text }}>{compact && !allowed ? statusText : tip}</Text>
      {compact && guideIndex !== undefined && <ShotGuide split={!!needTwo} current={guideIndex}/>}
    </View>
    {!compact && <Text testID="khoang-cach-chup" style={{ fontSize: T.body, textAlign: 'center', color: farther ? K.amber : K.text }}>{farther ? `${Math.round(distance * 1000) / 10} cm · Nên chụp ở ${CAPTURE_DISTANCE}` : `Cách vết thương ${CAPTURE_DISTANCE.replace('–', '\u2060–\u2060')}.`}</Text>}
  </View>;
  return <View style={{ gap: compact ? space.xs : space.m }}>
    {onStage ? null : instructionText}
    <View onLayout={(e) => setView({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} style={{ width: compact && issueCode ? 0 : cameraSide, maxWidth: '100%', aspectRatio: 1, alignSelf: 'center', backgroundColor: onStage ? '#000000' : C.text, borderRadius: onStage ? 12 : 24, overflow: 'hidden' }}>
      {liveVisible ? useAr
        ? <ARCameraView ref={arCamera} style={{ flex: 1 }} focusPoint={focusPoint} onTracking={onTracking} onError={onARError} />
        : <CameraView ref={camera} style={{ flex: 1 }} facing="back" flash="off" enableTorch={false} animateShutter={false} onCameraReady={onCameraReady} onMountError={onCameraError} />
        : compact ? null : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 35 }}>
          <Ionicons name="camera-outline" size={44} color={C.onDarkSoft} />
          <Text style={{ color: C.onDarkSoft, textAlign: 'center', marginTop: 12, lineHeight: 22 }}>{<>Ứng dụng kiểm tra độ sáng{useAr ? ', theo dõi AR và khoảng cách' : ''} trước khi chụp. Giữ camera vuông góc với bề mặt vết thương.</>}</Text>
        </View>}
      {liveVisible && onStage ? <Viewfinder /> : null}
      {liveVisible && <WoundOverlay detection={liveWound} viewWidth={view.width} viewHeight={view.height} color={overlayColor} label={compact ? undefined : gate.allowed ? 'Vết thương · đạt' : 'Vết thương'} />}
      {!compact && liveVisible && <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 14, top: 14, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: C.scrim }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: overlayColor }} />
        <Text testID="trang-thai-chup" style={{ color: C.onPrimary, fontWeight: '700' }}>{gate.allowed ? 'Sẵn sàng chụp' : 'Chưa đạt'}</Text>
      </View>}
      {compact && previous && ghost && liveVisible && view.width>0 &&
        <ReferenceBand uri={previous} edge={edgeIndex} side={view.width} holding={holding} layer={layer} lines={lines}/>}
      {compact && liveVisible && ready && !holding && view.width>0 && guideIndex!==undefined &&
        <LiveGuide side={view.width} split={!!needTwo} index={allowed && guidance===instruction && (!previous || ghost) ? guideIndex : 0}
          edge={edgeIndex} progress={progress} preview={chart && sample && sample.since<=chart.at ? chart : null}/>}
    </View>
    {compact && liveVisible && onStage && <>
      {instructionText}
      {allowed && guideIndex!==undefined &&
        <Text testID="goi-y-khung" style={{fontSize:T.small,textAlign:'center',color:warning || missing ? K.amber : K.textSoft}}>{message}</Text>}
      <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',paddingHorizontal:space.s,gap:space.xs}}>
        <View style={{flexGrow:1,flexBasis:previous?104:0,gap:space.xxs,flexDirection:previous?'column':'row',flexWrap:'wrap',justifyContent:'space-between'}}>
          <Text testID="tem-xem-truoc" style={{fontSize:T.small,color:count!==null && count<(needTwo?2:1)?K.amber:K.textSoft}}>{stampHint}</Text>
          <Text testID="khoang-cach-chup" style={{fontSize:T.small,color:farther?K.amber:K.textSoft}}>
            {distance != null ? `${Math.round(distance*1000)/10} cm · Gợi ý ${CAPTURE_DISTANCE}` : `Gợi ý ${CAPTURE_DISTANCE}`}
          </Text>
        </View>
        {previous && <>
          {ghost && <Pressable accessibilityRole="button" accessibilityLabel={'Đổi lớp ảnh trước, đang dùng '+layer}
            onPress={()=>setLayer(v=>v==='Mờ'?'Đậm':v==='Đậm'?'Viền':'Mờ')}
            style={{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'}}>
            <Ionicons name="layers-outline" size={22} color={K.primary}/>
            <Text style={{color:K.primary,fontSize:T.caption}}>{layer}</Text>
          </Pressable>}
          {ghost && <Pressable accessibilityRole="button" accessibilityLabel={'Đổi cạnh ảnh trước, đang ở cạnh '+sides[edgeIndex]}
            onPress={()=>setEdgeIndex(i=>(i+1)%4)} style={{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'}}>
            <Ionicons name="repeat-outline" size={22} color={K.primary}/>
            <Text style={{color:K.primary,fontSize:T.caption}}>Đổi cạnh</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel={ghost?'Ẩn ảnh trước':'Hiện ảnh trước'}
            accessibilityHint="Nhấn giữ để xem toàn bộ ảnh trước" onLongPress={()=>{if(ghost)setHolding(true);}}
            onPressOut={()=>setHolding(false)} onPress={()=>{setHolding(false);setGhost(v=>!v);}}
            style={{minHeight:44,minWidth:44,paddingHorizontal:space.s,alignItems:'center',justifyContent:'center'}}>
            <Ionicons name={ghost?'eye-off-outline':'eye-outline'} size={22} color={K.primary}/>
            <Text style={{color:K.primary,fontSize:T.caption}}>{ghost?'Ẩn ảnh':'Hiện ảnh'}</Text>
          </Pressable>
        </>}
      </View>
    </>}
    {onStage && !compact ? instructionText : null}
    {liveVisible && !compact ? <Text testID="trang-thai-dieu-kien" accessibilityLiveRegion="polite" style={{ textAlign: 'center', fontWeight: '600', color: gate.allowed ? K.green : K.amber }}>{gate.allowed || !ready ? statusText : `Cần sửa: ${statusText}`}</Text> : null}
    {onStage ? shootRow : null}
    {!compact && <Muted>{`Chế độ: ${CAPTURE_PROFILE_LABEL[useAr ? 'ar_live' : 'standard_live']}${useAr ? '' : '. Camera thường không đo khoảng cách.'}`}</Muted>}
    {!compact && live && ready && !gate.allowed && firstBlock ? <Text accessibilityLiveRegion="polite" style={{ color: firstBlock.ok === false ? K.amber : K.textSoft, fontWeight: '700' }}>{`${firstBlock.ok === false ? 'Chưa đạt' : 'Đang kiểm tra'}: ${firstBlock.label}`}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>{error}</Text> : null}
    {issueCode ? <IssueNotice code={issueCode} tone="red" onAction={{ retry_camera: () => void start() }} /> : null}
    {blocked.length ? <View accessibilityRole="alert" style={{ gap: 4 }} testID="ly-do-chan">{blocked.map((r) => <Text key={r} style={{ color: K.amber, fontWeight: '600' }}>{`• ${r}`}</Text>)}</View> : null}
    {onStage ? null : shootRow}
    {liveVisible && ready && (!compact || !gate.allowed) && <Card>
      <Disclosure title="Kiểm tra trước khi chụp" summary={gate.allowed ? 'Có thể chụp' : statusText} icon="checkmark-done-outline">
        <GateList checks={gate.checks} />
      </Disclosure>
    </Card>}
    {arAvailable && <Button label={useAr ? 'Dùng camera thường (không có AR)' : 'Dùng camera AR'} icon="swap-horizontal" variant="ghost" disabled={busy} onPress={() => { generation.current++; setLive(false); setReady(false); setTracking(null); setCameraMode(useAr ? 'standard' : 'ar'); }} />}
  </View>;
}

export type SetControls = { needsPermission: boolean; busy: boolean; shutter: ReactNode };

function CameraActions({ live, allowed, busy, useAr, adding, start, take }: {
  live: boolean; allowed: boolean; busy: boolean; useAr: boolean; prefer?: 'camera' | 'library'; adding: boolean;
  start: () => void; take: () => void;
}) {
  return (
    <View testID="camera-actions" style={{ flexDirection: 'row', gap: 10 }}>
      {live
        ? <Button label={allowed ? (adding ? 'Chụp thêm' : 'Chụp ảnh') : 'Chờ đạt điều kiện'} icon="camera" loading={busy} disabled={!allowed} onPress={() => void take()} style={{ flex: 1 }} />
        : <Button label={useAr ? 'Mở camera AR' : 'Mở camera'} icon="camera" variant="primary" loading={busy} onPress={start} style={{ flex: 1 }} />}
    </View>
  );
}
