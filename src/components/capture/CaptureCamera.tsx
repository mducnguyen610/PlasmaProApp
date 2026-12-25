import { AngleCue, Grip, ScanCue } from './ShotGuide';
import { cameraPrompt, scanArrow } from './cameraPrompt';
import { AimHint, AimLayer } from './AimLayer';
import { arrowSpot, LiveGuide, ReferenceBand } from './LiveGuide';
import { aligned, autoStep } from '@/lib/capture/autoShot';
import { emptyHold, HOLD_MS } from '@/lib/capture/steady';
import { useCaptureCamera } from '@/lib/capture/useCaptureCamera';
import type { CaptureOptions } from '@/lib/capture/useCaptureCamera';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView } from 'expo-camera';
import { useLayoutEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { ActivityIndicator, Animated, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { IssueNotice } from '@/components/RecordParts';
import { ARCameraView, arViewInBuild } from '@/components/ARCameraView';
import { useInk, useSurface } from '@/components/surface';
import { Text } from '@/components/Text';
import { ActionPressable, Button, Card, Disclosure, Muted } from '@/components/ui';
import { WoundOverlay } from '@/components/WoundOverlay';
import { CAPTURE_DISTANCE, type ARTone } from '@/lib/capture/ar';
import { CAPTURE_PROFILE_LABEL, type GateCheck } from '@/lib/capture/gate';
import { C, captureUI, space, stage, T, type Ink } from '@/theme';

export type { CapturedPhoto } from '@/lib/capture/useCaptureCamera';

const toneColor = (K: Ink): Record<ARTone, string> => ({ green: K.green, amber: K.amber, red: K.red, gray: K.textSoft });

/**
 * 14/12/2026: khung ngắm kiểu Face ID trên màn camera của buồng chụp nền tối: bốn góc sáng nhẹ và làm tối phần ngoài khung.
 * Chỉ là lớp phủ hướng dẫn trên màn hình (pointerEvents none); ảnh chụp lấy từ camera nên không chứa lớp phủ này.
 */
export function Viewfinder({ testID = 'khung-ngam', compact = false }: { testID?: string; compact?: boolean }) {
  const inset = compact ? { x: '4%', y: '4%' } as const : { x: '10%', y: '10%' } as const;
  const arm = compact ? 16 : 30, thick = compact ? 2 : 3;
  const corner = (pos: 'tl' | 'tr' | 'bl' | 'br') => {
    const top = pos[0] === 't', left = pos[1] === 'l';
    return <View key={pos} style={{ position: 'absolute', width: arm, height: arm, [top ? 'top' : 'bottom']: -thick, [left ? 'left' : 'right']: -thick,
      [top ? 'borderTopWidth' : 'borderBottomWidth']: thick, [left ? 'borderLeftWidth' : 'borderRightWidth']: thick, borderColor: stage.corner,
      [`border${top ? 'Top' : 'Bottom'}${left ? 'Left' : 'Right'}Radius`]: 10, opacity: 0.92 }} />;
  };
  return <View pointerEvents="none" testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
    {!compact && <>
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: inset.y, backgroundColor: stage.dim }} />
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: inset.y, backgroundColor: stage.dim }} />
    <View style={{ position: 'absolute', left: 0, top: inset.y, bottom: inset.y, width: inset.x, backgroundColor: stage.dim }} />
    <View style={{ position: 'absolute', right: 0, top: inset.y, bottom: inset.y, width: inset.x, backgroundColor: stage.dim }} />
    </>}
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
export type CaptureCameraProps = Omit<CaptureOptions,'arViewInBuild'> & {
  auto?:boolean;
  setAuto?:(value:boolean)=>void;
  suspendAuto?:boolean;
  onControls?:(controls:SetControls|null)=>void;
  direction?:keyof typeof Ionicons.glyphMap;
  adding?:boolean;
  captured?:number;
  identityHeight?:number;
  /** Phần chân màn cao hơn một dòng trạng thái và hàng nút chụp, khi chữ lớn làm nhãn xuống dòng. */
  footerExtra?:number;
};

/** Phần dưới khung ngắm trên màn thấp: hai dòng câu nhắc và một dòng gợi ý chạm. Giữ sẵn chỗ để khung không co khi câu nhắc đổi. */
const GUIDE_PANEL = 74;

