import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Crypto from 'expo-crypto';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, useWindowDimensions, View } from 'react-native';

import { IssueNotice } from '@/components/RecordParts';
import { ARCameraView, arViewInBuild, type ARCameraHandle } from '@/components/ARCameraView';
import { Text } from '@/components/Text';
import { Button, Card, Muted, SectionTitle } from '@/components/ui';
import { WoundOverlay } from '@/components/WoundOverlay';
import { getRecognizer } from '@/lib/ai';
import { analyzeImage } from '@/lib/capture/analyzeImage';
import { assessCapture, type ARCaptureData, type ARSessionError, type ARTone, type ARTrackingEvent } from '@/lib/capture/ar';
import { inspectCapabilities } from '@/lib/capture/capabilities';
import { CAPTURE_PROFILE_LABEL, captureGate, createShutter, galleryGate, gateRecord, guardedCapture, type GateCheck, type GateRecord, type GateResult } from '@/lib/capture/gate';
import { DEFAULT_ROI } from '@/lib/capture/quality';
import type { DeviceCapabilities } from '@/lib/capture/types';
import { useWoundTracker } from '@/lib/capture/useWoundTracker';
import { waitForFrame } from '@/lib/capture/waitForFrame';
import { coverMap } from '@/lib/capture/woundDetect';
import { localDay } from '@/lib/course';
import { pickPhoto, type PickedPhoto } from '@/lib/photos';
import { C } from '@/theme';

/** Ảnh vừa qua cổng điều kiện. Chưa thuộc hồ sơ nào: màn gọi giữ trong bộ nhớ cho tới khi lưu hoặc hủy. */
export type CapturedPhoto = PickedPhoto & {
  imageSource: 'live_camera' | 'gallery';
  takenAt: string | null;
  ar?: ARCaptureData;
  sessionId: string;
  gate: GateRecord;
};

const TONE_COLOR: Record<ARTone, string> = { green: C.green, amber: C.amber, red: C.red, gray: C.textSoft };

