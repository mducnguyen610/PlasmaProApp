import { ShotGuide } from './ShotGuide';
import { LiveGuide, ReferenceBand } from './LiveGuide';
import { useCaptureCamera } from '@/lib/capture/useCaptureCamera';
import type { CaptureOptions } from '@/lib/capture/useCaptureCamera';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView } from 'expo-camera';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { IssueNotice } from '@/components/RecordParts';
import { ARCameraView, arViewInBuild } from '@/components/ARCameraView';
import { useInk, useSurface } from '@/components/surface';
import { Text } from '@/components/Text';
import { ActionPressable, Button, Card, Disclosure, Muted } from '@/components/ui';
import { WoundOverlay } from '@/components/WoundOverlay';
import { CAPTURE_DISTANCE, type ARTone } from '@/lib/capture/ar';
import { CAPTURE_PROFILE_LABEL, type GateCheck } from '@/lib/capture/gate';
import { C, space, stage, T, type Ink } from '@/theme';

export type { CapturedPhoto } from '@/lib/capture/useCaptureCamera';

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
export type CaptureCameraProps = Omit<CaptureOptions,'arViewInBuild'> & {
  feedback:boolean;
  onControls?:(controls:SetControls|null)=>void;
  direction?:keyof typeof Ionicons.glyphMap;
  adding?:boolean;
};

export function CaptureCamera(props: CaptureCameraProps) {
  const {feedback,prefer,previous,needTwo,guideIndex,direction,compact=false,adding=false,onControls}=props;
  const controller=useCaptureCamera({...props,arViewInBuild});
  const {live,liveVisible,ready,busy,allowed,opening,needsPermission,permission,arAvailable,useAr,view,
    liveWound,gate,statusText,firstBlock,error,issueCode,blocked,guidance,reference}=controller;
  const {camera,arCamera,focusPoint,onCameraReady,onCameraError,onTracking,onARError,setView}=controller.bindings;
  const {start,take,switchCamera,dispatch}=controller.actions;
  const {visible:ghost,edge:edgeIndex,holding,layerLabel:layer,edgeLabel}=reference;
  const {tip,warning,message,progress,ar:{distanceM:distance,farther},stamps:{label:stampHint,missing}}=guidance;
  const { height: winH, width: winW, fontScale } = useWindowDimensions();
  const onStage = useSurface() === 'stage';
  const insets = useSafeAreaInsets();
  const controlsHeight = previous ? 390 : 364;
  const cameraSide = compact && onStage
    ? Math.max(146, Math.min(winW - 8, winH - insets.top - insets.bottom - controlsHeight - Math.max(0, fontScale - 1) * 110 - (feedback ? 34 : 0)))
    : Math.max(280, Math.min(440, Math.round(winH * (onStage ? 0.42 : 0.5))));

  const K = useInk();
  const TONE_COLOR = toneColor(K);
  const overlayColor = TONE_COLOR[gate.allowed ? 'green' : liveWound?.found ? 'amber' : 'gray'];
  // Giữ các thao tác ở chân màn, không chuyển camera hoặc bộ kiểm tra chất lượng ra ngoài.
  const actions = useRef({ start, take });
  useLayoutEffect(() => { actions.current = { start, take }; });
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
  const instructionText = <View style={{ alignItems: 'center', gap: space.xxs }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
      {direction && allowed && !guidance.correction && <Ionicons name={direction} size={22} color={K.text} />}
      <Text testID="huong-dan-chup" style={{ flexShrink: 1, fontSize: T.body, fontWeight: '700', textAlign: 'center', color: K.text }}>{compact && !allowed ? statusText : tip}</Text>
      {compact && guideIndex !== undefined && <ShotGuide split={!!needTwo} current={guideIndex}/>}
    </View>
    {!compact && <Text testID="khoang-cach-chup" style={{ fontSize: T.body, textAlign: 'center', color: farther ? K.amber : K.text }}>{farther && distance!==null ? `${Math.round(distance * 1000) / 10} cm · Nên chụp ở ${CAPTURE_DISTANCE}` : `Cách vết thương ${CAPTURE_DISTANCE.replace('–', '\u2060–\u2060')}.`}</Text>}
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
        <ReferenceBand uri={previous} side={view.width} reference={reference}/>}
      {compact && liveVisible && ready && !holding && view.width>0 && guideIndex!==undefined &&
        <LiveGuide side={view.width} split={!!needTwo} move={guidance.move}
          edge={edgeIndex} progress={progress} preview={guidance.stamps.overlay}/>}
    </View>
    {compact && liveVisible && onStage && <>
      {instructionText}
      {allowed && guideIndex!==undefined &&
        <Text testID="goi-y-khung" style={{fontSize:T.small,textAlign:'center',color:warning || missing ? K.amber : K.textSoft}}>{message}</Text>}
      <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',paddingHorizontal:space.s,gap:space.xs}}>
        <View style={{flexGrow:1,flexBasis:previous?104:0,gap:space.xxs,flexDirection:previous?'column':'row',flexWrap:'wrap',justifyContent:'space-between'}}>
          <Text testID="tem-xem-truoc" style={{fontSize:T.small,color:missing?K.amber:K.textSoft}}>{stampHint}</Text>
          <Text testID="khoang-cach-chup" style={{fontSize:T.small,color:farther?K.amber:K.textSoft}}>
            {distance != null ? `${Math.round(distance*1000)/10} cm · Gợi ý ${CAPTURE_DISTANCE}` : `Gợi ý ${CAPTURE_DISTANCE}`}
          </Text>
        </View>
        {previous && <>
          {ghost && <Pressable accessibilityRole="button" accessibilityLabel={'Đổi lớp ảnh trước, đang dùng '+layer}
            onPress={()=>dispatch('cycleLayer')}
            style={{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'}}>
            <Ionicons name="layers-outline" size={22} color={K.primary}/>
            <Text style={{color:K.primary,fontSize:T.caption}}>{layer}</Text>
          </Pressable>}
          {ghost && <Pressable accessibilityRole="button" accessibilityLabel={'Đổi cạnh ảnh trước, đang ở cạnh '+edgeLabel}
            onPress={()=>dispatch('cycleEdge')} style={{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'}}>
            <Ionicons name="repeat-outline" size={22} color={K.primary}/>
            <Text style={{color:K.primary,fontSize:T.caption}}>Đổi cạnh</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel={ghost?'Ẩn ảnh trước':'Hiện ảnh trước'}
            accessibilityHint="Nhấn giữ để xem toàn bộ ảnh trước" onLongPress={()=>dispatch('hold')}
            onPressOut={()=>dispatch('release')} onPress={()=>dispatch('toggle')}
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
    {arAvailable && <Button label={useAr ? 'Dùng camera thường (không có AR)' : 'Dùng camera AR'} icon="swap-horizontal" variant="ghost" disabled={busy} onPress={switchCamera} />}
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