export function CaptureCamera(props: CaptureCameraProps) {
  const {needTwo,guideIndex,direction,compact=false,adding=false,onControls}=props;
  const controller=useCaptureCamera({...props,arViewInBuild});
  const {live,liveVisible,ready,busy,allowed,canTake,opening,needsPermission,permission,arAvailable,useAr,view,
    liveWound,gate,statusText,firstBlock,error,issueCode,blocked,guidance,reference}=controller;
  const {camera,arCamera,focusPoint,onCameraReady,onCameraError,onTracking,onARError,setView}=controller.bindings;
  const {start,take,switchCamera,aimAt}=controller.actions;
  const {uri:previous,visible:ghost,holding}=reference;
  const {tip,ar:{distanceM:distance,farther},stamps,stability}=guidance;
  const { height: winH, width: winW, fontScale } = useWindowDimensions();
  const onStage = useSurface() === 'stage';
  const insets = useSafeAreaInsets();
  // Reserve the parent header, filmstrip and fixed shutter plus the guidance rows.
  // Large text can wrap both the identity in the parent and the instruction.
  // Keep a stable minimum across live messages and reserve extra space for wrapping.
  const [rowHeight, setRowHeight] = useState(0);
  const [hintHeight, setHintHeight] = useState(0);
  const roomy = winH - insets.top - insets.bottom - winW >= 418 && fontScale<=1.15;
  // Màn rất hẹp với chữ lớn: câu nhắc chính cao hơn hai dòng thường thì bỏ lời mời chạm, hình cầm máy nhỏ và rút gọn dòng trạng thái,
  // để câu nhắc không bị cắt. Hình lớn vẫn có ở nút trợ giúp. Kết quả sau khi chạm vẫn hiện.
  const crowded = winW < 340 && rowHeight > GUIDE_PANEL - 22;
  const panelHeight = rowHeight + (crowded && !controller.aim || !hintHeight ? 0 : hintHeight + space.xxs);
  const extraPanel = roomy ? 0 : Math.max(0, panelHeight - GUIDE_PANEL, winW < 340 ? 0 : 98 - GUIDE_PANEL);
  const wrappedIdentity = Math.max(0,(props.identityHeight ?? 0)-18);
  const controlsHeight = (roomy ? 312 : 319) + wrappedIdentity + Math.max((fontScale-1)*90, props.footerExtra ?? 0, 0) + extraPanel;
  const shutterDisabled = live ? !canTake : busy || opening;
  const prompt = cameraPrompt(controller);
  const steady = stability === 'steady';
  const [countdown, setCountdown] = useState(0);
  const seconds = Math.max(1, Math.ceil((1-countdown)*HOLD_MS/1000));
  const { auto, setAuto, suspendAuto } = props;
  const firedIndex = useRef<number | undefined>(undefined);
  const [confirmed, confirmAngle] = useState<number | undefined>(undefined);
  const manualAngle = !needTwo && !!guideIndex && !useAr;
  const angleConfirmed = manualAngle && auto && confirmed === guideIndex;
  const verifyAngle = auto && manualAngle && !angleConfirmed;
  // A pause or a different slot invalidates the prior operator confirmation.
  if (confirmed !== undefined && !angleConfirmed) confirmAngle(undefined);
  const hold = useRef(emptyHold());
  const autoAvailable = compact && guideIndex !== undefined && liveVisible && ready && !error &&
    !issueCode && (!guideIndex || (needTwo ? ghost : !useAr || (guidance.pose?.status === 'tracked' && guidance.pose.source === 'ar')));
  const good = canTake && steady && aligned(guidance, useAr) && !holding && !error && !issueCode;
  const green = good && (!manualAngle || angleConfirmed);
  const signal = !canTake ? stage.red : green ? stage.green : stage.amber;
  const counting = green && auto && autoAvailable && !suspendAuto && !busy;
  const [guideScale] = useState(()=>new Animated.Value(1));
  useLayoutEffect(()=>{
    const ease = Animated.timing(guideScale,{toValue:green&&roomy?0.8:1,duration:200,useNativeDriver:false});
    ease.start();
    return ()=>ease.stop();
  },[green,guideScale,roomy]);
  const keepTallest = (set: Dispatch<SetStateAction<number>>) => ({ nativeEvent }: LayoutChangeEvent) => {
    const height = Math.ceil(nativeEvent.layout.height);
    if (!busy && !holding && !roomy) set(old => Math.max(old, height));
  };
  const cameraSide = compact && onStage
    ? Math.max(138, Math.min(winW, winH - insets.top - insets.bottom - controlsHeight))
    : Math.max(280, Math.min(440, Math.round(winH * (onStage ? 0.42 : 0.5))));

  // Hình minh họa rộng khoảng 40% màn từ 360 px, giữ tỷ lệ và không thu nhỏ khi sẵn sàng.
  // Màn hẹp hơn nhường chỗ cho khung ngắm và câu nhắc, hình lớn xem ở nút trợ giúp.
  const guideWidth = roomy ? 224 : winW < 340 ? 96 : Math.min(160, Math.round(winW * 0.4));
  // Khung nhỏ hơn mức này thì lời nhắc chạm chuyển ra ngoài ảnh để không che tâm, bờ và tem.
  const hintOutside = compact && cameraSide < 260;
  const aimHint = controller.canAim && !holding && !(hintOutside && crowded && !controller.aim) ? <AimHint aim={controller.aim} found={!!liveWound?.found} outside={hintOutside} /> : undefined;

  const K = useInk();
  const TONE_COLOR = toneColor(K);
  const overlayColor = TONE_COLOR[gate.allowed ? 'green' : liveWound?.found ? 'amber' : 'gray'];
  // Giữ các thao tác ở chân màn, không chuyển camera hoặc bộ kiểm tra chất lượng ra ngoài.
  const actions = useRef({ start, take });
  useLayoutEffect(() => { actions.current = { start, take }; });
  useLayoutEffect(() => {
    if (!auto) {
      firedIndex.current = undefined;
    }
    // A series can advance only after the parent accepts a different slot.
    if (!auto || !autoAvailable || suspendAuto || busy || verifyAngle ||
        guidance.index !== guideIndex || firedIndex.current === guideIndex) {
      hold.current = emptyHold();
      setCountdown(0);
      if (auto && (error || issueCode)) setAuto?.(false);
      return;
    }
    const next = autoStep(hold.current, guidance, good, Date.now(), useAr);
    hold.current = next.state;
    setCountdown(Math.floor(next.progress*30)/30);
    if (next.fire) {
      firedIndex.current = guideIndex;
      void actions.current.take(HOLD_MS);
    }
  }, [auto, autoAvailable, suspendAuto, busy, guidance, good, useAr, setAuto, verifyAngle, guideIndex, error, issueCode, liveVisible]);
  const matched = needTwo && !!guideIndex && guidance.overlap?.status === 'matched';
  const waiting = auto && (suspendAuto || busy);
  const needsCorrection = prompt.tone === 'attention' || holding;
  const confirmNow = verifyAngle && !needsCorrection && autoAvailable && !waiting && allowed;
  const manualCheck = manualAngle && !angleConfirmed && !needsCorrection;
  const checking = !guidance.quality || !stamps.overlay;
  const instruction = !compact ? tip : waiting ? 'Đang xử lý ảnh…'
    : !allowed ? statusText : needsCorrection ? prompt.action
    : manualCheck ? tip
    : counting ? 'Giữ yên · Tự chụp sau ' + seconds + ' giây'
    : green ? 'Sẵn sàng. Bấm chụp'
    : matched ? 'Giữ yên, kiểm tra vùng chung'
    : aligned(guidance,useAr) ? tip : prompt.action;
  const detail = !canTake ? 'Chưa thể chụp'
    : needsCorrection ? prompt.detail || stamps.label
    : manualCheck ? crowded ? 'Kiểm tra góc' : 'Tự kiểm tra góc chụp'
    : green && guidance.border ? 'Bờ '+guidance.border+' · '+stamps.label
    : green ? stamps.label
    : matched ? (guideIndex===4 ? 'Đã khớp. Kiểm tra bờ cuối' : 'Đã thấy vùng chung')
    : checking ? (stamps.count === null ? 'Đang kiểm tra tem' : stamps.label)
    : !aligned(guidance,useAr) ? prompt.detail || 'Kiểm tra trước khi chụp tay'
    : 'Giữ yên';
  const showCount = canTake && !green && !needsCorrection && stamps.count!==null && detail!==stamps.label;
  // Một hướng duy nhất cho câu nhắc, mũi tên trên ảnh, sơ đồ quét và nhãn trợ năng.
  const move = waiting || !allowed ? null : manualCheck ? guidance.move : good ? null : prompt.move;
  // Nhãn "Viền gợi ý" tránh cả tem lẫn mũi tên dịch máy.
  const spot = move && view.width > 0 ? arrowSpot(view.width, move, guidance.stamps.overlay) : undefined;
  const avoid = [...(guidance.stamps.overlay?.corners ?? []),
    ...(spot ? [[-1, 1].map(k => [(spot.x + k * spot.diameter / 2) / view.width, (spot.y + k * spot.diameter / 2) / view.width])] : [])];
  // Số tem còn thiếu hiện ngay trên nút chụp. Dòng này không khóa chụp tay và không tính là đủ điều kiện.
  const lacking = canTake && stamps.count !== null ? Math.max(0, stamps.required - stamps.count) : 0;
  const status = !liveVisible || !ready || busy ? '' : lacking ? `Thiếu ${lacking} tem`
    : stamps.count === null && checking ? 'Đang dò tem' : detail + (showCount ? ' · ' + stamps.label : '');
  const statusColor = lacking ? stage.amber : green || !canTake || needsCorrection ? signal : stage.textBody;
  const symbol = !canTake ? 'close-circle' : green ? 'checkmark-circle' : 'alert-circle';
  useLayoutEffect(() => {
    if (!onControls) return;
    onControls({
      busy, needsPermission, autoAvailable: autoAvailable || !!(auto && liveVisible && ready),
      status, statusColor, lacking,
      confirmAngle: confirmNow ? () => confirmAngle(guideIndex) : undefined,
      shutter: <ActionPressable testID="nut-chup-bo" accessibilityRole="button"
        accessibilityLabel={live ? (allowed ? (adding ? 'Chụp thêm' : 'Chụp ảnh') : 'Chờ đạt điều kiện') : (useAr ? 'Mở camera AR' : 'Mở camera')}
        accessibilityState={{ disabled: shutterDisabled, busy }}
        disabled={shutterDisabled} onPress={() => { setAuto?.(false); return live ? actions.current.take() : actions.current.start(); }}
        style={({ pressed }) => ({ width: captureUI.shutter, height: captureUI.shutter, borderRadius: captureUI.shutter/2, borderWidth: 3, borderColor: live ? signal : stage.text,
          opacity: pressed ? 0.5 : 1, alignItems: 'center', justifyContent: 'center' })}>
        {counting && <Svg testID="vong-tu-chup" pointerEvents="none" width={captureUI.shutter} height={captureUI.shutter}
          style={{position:'absolute'}} viewBox="0 0 70 70">
          <Circle cx={35} cy={35} r={30} stroke={stage.green} strokeWidth={3} fill="none"
            strokeDasharray={[60*Math.PI*countdown,60*Math.PI]} transform="rotate(-90 35 35)"/>
        </Svg>}
        <View style={{ width: captureUI.disc, height: captureUI.disc, borderRadius: captureUI.disc/2, backgroundColor: stage.text, alignItems: 'center', justifyContent: 'center' }}>
          {busy || opening ? <ActivityIndicator color={stage.bg} /> : !live ? <Ionicons name="camera" size={28} color={stage.bg} />
            : shutterDisabled ? <Ionicons name="lock-closed" size={22} color={stage.bg} /> : null}
        </View>
      </ActionPressable>,
    });
    return () => onControls(null);
  }, [onControls, needsPermission, opening, live, allowed, busy, useAr, shutterDisabled, adding, autoAvailable, signal, setAuto, auto, liveVisible, ready, counting, countdown,
    status, statusColor, lacking, confirmNow, guideIndex]);
  const shootRow = onControls ? null : <CameraActions {...{ live, allowed, shutterDisabled, busy, useAr, adding, start, take }} />;
  if (needsPermission && !permission) return <View />;
  if (needsPermission) return <View testID="cap-quyen-camera" style={{ minHeight: winH * 0.44, gap: 16, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: K.text, fontWeight: '700', textAlign: 'center', fontSize: T.titleM }}>Cho phép sử dụng camera</Text>
    <Text style={{ color: K.textSoft, textAlign: 'center', fontSize: T.small }}>Tránh chụp khuôn mặt và thông tin cá nhân.</Text>
    <Button label="Cấp quyền" onPress={() => void start()} />
  </View>;
  const instructionText = <View style={{ alignItems: 'center', gap: space.xxs }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
      {compact && <Ionicons name={symbol} size={20} color={signal} />}
      {direction && allowed && !guidance.correction && <Ionicons name={direction} size={22} color={K.text} />}
      <Text testID="huong-dan-chup" accessibilityLiveRegion="polite" style={{ flexShrink: 1, fontSize: compact && winW>=365 ? T.titleM : T.body, fontWeight: '700', textAlign: 'center', color: K.text }}>{instruction}</Text>
    </View>
    {!compact && <Text testID="khoang-cach-chup" style={{ fontSize: T.body, textAlign: 'center', color: farther ? K.amber : K.text }}>{farther && distance!==null ? `${Math.round(distance * 1000) / 10} cm · Nên chụp ở ${CAPTURE_DISTANCE}` : `Cách vết thương ${CAPTURE_DISTANCE.replace('–', '\u2060–\u2060')}.`}</Text>}
  </View>;
  return <View style={{ gap: compact ? space.xs : space.m }}>
    {onStage ? null : instructionText}
    <View testID="khung-camera" onLayout={(e) => setView({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} style={{ width: compact && issueCode ? 0 : cameraSide, maxWidth: '100%', aspectRatio: 1, alignSelf: 'center', backgroundColor: onStage ? '#000000' : C.text, borderRadius: onStage ? 12 : 24, overflow: 'hidden' }}>
      {liveVisible ? useAr
        ? <ARCameraView ref={arCamera} style={{ flex: 1 }} focusPoint={focusPoint} onTracking={onTracking} onError={onARError} />
        : <CameraView ref={camera} style={{ flex: 1 }} facing="back" flash="off" enableTorch={false} animateShutter={false} onCameraReady={onCameraReady} onMountError={onCameraError} />
        : compact ? null : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 35 }}>
          <Ionicons name="camera-outline" size={44} color={C.onDarkSoft} />
          <Text style={{ color: C.onDarkSoft, textAlign: 'center', marginTop: 12, lineHeight: 22 }}>{<>Ứng dụng kiểm tra độ sáng{useAr ? ', theo dõi AR và khoảng cách' : ''} trước khi chụp. Giữ camera vuông góc với bề mặt vết thương.</>}</Text>
        </View>}
      {liveVisible && onStage && !holding ? <Viewfinder compact={compact} /> : null}
      {liveVisible && !holding && <WoundOverlay detection={liveWound} viewWidth={view.width} viewHeight={view.height} color={overlayColor} suggestion={compact} avoid={avoid}
        label={compact ? undefined : gate.allowed ? 'Vết thương · đạt' : 'Vết thương'} />}
      {!compact && liveVisible && <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 14, top: 14, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: C.scrim }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: overlayColor }} />
        <Text testID="trang-thai-chup" style={{ color: C.onPrimary, fontWeight: '700' }}>{gate.allowed ? 'Sẵn sàng chụp' : 'Chưa đạt'}</Text>
      </View>}
      {compact && previous && ghost && liveVisible && view.width>0 &&
        <ReferenceBand uri={previous} side={view.width} reference={reference} overlap={guidance.overlap}/>}
      {compact && liveVisible && ready && !holding && view.width>0 && guideIndex!==undefined &&
        <LiveGuide side={view.width} move={move}
          stability={guidance.stability} preview={guidance.stamps.overlay}/>}
      {controller.canAim && !holding && view.width>0 && <AimLayer side={view.width} aim={controller.aim} onAim={aimAt} hint={hintOutside ? undefined : aimHint} />}
      {compact && liveVisible && !holding && <View pointerEvents="none" testID="tin-hieu-chup" accessible accessibilityLabel={!canTake?'Đỏ. Chưa thể chụp':green?'Xanh. Sẵn sàng chụp':'Cam. Kiểm tra trước khi chụp tay'}
        style={{position:'absolute',inset:0,borderWidth:3,borderColor:signal,borderRadius:space.m}}>
      </View>}
    </View>
    {compact && liveVisible && onStage && <View style={{ gap: space.xxs }}>
      <View onLayout={keepTallest(setRowHeight)} style={{flexDirection:roomy?'column-reverse':'row',alignItems:'center',paddingHorizontal:space.xs,gap:roomy?space.m:space.xs,paddingTop:roomy?space.s:0}}>
        {guideIndex!==undefined && !crowded && <Animated.View testID="minh-hoa-chup" style={{width:guideWidth,alignItems:'center',transform:[{scale:guideScale}]}}>
          {needTwo ? <ScanCue edge={reference.edge} index={guideIndex} captured={props.captured ?? guideIndex} arrow={scanArrow(prompt,guidance.move)} height={roomy?88:Math.min(88,guideWidth/2)}/>
            : guideIndex ? <AngleCue index={guideIndex} height={roomy?90:Math.round(guideWidth*(winW<340?0.5:2/3))}/> : <Grip compact tilt={false} height={roomy?undefined:Math.round(guideWidth*128/300)}/>}
        </Animated.View>}
        <View style={{flex:roomy?undefined:1, gap:space.xxs, alignItems:'center'}}>
        {instructionText}
        </View>
      </View>
      {hintOutside && aimHint && <View onLayout={keepTallest(setHintHeight)}>{aimHint}</View>}
    </View>}
    {onStage && !compact ? instructionText : null}
    {liveVisible && !compact ? <Text testID="trang-thai-dieu-kien" accessibilityLiveRegion="polite" style={{ textAlign: 'center', fontWeight: '600', color: gate.allowed ? K.green : K.amber }}>{gate.allowed || !ready ? statusText : `Cần sửa: ${statusText}`}</Text> : null}
    {onStage ? shootRow : null}
    {!compact && <Muted>{`Chế độ: ${CAPTURE_PROFILE_LABEL[useAr ? 'ar_live' : 'standard_live']}${useAr ? '' : '. Camera thường không đo khoảng cách.'}`}</Muted>}
    {!compact && live && ready && !gate.allowed && firstBlock ? <Text accessibilityLiveRegion="polite" style={{ color: firstBlock.ok === false ? K.amber : K.textSoft, fontWeight: '700' }}>{`${firstBlock.ok === false ? 'Chưa đạt' : 'Đang kiểm tra'}: ${firstBlock.label}`}</Text> : null}
    {error && (!compact || !liveVisible || !allowed) ? <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>{error}</Text> : null}
    {issueCode ? <IssueNotice code={issueCode} tone="red" onAction={{ retry_camera: () => void start() }} /> : null}
    {blocked.length ? <View accessibilityRole="alert" style={{ gap: 4 }} testID="ly-do-chan">{blocked.map((r) => <Text key={r} style={{ color: K.amber, fontWeight: '600' }}>{`• ${r}`}</Text>)}</View> : null}
    {onStage ? null : shootRow}
    {liveVisible && ready && !compact && <Card>
      <Disclosure title="Kiểm tra trước khi chụp" summary={gate.allowed ? 'Có thể chụp' : statusText} icon="checkmark-done-outline">
        <GateList checks={gate.checks} />
      </Disclosure>
    </Card>}
    {arAvailable && (!compact || (useAr && (!!issueCode || !!error || !allowed))) && <Button label={useAr ? 'Dùng camera thường (không có AR)' : 'Dùng camera AR'} icon="swap-horizontal" variant="ghost" disabled={busy} onPress={()=>{setAuto?.(false);switchCamera();}} />}
  </View>;
}

