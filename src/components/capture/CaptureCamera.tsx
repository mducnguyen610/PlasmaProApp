import { useExpertCapture } from './Spotlight';
import { AngleCue, ShotGuide } from './ShotGuide';
import { cameraPrompt, stampText } from './cameraPrompt';
import { FrameComparison, LiveGuide, ReferenceBand } from './LiveGuide';
import { aligned, autoStep } from '@/lib/capture/autoShot';
import { emptyHold, HOLD_MS } from '@/lib/capture/steady';
import { useCaptureCamera } from '@/lib/capture/useCaptureCamera';
import type { CaptureOptions } from '@/lib/capture/useCaptureCamera';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView } from 'expo-camera';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Pressable, useWindowDimensions, View } from 'react-native';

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
  feedback:boolean;
  auto?:boolean;
  setAuto?:(value:boolean)=>void;
  series?:boolean;
  startSeries?:()=>void;
  suspendAuto?:boolean;
  onControls?:(controls:SetControls|null)=>void;
  direction?:keyof typeof Ionicons.glyphMap;
  adding?:boolean;
};

const toolStyle = captureUI.action;

export function CaptureCamera(props: CaptureCameraProps) {
  const {feedback,needTwo,guideIndex,direction,compact=false,adding=false,onControls}=props;
  const expert = useExpertCapture();
  const controller=useCaptureCamera({...props,arViewInBuild});
  const {live,liveVisible,ready,busy,allowed,canTake,opening,needsPermission,permission,arAvailable,useAr,view,
    liveWound,gate,statusText,firstBlock,error,issueCode,blocked,guidance,reference}=controller;
  const {camera,arCamera,focusPoint,onCameraReady,onCameraError,onTracking,onARError,setView}=controller.bindings;
  const {start,take,switchCamera,dispatch}=controller.actions;
  const {uri:previous,visible:ghost,holding,layerLabel:layer,edgeLabel}=reference;
  const {tip,progress,ar:{distanceM:distance,farther},stamps,stability}=guidance;
  const { height: winH, width: winW, fontScale } = useWindowDimensions();
  const onStage = useSurface() === 'stage';
  const insets = useSafeAreaInsets();
  // Reserve the parent header, filmstrip and fixed shutter plus the guidance rows.
  // Large text can wrap both the identity in the parent and the instruction.
  // Keep a stable minimum across live messages and reserve extra space for wrapping.
  const [panelHeight, setPanelHeight] = useState(0);
  const extraPanel = Math.max(0, panelHeight - 96);
  const controlsHeight = 318 + Math.max(Math.max(0, fontScale - 1) * 200,
    extraPanel);
  const shutterDisabled = live ? !canTake : busy || opening;
  const prompt = cameraPrompt(controller);
  const stampStatus = stamps.status;
  const steady = stability === 'steady';
  const [toolsFor, setToolsFor] = useState<number | null>(null);
  const tools = !props.auto && toolsFor === guideIndex;
  const toolsLabel = tools ? 'Thu gọn' : previous ? 'Ảnh trước' : 'Chi tiết';
  const [seconds, setSeconds] = useState(3);
  const { auto, setAuto, suspendAuto, series } = props;
  const firedIndex = useRef<number | undefined>(undefined);
  const [confirmed, confirmAngle] = useState<number | undefined>(undefined);
  const manualAngle = !needTwo && !!guideIndex && !useAr;
  const verifyAngle = series && manualAngle && confirmed !== guideIndex;
  const hold = useRef(emptyHold());
  const autoAvailable = compact && guideIndex !== undefined && liveVisible && ready && !error &&
    !issueCode && (!guideIndex || (needTwo ? ghost : !useAr || (guidance.pose?.status === 'tracked' && guidance.pose.source === 'ar')));
  const good = canTake && steady && aligned(guidance, useAr) && !holding && !error && !issueCode;
  const signal = !allowed ? stage.red : good && !manualAngle ? stage.green : stage.amber;
  const showComparison = tools && !previous && winH - insets.top - insets.bottom - winW > 432 && fontScale <= 1.15;
  const stampColor = stampStatus === 'detected' ? stage.green
    : stampStatus === 'unknown' ? stage.textSoft : stage.amber;
  const cameraSide = compact && onStage
    ? Math.max(138, Math.min(winW, winH - insets.top - insets.bottom - controlsHeight - (feedback ? 34 : 0)))
    : Math.max(280, Math.min(440, Math.round(winH * (onStage ? 0.42 : 0.5))));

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
      if (auto && (!series || error || issueCode || !liveVisible)) setAuto?.(false);
      return;
    }
    const next = autoStep(hold.current, guidance, good, Date.now(), useAr);
    hold.current = next.state;
    setSeconds(Math.max(1, Math.ceil((1 - next.progress) * HOLD_MS / 1000)));
    if (next.fire) {
      firedIndex.current = guideIndex;
      if (!series) setAuto?.(false);
      void actions.current.take(HOLD_MS);
    }
  }, [auto, autoAvailable, suspendAuto, busy, guidance, good, useAr, setAuto, series, verifyAngle, guideIndex, error, issueCode, liveVisible]);
  useLayoutEffect(() => {
    if (!onControls) return;
    onControls({
      busy, needsPermission, autoAvailable,
      shutter: <ActionPressable testID="nut-chup-bo" accessibilityRole="button"
        accessibilityLabel={live ? (allowed ? (adding ? 'Chụp thêm' : 'Chụp ảnh') : 'Chờ đạt điều kiện') : (useAr ? 'Mở camera AR' : 'Mở camera')}
        accessibilityState={{ disabled: shutterDisabled, busy }}
        disabled={shutterDisabled} onPress={() => { setAuto?.(false); return live ? actions.current.take() : actions.current.start(); }}
        style={({ pressed }) => ({ width: captureUI.shutter, height: captureUI.shutter, borderRadius: captureUI.shutter/2, borderWidth: 3, borderColor: live ? signal : stage.text,
          opacity: pressed || shutterDisabled ? 0.5 : 1, alignItems: 'center', justifyContent: 'center' })}>
        <View style={{ width: captureUI.disc, height: captureUI.disc, borderRadius: captureUI.disc/2, backgroundColor: stage.text, alignItems: 'center', justifyContent: 'center' }}>
          {busy || opening ? <ActivityIndicator color={stage.bg} /> : !live ? <Ionicons name="camera" size={28} color={stage.bg} />
            : shutterDisabled ? <Ionicons name="lock-closed" size={22} color={stage.bg} /> : null}
        </View>
      </ActionPressable>,
    });
    return () => onControls(null);
  }, [onControls, needsPermission, opening, live, allowed, busy, useAr, shutterDisabled, adding, autoAvailable, signal, setAuto]);
  const shootRow = onControls ? null : <CameraActions {...{ live, allowed, shutterDisabled, busy, useAr, adding, start, take }} />;
  if (needsPermission && !permission) return <View />;
  if (needsPermission) return <View testID="cap-quyen-camera" style={{ minHeight: winH * 0.44, gap: 16, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: K.text, fontWeight: '700', textAlign: 'center', fontSize: T.titleM }}>Cho phép sử dụng camera</Text>
    <Text style={{ color: K.textSoft, textAlign: 'center', fontSize: T.small }}>Tránh chụp khuôn mặt và thông tin cá nhân.</Text>
    <Button label="Cấp quyền" onPress={() => void start()} />
  </View>;
  const matched = needTwo && !!guideIndex && guidance.overlap?.status === 'matched';
  const waiting = auto && (suspendAuto || busy);
  const needsCorrection = prompt.tone === 'attention' || holding;
  const confirmNow = verifyAngle && !needsCorrection && autoAvailable && !waiting;
  const instruction = !compact ? tip : waiting ? 'Đang xử lý ảnh…'
    : confirmNow ? 'Hướng máy về tâm'
    : auto && good && !verifyAngle ? 'Giữ yên · ' + seconds + ' giây'
    : matched && prompt.tone === 'positive' ? 'Dừng dịch máy. Giữ yên'
    : auto && allowed && aligned(guidance, useAr) && !verifyAngle ? 'Giữ yên để tự chụp'
    : good && !manualAngle ? 'Sẵn sàng chụp' : prompt.action;
  const detail = good && manualAngle ? (auto ? 'Đã xác nhận góc' : 'Tự kiểm tra góc chụp')
    : matched && prompt.tone === 'positive' ? (guideIndex===4 ? 'Đã khớp. Kiểm tra bờ cuối' : 'Đã thấy vùng chung. Kiểm tra phần mới')
    : prompt.tone === 'attention' && prompt.detail ? prompt.detail
    : auto && !steady && allowed ? 'Giữ máy ổn định' : stamps.label;
  const symbol = !allowed ? 'close-circle' : good && !manualAngle ? 'checkmark-circle' : 'alert-circle';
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
      {liveVisible && !holding && <WoundOverlay detection={liveWound} viewWidth={view.width} viewHeight={view.height} color={overlayColor} label={compact ? undefined : gate.allowed ? 'Vết thương · đạt' : 'Vết thương'} />}
      {!compact && liveVisible && <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 14, top: 14, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: C.scrim }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: overlayColor }} />
        <Text testID="trang-thai-chup" style={{ color: C.onPrimary, fontWeight: '700' }}>{gate.allowed ? 'Sẵn sàng chụp' : 'Chưa đạt'}</Text>
      </View>}
      {compact && previous && ghost && liveVisible && view.width>0 &&
        <ReferenceBand uri={previous} side={view.width} reference={reference} overlap={guidance.overlap}/>}
      {compact && liveVisible && ready && !holding && view.width>0 && guideIndex!==undefined &&
        <LiveGuide side={view.width} move={(!good || (manualAngle && (!auto || verifyAngle))) && prompt.showDirection ? guidance.move : null}
          progress={progress} stability={guidance.stability} preview={guidance.stamps.overlay}/>}
      {compact && liveVisible && !holding && <View pointerEvents="none" testID="tin-hieu-chup"
        style={{position:'absolute',inset:0,borderWidth:3,borderColor:signal,borderRadius:space.m}}>
      </View>}
    </View>
    {compact && liveVisible && onStage && <View style={{ gap: space.xs }}
      onLayout={({ nativeEvent }) => {
        if (allowed && !busy && !holding && (!tools || previous) && !auto) {
          const height = Math.ceil(nativeEvent.layout.height);
          setPanelHeight(old => Math.max(old, height));
        }
      }}>
      <View style={{flexDirection:'row',alignItems:'center',paddingHorizontal:space.xs}}>
        {!needTwo && !!guideIndex && !expert && !needsCorrection && (!auto || verifyAngle) && <AngleCue index={guideIndex}/>}
        <View style={{flex:1, gap:space.xxs, alignItems:'center'}}>
        {instructionText}
        {confirmNow && <Pressable testID="xac-nhan-goc" accessibilityRole="button"
          onPress={()=>confirmAngle(guideIndex)} style={[toolStyle,{backgroundColor:stage.accent,borderRadius:space.m,paddingHorizontal:space.l}]}>
          <Text style={[captureUI.label,{color:stage.bg}]}>Xác nhận góc chụp</Text>
        </Pressable>}
        {!confirmNow && !busy && (!tools || previous || needsCorrection) && <Text testID="tem-xem-truoc" style={{fontSize:T.small,color:prompt.tone === 'attention' ? signal : good && manualAngle ? stage.textSoft : stampColor,textAlign:'center'}}>
          {auto && !good && !waiting && !verifyAngle && needsCorrection ? 'Đang chờ · ' : ''}{detail}
        </Text>}
        {!busy && tools && !previous && !needsCorrection && <View accessibilityElementsHidden={holding} importantForAccessibility={holding ? 'no-hide-descendants' : 'auto'} style={{ opacity: holding ? 0 : 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center',
          alignItems: 'center', columnGap: space.s, rowGap: space.xxs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <Ionicons name={stampStatus === 'detected' ? 'checkmark-circle' : stampStatus === 'unknown' ? 'scan-outline' : 'alert-circle'}
              size={18} color={stampColor} />
            <Text testID="tem-xem-truoc" style={{ fontSize: T.small, color: stampColor }}>{stampText(stamps)}</Text>
          </View>
          {stability !== 'unknown' && stability !== 'paused' &&
            <Text testID="do-on-dinh" style={{ fontSize: T.small, color: steady ? stage.marker : stage.textSoft }}>
              {steady ? 'Ổn định' : 'Chưa ổn định'}
            </Text>}
          {(distance !== null || showComparison) &&
            <Text testID="khoang-cach-chup" style={{ fontSize: T.caption, color: farther ? stage.amber : stage.textSoft }}>
              {distance !== null ? `${Math.round(distance*1000)/10} cm` : `Gợi ý ${CAPTURE_DISTANCE}`}
            </Text>}
        </View>}
        </View>
      </View>
      {!(tools && previous) && <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-evenly',
        gap: space.xs, backgroundColor: previous ? stage.surface : undefined, borderRadius: space.m }}>
        {!auto && !tools && props.startSeries && autoAvailable && <Pressable accessibilityRole="button" accessibilityLabel="Tự chụp cả bộ"
          disabled={suspendAuto || busy} onPress={()=>{confirmAngle(undefined);props.startSeries?.();}}
          style={[toolStyle,{flexDirection:'row',gap:space.xs}]}>
          {winW/fontScale>=360 && <Ionicons name="albums-outline" size={18} color={stage.accent}/>}
          <Text style={captureUI.label}>Tự chụp cả bộ</Text>
        </Pressable>}
        {(!expert || tools || !!previous) && !auto && guideIndex !== undefined && <ShotGuide split={!!needTwo} current={guideIndex}/>}
        {!auto && <Pressable accessibilityRole="button" accessibilityLabel={toolsLabel} accessibilityState={{expanded:tools}}
          onPress={()=>setToolsFor(tools ? null : guideIndex ?? null)} style={{...toolStyle, flexDirection:'row', gap:space.xs}}>
          {winW/fontScale>=360 && <Ionicons name={tools?'chevron-up':'options-outline'} size={20} color={stage.accent}/>}
          <Text style={captureUI.label}>{toolsLabel}</Text>
        </Pressable>}
      </View>}
      {tools && previous && <View testID="cong-cu-doi-chieu" style={{flexDirection:'row',alignItems:'center',justifyContent:'space-evenly',backgroundColor:stage.surface,borderRadius:space.m}}>
          {ghost && <Pressable accessibilityRole="button" accessibilityLabel={'Đổi lớp ảnh trước, đang dùng '+layer}
            onPress={()=>dispatch('cycleLayer')} style={toolStyle}>
            <Ionicons name="layers-outline" size={20} color={stage.accent}/>
            <Text style={{color:stage.accent,fontSize:T.caption}}>{layer}</Text>
          </Pressable>}
          {ghost && <Pressable accessibilityRole="button" accessibilityLabel={'Đổi cạnh ảnh trước, đang ở cạnh '+edgeLabel}
            onPress={()=>dispatch('cycleEdge')} style={toolStyle}>
            <Ionicons name="repeat-outline" size={20} color={stage.accent}/>
            <Text style={{color:stage.accent,fontSize:T.caption}}>Đổi cạnh</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel={ghost?'Ẩn ảnh trước':'Hiện ảnh trước'}
            accessibilityHint="Nhấn giữ để xem toàn bộ ảnh trước" onLongPress={()=>dispatch('hold')}
            onPressOut={()=>dispatch('release')} onPress={()=>dispatch('toggle')} style={toolStyle}>
            <Ionicons name={ghost?'eye-off-outline':'eye-outline'} size={20} color={stage.accent}/>
            <Text style={{color:stage.accent,fontSize:T.caption}}>{ghost?'Ẩn ảnh':'Hiện ảnh'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Thu gọn" onPress={()=>setToolsFor(null)} style={toolStyle}>
            <Ionicons name="chevron-up" size={20} color={stage.accent}/>
            <Text style={captureUI.label}>Thu gọn</Text>
          </Pressable>
      </View>}
    </View>}
    {compact && liveVisible && onStage && showComparison && !busy && !holding && allowed && !guidance.correction && !guidance.warning && !stamps.missing &&
      <View style={{ minHeight: 60, justifyContent: 'center' }}>
        <FrameComparison guide={guidance} />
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
    {liveVisible && ready && (!compact || !gate.allowed) && <Card>
      <Disclosure title="Kiểm tra trước khi chụp" summary={gate.allowed ? 'Có thể chụp' : statusText} icon="checkmark-done-outline">
        <GateList checks={gate.checks} />
      </Disclosure>
    </Card>}
    {arAvailable && <Button label={useAr ? 'Dùng camera thường (không có AR)' : 'Dùng camera AR'} icon="swap-horizontal" variant="ghost" disabled={busy || auto} onPress={switchCamera} />}
  </View>;
}

export type SetControls = { needsPermission: boolean; busy: boolean; autoAvailable: boolean; shutter: ReactNode };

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