function GateList({ checks }: { checks: GateCheck[] }) {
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
 * Ảnh thư viện qua cổng ảnh tĩnh riêng và mang nhãn nguồn "Ảnh từ thư viện".
 */
/**
 * 07/12/2026 (FR9): prefer cho biết lần mở lại sau ảnh mờ. 'camera': mở camera ngay khi đã có quyền (chụp lại là thao tác chính).
 * 'library': ảnh trước lấy từ thư viện; nút "Chọn ảnh khác" thành thao tác chính (trình duyệt chỉ mở hộp chọn tệp khi người dùng chạm).
 */
export function CaptureCamera({ onCaptured, onCapabilities, prefer, instruction = 'Hướng camera vào vết thương' }: {
  onCaptured: (photo: CapturedPhoto) => void; onCapabilities?: (c: DeviceCapabilities) => void; prefer?: 'camera' | 'library';
  /** 09/12/2026: một hướng dẫn chính, hiện trên khung camera. Không báo đã nhận diện nhãn hay tỷ lệ (mô-đun chưa trả các trạng thái này). */
  instruction?: string;
}) {
  const [permission, requestPermission] = useCameraPermissions();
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
  const { height: winH } = useWindowDimensions();
  const cameraH = Math.max(280, Math.min(440, Math.round(winH * 0.5)));

  const arAvailable = arViewInBuild && capabilities?.arAdapter === 'available';
  const useAr = arAvailable && cameraMode === 'ar';
  const liveVisible = live && focused && active;
  const tracker = useWoundTracker(liveVisible && ready && !busy, useAr ? 'ar' : 'camera', camera);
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
      if (state === 'background') { setLive(false); session.current = Crypto.randomUUID(); }
    });
    return () => { sub.remove(); };
  }, []);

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

  // Chụp lại sau ảnh mờ: mở camera ngay, một lần, khi quyền camera đã có (không tự hỏi quyền).
  const autoStarted = useRef(false);
  useEffect(() => {
    if (prefer !== 'camera' || autoStarted.current || !permission?.granted) return;
    autoStarted.current = true;
    void start();
  }, [prefer, permission?.granted]); // eslint-disable-line react-hooks/exhaustive-deps

  // Đường chụp duy nhất. Không có tham số hay nút nào bỏ qua điều kiện.
  const take = async () => {
    if (busy) return;
    setError(''); setBlocked([]); setBusy(true);
    const token = generation.current;
    try {
      const out = await guardedCapture(shutter.current, () => gateRef.current, async (g) => {
        const capturedAt = new Date().toISOString();
        if (useAr) {
          if (!arCamera.current) throw new Error('Camera AR chưa sẵn sàng.');
          const shot = await arCamera.current.capture();
          return { g, capturedAt, photo: { uri: shot.uri, ext: 'jpg' as const, captureDate: localDay(capturedAt), width: shot.width, height: shot.height, sourceDateKnown: true, ar: shot.ar } };
        }
        // Chờ vòng lấy khung bám vết thương dừng hẳn trước khi chụp ảnh thật.
        await new Promise((resolve) => setTimeout(resolve, Platform.OS === 'web' ? 50 : 450));
        await waitForFrame();
        if (!camera.current) throw new Error('Camera chưa sẵn sàng.');
        const picture = await camera.current.takePictureAsync({ quality: 1, imageType: 'jpg', exif: false, skipProcessing: false });
        if (!picture?.uri) throw new Error('Camera chưa trả về ảnh.');
        return { g, capturedAt, photo: { uri: picture.uri, ext: 'jpg' as const, captureDate: localDay(capturedAt), width: picture.width, height: picture.height, sourceDateKnown: true } };
      });
      if (!out.ok) {
        if (out.reason === 'blocked') setBlocked(out.gate?.reasons ?? []);
        return;
      }
      if (token !== generation.current || !mounted.current) return;
      const { g, capturedAt, photo } = out.value;
      generation.current++; setLive(false); setReady(false);
      onCaptured({ ...photo, imageSource: 'live_camera', takenAt: capturedAt, sessionId: session.current, gate: gateRecord(g, capturedAt) });
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa chụp được ảnh.'); }
    finally { if (mounted.current) setBusy(false); }
  };

  // Ảnh thư viện: kiểm tra riêng trên ảnh tĩnh; không đạt thì không nhận ảnh.
  const fromLibrary = async () => {
    generation.current++; setLive(false); setReady(false); setError(''); setBlocked([]); setIssueCode(null); setBusy(true);
    try {
      const picked = await pickPhoto('library');
      if (!picked || !mounted.current) return;
      const found = await getRecognizer().recognize(picked.uri).catch(() => null);
      const roi = found?.found && found.box ? found.box : DEFAULT_ROI;
      const quality = await analyzeImage(picked.uri, roi).catch(() => null);
      const g = galleryGate({ decoded: !!found || !!quality?.metrics, woundFound: found ? found.found : null, quality });
      if (!g.allowed) { setBlocked(g.reasons); setError('Ảnh từ thư viện chưa đạt kiểm tra ảnh tĩnh nên không dùng được. Hãy chọn ảnh khác hoặc chụp trực tiếp.'); return; }
      onCaptured({ ...picked, imageSource: 'gallery', takenAt: null, sessionId: session.current, gate: gateRecord(g, new Date().toISOString()) });
    } catch { setError('Không đọc được ảnh đã chọn.'); }
    finally { if (mounted.current) setBusy(false); }
  };

  const overlayColor = TONE_COLOR[gate.allowed ? 'green' : liveWound?.found ? 'amber' : 'gray'];
  const firstBlock = gate.checks.find((c) => (c.required && c.ok !== true) || c.ok === false);
  return <View style={{ gap: 12 }}>
    <View onLayout={(e) => setView({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} style={{ height: cameraH, backgroundColor: C.text, borderRadius: 24, overflow: 'hidden' }}>
      {liveVisible ? useAr
        ? <ARCameraView ref={arCamera} style={{ flex: 1 }} focusPoint={focusPoint} onTracking={onTracking} onError={onARError} />
        : <CameraView ref={camera} style={{ flex: 1 }} facing="back" flash="off" enableTorch={false} animateShutter={false} onCameraReady={onCameraReady} onMountError={onCameraError} />
        : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 35 }}>
          <Text testID="huong-dan-chup" style={{ color: C.onPrimary, fontSize: 23, fontWeight: '700', textAlign: 'center' }}>{instruction}</Text>
          <Text style={{ color: C.onDarkSoft, textAlign: 'center', marginTop: 12, lineHeight: 22 }}>Ứng dụng kiểm tra vết thương trong khung, độ sáng{useAr ? ', theo dõi AR và khoảng cách' : ''} rồi mới cho chụp. Tránh để lộ khuôn mặt hoặc thông tin cá nhân.</Text>
        </View>}
      {liveVisible && <WoundOverlay detection={liveWound} viewWidth={view.width} viewHeight={view.height} color={overlayColor} label={gate.allowed ? 'Vết thương · đạt' : 'Vết thương'} />}
      {liveVisible && <View pointerEvents="none" style={{ position: 'absolute', left: 14, right: 14, top: 58, alignItems: 'center' }}>
        <Text testID="huong-dan-chup" style={{ color: C.onPrimary, fontWeight: '700', textAlign: 'center', backgroundColor: C.scrim, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, overflow: 'hidden' }}>{instruction}</Text>
      </View>}
      {liveVisible && <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 14, top: 14, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: C.scrim }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: overlayColor }} />
        <Text testID="trang-thai-chup" style={{ color: C.onPrimary, fontWeight: '700' }}>{gate.allowed ? 'Sẵn sàng chụp' : 'Chưa đạt'}</Text>
      </View>}
      {liveVisible && <View style={{ position: 'absolute', bottom: 18, left: 16, right: 16, padding: 12, borderRadius: 12, backgroundColor: C.scrim }}>
        <Text style={{ color: C.onPrimary, textAlign: 'center' }}>{!ready ? 'Đang mở camera…' : gate.allowed ? 'Đạt yêu cầu · có thể chụp' : firstBlock?.detail ?? readiness.headline}</Text>
      </View>}
    </View>
    <Muted>{`Chế độ: ${CAPTURE_PROFILE_LABEL[useAr ? 'ar_live' : 'standard_live']}${useAr ? '' : '. Không đo được khoảng cách và diện tích khi không có AR.'}`}</Muted>
    {live && ready && !gate.allowed && firstBlock ? <Text accessibilityLiveRegion="polite" style={{ color: firstBlock.ok === false ? C.amber : C.textSoft, fontWeight: '700' }}>{`${firstBlock.ok === false ? 'Chưa đạt' : 'Đang kiểm tra'}: ${firstBlock.label}`}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
    {issueCode ? <IssueNotice code={issueCode} tone="red" onAction={{ retry_camera: () => void start(), pick_library: () => void fromLibrary() }} /> : null}
    {blocked.length ? <View accessibilityRole="alert" style={{ gap: 4 }} testID="ly-do-chan">{blocked.map((r) => <Text key={r} style={{ color: C.amber, fontWeight: '600' }}>{`• ${r}`}</Text>)}</View> : null}
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button label={prefer === 'library' ? 'Chọn ảnh khác' : 'Chọn ảnh có sẵn'} icon="images-outline" variant={prefer === 'library' && !live ? 'primary' : 'secondary'} disabled={busy} onPress={fromLibrary} style={{ flex: 1 }} />
      {live
        ? <Button label={gate.allowed ? 'Chụp ảnh' : 'Chờ đạt điều kiện'} icon="camera" loading={busy} disabled={!gate.allowed} onPress={() => void take()} style={{ flex: 1 }} />
        : <Button label={useAr ? 'Mở camera AR' : 'Mở camera'} icon="camera" variant={prefer === 'library' ? 'secondary' : 'primary'} loading={busy} onPress={start} style={{ flex: 1 }} />}
    </View>
    {liveVisible && ready && <Card>
      <SectionTitle>Điều kiện chụp bắt buộc</SectionTitle>
      <GateList checks={gate.checks} />
    </Card>}
    {arAvailable && <Button label={useAr ? 'Dùng camera thường (không có AR)' : 'Dùng camera AR'} icon="swap-horizontal" variant="ghost" disabled={busy} onPress={() => { generation.current++; setLive(false); setReady(false); setTracking(null); setCameraMode(useAr ? 'standard' : 'ar'); }} />}
  </View>;
}