export type SetControls = { needsPermission: boolean; busy: boolean; autoAvailable: boolean; shutter: ReactNode;
  /** Dòng trạng thái sát nút chụp và số tem còn thiếu. */
  status: string; statusColor: string; lacking: number;
  /** Có khi không dùng AR và ảnh hiện tại đang chờ bác sĩ xác nhận đúng góc. Chỉ có hiệu lực cho một góc. */
  confirmAngle?: () => void };

function CameraActions({ live, allowed, shutterDisabled, busy, useAr, adding, start, take }: {
  live: boolean; shutterDisabled: boolean; allowed: boolean; busy: boolean; useAr: boolean; prefer?: 'camera' | 'library'; adding: boolean;
  start: () => void; take: () => void;
}) {
  return (
    <View testID="camera-actions" style={{ flexDirection: 'row', gap: 10 }}>
      {live
        ? <Button label={allowed ? (adding ? 'Chụp thêm' : 'Chụp ảnh') : 'Chờ đạt điều kiện'} icon="camera" loading={busy} disabled={shutterDisabled} onPress={() => void take()} style={{ flex: 1 }} />
        : <Button label={useAr ? 'Mở camera AR' : 'Mở camera'} icon="camera" variant="primary" loading={busy} disabled={shutterDisabled} onPress={start} style={{ flex: 1 }} />}
    </View>
  );
}
