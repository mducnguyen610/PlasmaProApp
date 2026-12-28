import { cameraPrompt } from './cameraPrompt';
import { AimLayer, aimText } from './AimLayer';
import { LiveGuide, ReferenceBand } from './LiveGuide';
import { aligned, autoStep } from '@/lib/capture/autoShot';
import { emptyHold, HOLD_MS } from '@/lib/capture/steady';
import { useCaptureCamera } from '@/lib/capture/useCaptureCamera';
import type { CaptureOptions } from '@/lib/capture/useCaptureCamera';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView } from 'expo-camera';
import { Image } from 'expo-image';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Svg, { Circle } from 'react-native-svg';
import { ActivityIndicator, useWindowDimensions, View } from 'react-native';

import { IssueNotice } from '@/components/wound/RecordParts';
import { ARCameraView, arViewInBuild } from '@/components/capture/ARCameraView';
import { useInk, useSurface } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { ActionPressable, Button, Card, Disclosure, Muted } from '@/components/base/ui';
import { WoundOverlay } from '@/components/wound/WoundOverlay';
import { movement } from '@/lib/capture/liveGuidance';
import { arcSpot, messagePlace, pointsBox, type Place } from '@/lib/capture/stageLayout';
import { coverMap } from '@/lib/capture/woundDetect';
import { CAPTURE_DISTANCE, type ARTone } from '@/lib/capture/ar';
import { CAPTURE_PROFILE_LABEL, type GateCheck } from '@/lib/capture/gate';
import { C, captureUI, radius, space, stage, T, type Ink } from '@/theme';

export type { CapturedPhoto } from '@/lib/capture/useCaptureCamera';

const toneColor = (K: Ink): Record<ARTone, string> => ({
  green: K.green,
  amber: K.amber,
  red: K.red,
  gray: K.textSoft,
});

/**
 * Khung ngắm kiểu Face ID trên màn camera của buồng chụp nền tối: bốn góc sáng nhẹ và làm tối phần ngoài khung.
 * Chỉ là lớp phủ hướng dẫn trên màn hình (pointerEvents none); ảnh chụp lấy từ camera nên không chứa lớp phủ này.
 */
function Viewfinder() {
  const inset = { x: '10%', y: '10%' } as const;
  const arm = 30,
    thick = 3;
  const corner = (pos: 'tl' | 'tr' | 'bl' | 'br') => {
    const top = pos[0] === 't',
      left = pos[1] === 'l';
    return (
      <View
        key={pos}
        style={{
          position: 'absolute',
          width: arm,
          height: arm,
          [top ? 'top' : 'bottom']: -thick,
          [left ? 'left' : 'right']: -thick,
          [top ? 'borderTopWidth' : 'borderBottomWidth']: thick,
          [left ? 'borderLeftWidth' : 'borderRightWidth']: thick,
          borderColor: stage.corner,
          [`border${top ? 'Top' : 'Bottom'}${left ? 'Left' : 'Right'}Radius`]: 10,
          opacity: 0.92,
        }}
      />
    );
  };
  return (
    <View
      pointerEvents="none"
      testID="khung-ngam"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
    >
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: inset.y, backgroundColor: stage.dim }} />
      <View
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: inset.y, backgroundColor: stage.dim }}
      />
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: inset.y,
          bottom: inset.y,
          width: inset.x,
          backgroundColor: stage.dim,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: 0,
          top: inset.y,
          bottom: inset.y,
          width: inset.x,
          backgroundColor: stage.dim,
        }}
      />
      <View style={{ position: 'absolute', left: inset.x, right: inset.x, top: inset.y, bottom: inset.y }}>
        {(['tl', 'tr', 'bl', 'br'] as const).map(corner)}
      </View>
    </View>
  );
}

function GateList({ checks }: { checks: GateCheck[] }) {
  const C = useInk();
  const TONE_COLOR = toneColor(C);
  return (
    <View style={{ gap: space.s }} testID="dieu-kien-chup">
      {checks.map((c) => {
        const color = c.ok === true ? TONE_COLOR.green : c.ok === false ? TONE_COLOR.amber : TONE_COLOR.gray;
        return (
          <View
            key={c.key}
            style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}
            accessibilityLabel={`${c.label}: ${c.ok === true ? 'đạt' : c.ok === false ? 'chưa đạt' : 'chưa xác định'}. ${c.detail}`}
          >
            <Ionicons
              name={c.ok === true ? 'checkmark-circle' : c.ok === false ? 'alert-circle' : 'ellipsis-horizontal-circle'}
              size={22}
              color={color}
            />
            <Text style={{ minWidth: 92, maxWidth: '40%', color: C.text, fontWeight: '700' }}>{c.label}</Text>
            <Text style={{ flex: 1, color }}>{c.detail}</Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Bước chụp dùng chung cho luồng A và luồng B. Tách từ guided-capture cũ; đã bỏ hẳn nút chụp không qua điều kiện của bản cũ.
 * Nút chụp chỉ bật khi cổng điều kiện của đúng chế độ đạt; hàm chụp kiểm lại cổng ngay lúc bấm (guardedCapture).
 */
/**
 * FR9: prefer cho biết lần mở lại sau ảnh mờ. 'camera': mở camera ngay khi đã có quyền (chụp lại là thao tác chính).
 */
export type CaptureCameraProps = Omit<CaptureOptions, 'arViewInBuild'> & {
  auto?: boolean;
  setAuto?: (value: boolean) => void;
  suspendAuto?: boolean;
  onControls?: (controls: SetControls | null) => void;
  direction?: keyof typeof Ionicons.glyphMap;
  adding?: boolean;
  /** Cỡ khung ngắm do màn chụp tính, xem stageLayout. */
  frame?: { width: number; height: number };
  /** Cảnh báo của ảnh vừa chụp hoặc tin ngắn của bộ ảnh. Hiện trong ảnh, thay cho câu hướng dẫn. */
  /** Ảnh vừa chụp cần bác sĩ quyết định. Che khung ngắm cho tới khi chọn chụp lại hoặc đi tiếp. */
  still?: string;
  notice?: {
    testID: string;
    text: string;
    warn: boolean;
    /** Giữ tự chụp chờ tới khi đọc xong. */ hold?: boolean;
  } | null;
};

export function CaptureCamera(props: CaptureCameraProps) {
  const {
    mode = 'standard',
    guideIndex,
    direction,
    compact = false,
    adding = false,
    onControls,
    notice,
    still,
  } = props;
  const needTwo = mode === 'sections',
    planes = mode === 'planes';
  const controller = useCaptureCamera({ ...props, arViewInBuild });
  const {
    live,
    liveVisible,
    ready,
    busy,
    allowed,
    canTake,
    opening,
    needsPermission,
    permission,
    arAvailable,
    useAr,
    hasPose,
    view,
    liveWound,
    gate,
    statusText,
    firstBlock,
    error,
    issueCode,
    blocked,
    guidance,
    reference,
  } = controller;
  const { camera, arCamera, focusPoint, onCameraReady, onCameraError, onTracking, onARError, setView } =
    controller.bindings;
  const { start, take, switchCamera, aimAt } = controller.actions;
  const { uri: previous, visible: ghost, holding } = reference;
  const {
    tip,
    ar: { distanceM: distance, farther },
    stability,
  } = guidance;
  const { height: winH } = useWindowDimensions();
  const onStage = useSurface() === 'stage';
  const shutterDisabled = live ? !canTake : busy || opening;
  const prompt = cameraPrompt(controller);
  const steady = stability === 'steady';
  const [countdown, setCountdown] = useState(0);
  const seconds = Math.max(1, Math.ceil(((1 - countdown) * HOLD_MS) / 1000));
  const { auto, setAuto, suspendAuto } = props;
  const firedIndex = useRef<number | undefined>(undefined);
  const [confirmed, confirmAngle] = useState<number | undefined>(undefined);
  const manualAngle = !needTwo && !!guideIndex && (!hasPose || planes);
  const angleConfirmed = manualAngle && auto && confirmed === guideIndex;
  const verifyAngle = auto && manualAngle && !angleConfirmed;
  // A pause or a different slot invalidates the prior operator confirmation.
  if (confirmed !== undefined && !angleConfirmed) confirmAngle(undefined);
  const hold = useRef(emptyHold());
  const autoAvailable =
    compact &&
    guideIndex !== undefined &&
    liveVisible &&
    ready &&
    !error &&
    !issueCode &&
    (!guideIndex ||
      (needTwo ? ghost : !hasPose || planes || (guidance.pose?.status === 'tracked' && guidance.pose.source === 'ar')));
  const good = canTake && steady && aligned(guidance, hasPose) && !holding && !error && !issueCode;
  const green = good && (!manualAngle || angleConfirmed);
  const signal = !canTake ? stage.red : green ? stage.green : stage.amber;
  const counting = green && auto && autoAvailable && !suspendAuto && !busy;
  const side = Math.max(280, Math.min(440, Math.round(winH * (onStage ? 0.42 : 0.5))));
  const frame = compact && props.frame ? props.frame : { width: side, height: side };
  const K = useInk();
  const TONE_COLOR = toneColor(K);
  const overlayColor = TONE_COLOR[gate.allowed ? 'green' : liveWound?.found ? 'amber' : 'gray'];
  // Giữ các thao tác ở chân màn, không chuyển camera hoặc bộ kiểm tra chất lượng ra ngoài.
  const actions = useRef({ start, take });
  useLayoutEffect(() => {
    actions.current = { start, take };
  });
  useLayoutEffect(() => {
    if (!auto) {
      firedIndex.current = undefined;
    }
    // A series can advance only after the parent accepts a different slot.
    if (
      !auto ||
      !autoAvailable ||
      suspendAuto ||
      busy ||
      verifyAngle ||
      guidance.index !== guideIndex ||
      firedIndex.current === guideIndex
    ) {
      hold.current = emptyHold();
      setCountdown(0);
      if (auto && (error || issueCode)) setAuto?.(false);
      return;
    }
    const next = autoStep(hold.current, guidance, good, Date.now(), hasPose);
    hold.current = next.state;
    setCountdown(Math.floor(next.progress * 30) / 30);
    if (next.fire) {
      firedIndex.current = guideIndex;
      void actions.current.take(HOLD_MS);
    }
  }, [
    auto,
    autoAvailable,
    suspendAuto,
    busy,
    guidance,
    good,
    hasPose,
    setAuto,
    verifyAngle,
    guideIndex,
    error,
    issueCode,
    liveVisible,
  ]);
  const [place, setPlace] = useState<Place>('bottom');
  const [messageSize, setMessageSize] = useState({ width: 220, height: 40 });
  const matched = needTwo && !!guideIndex && guidance.overlap?.status === 'matched';
  const waiting = auto && (suspendAuto || busy);
  const needsCorrection = prompt.tone === 'attention' || holding;
  const confirmNow = verifyAngle && !needsCorrection && autoAvailable && !waiting && allowed;
  const manualCheck = manualAngle && !angleConfirmed && !needsCorrection;
  const instruction = !compact
    ? tip
    : waiting
      ? 'Đang xử lý ảnh…'
      : !allowed
        ? statusText
        : // Bác sĩ vừa chạm vào vết thì trả lời thao tác đó trước, câu này tự tắt.
          aimText(controller.aim) && !counting
          ? aimText(controller.aim)
          : needsCorrection
            ? prompt.action
            : manualCheck
              ? tip
              : counting
                ? 'Giữ yên · Tự chụp sau ' + seconds + ' giây'
                : green
                  ? 'Sẵn sàng. Bấm chụp'
                  : matched
                    ? 'Giữ yên, kiểm tra vùng chung'
                    : angleConfirmed
                      ? 'Giữ yên'
                      : aligned(guidance, hasPose)
                        ? tip
                        : prompt.action;
  // Một hướng duy nhất cho câu nhắc, cung chỉ hướng và nhãn trợ năng.
  const move =
    still || waiting || !allowed ? null : manualCheck ? guidance.move : good || angleConfirmed ? null : prompt.move;
  const angleDone =
    !still &&
    allowed &&
    !waiting &&
    !move &&
    (angleConfirmed ||
      matched ||
      (useAr &&
        guidance.pose?.status === 'tracked' &&
        guidance.pose.source === 'ar' &&
        guidance.pose.direction === 'expected'));
  const target = move ?? (angleDone && !planes ? movement(needTwo, guideIndex ?? 0, reference.edge) : null);
  const stampBoxes = (guidance.stamps.overlay?.corners ?? []).map((q) =>
    pointsBox(q, view.width, view.height, space.s),
  );
  const arc =
    target && view.width > 0
      ? { ...arcSpot(view.width, view.height, target, stampBoxes), side: target, done: !move }
      : null;
  // Chỉ một thông báo mỗi lúc: lỗi khóa chụp, rồi cảnh báo của ảnh vừa chụp, rồi hướng dẫn cho ảnh sắp chụp.
  const failure = still ? '' : error || (!allowed && ready ? (blocked[0] ?? statusText) : '');
  const message = failure
    ? { testID: 'huong-dan-chup', text: failure, tint: stage.red, icon: 'close-circle' as const }
    : notice && (!waiting || (notice.hold && !busy))
      ? {
          testID: notice.testID,
          text: notice.text,
          tint: notice.warn ? stage.amber : stage.accent,
          icon: notice.warn ? ('alert-circle' as const) : ('information-circle' as const),
        }
      : {
          testID: 'huong-dan-chup',
          text: instruction ?? '',
          tint: signal,
          icon:
            waiting || !ready
              ? ('ellipsis-horizontal-circle' as const)
              : !canTake
                ? ('close-circle' as const)
                : green
                  ? ('checkmark-circle' as const)
                  : ('alert-circle' as const),
        };
  const woundBox =
    liveWound?.found && liveWound.box && view.width > 0
      ? (() => {
          const map = coverMap(liveWound.width, liveWound.height, view.width, view.height),
            { x, y, width, height } = liveWound.box;
          const a = map.toView(x, y),
            b = map.toView(x + width, y + height);
          return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y };
        })()
      : null;
  // Thông báo ở mép dưới, chuyển lên mép trên khi che tem, cung chỉ hướng hoặc vết.
  const wanted =
    view.width > 0
      ? messagePlace(
          place,
          view,
          messageSize,
          space.m,
          arc ? [...stampBoxes, arc.box] : stampBoxes,
          woundBox ? [woundBox] : [],
        )
      : place;
  if (wanted !== place) setPlace(wanted);
  useLayoutEffect(() => {
    if (!onControls) return;
    onControls({
      busy,
      needsPermission,
      autoAvailable: autoAvailable || !!(auto && liveVisible && ready),
      confirmAngle: confirmNow ? () => confirmAngle(guideIndex) : undefined,
      shutter: (
        <ActionPressable
          testID="nut-chup-bo"
          accessibilityRole="button"
          accessibilityLabel={
            live
              ? allowed
                ? adding
                  ? 'Chụp thêm'
                  : 'Chụp ảnh'
                : 'Chờ đạt điều kiện'
              : useAr
                ? 'Mở camera AR'
                : 'Mở camera'
          }
          accessibilityState={{ disabled: shutterDisabled, busy }}
          disabled={shutterDisabled}
          onPress={() => {
            setAuto?.(false);
            return live ? actions.current.take() : actions.current.start();
          }}
          style={({ pressed }) => ({
            width: captureUI.shutter,
            height: captureUI.shutter,
            borderRadius: captureUI.shutter / 2,
            borderWidth: 3,
            borderColor: live ? signal : stage.text,
            opacity: pressed ? 0.5 : 1,
            alignItems: 'center',
            justifyContent: 'center',
          })}
        >
          {counting && (
            <Svg
              testID="vong-tu-chup"
              pointerEvents="none"
              width={captureUI.shutter}
              height={captureUI.shutter}
              style={{ position: 'absolute' }}
              viewBox="0 0 70 70"
            >
              <Circle
                cx={35}
                cy={35}
                r={30}
                stroke={stage.green}
                strokeWidth={3}
                fill="none"
                strokeDasharray={[60 * Math.PI * countdown, 60 * Math.PI]}
                transform="rotate(-90 35 35)"
              />
            </Svg>
          )}
          <View
            style={{
              width: captureUI.disc,
              height: captureUI.disc,
              borderRadius: captureUI.disc / 2,
              backgroundColor: stage.text,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {busy || opening ? (
              <ActivityIndicator color={stage.bg} />
            ) : !live ? (
              <Ionicons name="camera" size={28} color={stage.bg} />
            ) : shutterDisabled ? (
              <Ionicons name="lock-closed" size={22} color={stage.bg} />
            ) : null}
          </View>
        </ActionPressable>
      ),
    });
    return () => onControls(null);
  }, [
    onControls,
    needsPermission,
    opening,
    live,
    allowed,
    busy,
    useAr,
    shutterDisabled,
    adding,
    autoAvailable,
    signal,
    setAuto,
    auto,
    liveVisible,
    ready,
    counting,
    countdown,
    confirmNow,
    guideIndex,
  ]);
  const shootRow = onControls ? null : (
    <CameraActions {...{ live, allowed, shutterDisabled, busy, useAr, adding, start, take }} />
  );
  if (needsPermission && !permission) return <View />;
  if (needsPermission)
    return (
      <View
        testID="cap-quyen-camera"
        style={{ minHeight: winH * 0.44, gap: space.l, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ color: K.text, fontWeight: '700', textAlign: 'center', fontSize: T.titleM }}>
          Cho phép sử dụng camera
        </Text>
        <Text style={{ color: K.textSoft, textAlign: 'center', fontSize: T.small }}>
          Tránh chụp khuôn mặt và thông tin cá nhân.
        </Text>
        <Button label="Cấp quyền" onPress={() => void start()} />
      </View>
    );
  const instructionText = compact ? null : (
    <View style={{ alignItems: 'center', gap: space.xxs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        {direction && allowed && !guidance.correction && <Ionicons name={direction} size={22} color={K.text} />}
        <Text
          testID="huong-dan-chup"
          accessibilityLiveRegion="polite"
          style={{ flexShrink: 1, fontSize: T.body, fontWeight: '700', textAlign: 'center', color: K.text }}
        >
          {instruction}
        </Text>
      </View>
      <Text
        testID="khoang-cach-chup"
        style={{ fontSize: T.body, textAlign: 'center', color: farther ? K.amber : K.text }}
      >
        {farther && distance !== null
          ? `${Math.round(distance * 1000) / 10} cm · Nên chụp ở ${CAPTURE_DISTANCE}`
          : `Cách vết thương ${CAPTURE_DISTANCE.replace('–', '\u2060–\u2060')}.`}
      </Text>
    </View>
  );
  return (
    <View style={{ gap: compact ? space.xs : space.m }}>
      {onStage ? null : instructionText}
      <View
        testID="khung-camera"
        onLayout={(e) => setView({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
        style={{
          width: compact && issueCode ? 0 : frame.width,
          maxWidth: '100%',
          aspectRatio: frame.width / frame.height,
          alignSelf: 'center',
          backgroundColor: onStage ? '#000000' : C.text,
          borderRadius: onStage ? radius.m : 24,
          overflow: 'hidden',
        }}
      >
        {liveVisible ? (
          useAr ? (
            <ARCameraView
              ref={arCamera}
              style={{ flex: 1 }}
              focusPoint={focusPoint}
              onTracking={onTracking}
              onError={onARError}
            />
          ) : (
            <CameraView
              ref={camera}
              style={{ flex: 1 }}
              facing="back"
              flash="off"
              enableTorch={false}
              animateShutter={false}
              onCameraReady={onCameraReady}
              onMountError={onCameraError}
            />
          )
        ) : compact ? null : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 35 }}>
            <Ionicons name="camera-outline" size={44} color={C.onDarkSoft} />
            <Text style={{ color: C.onDarkSoft, textAlign: 'center', marginTop: space.m, lineHeight: 22 }}>
              {
                <>
                  Ứng dụng kiểm tra độ sáng{useAr ? ', theo dõi AR và khoảng cách' : ''} trước khi chụp. Giữ camera
                  vuông góc với bề mặt vết thương.
                </>
              }
            </Text>
          </View>
        )}
        {liveVisible && onStage && !compact ? <Viewfinder /> : null}
        {liveVisible && !compact && (
          <WoundOverlay
            detection={liveWound}
            viewWidth={view.width}
            viewHeight={view.height}
            color={overlayColor}
            label={gate.allowed ? 'Vết thương · đạt' : 'Vết thương'}
          />
        )}
        {!compact && liveVisible && (
          <View
            accessibilityLiveRegion="polite"
            style={{
              position: 'absolute',
              left: 14,
              top: 14,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.s,
              paddingHorizontal: space.m,
              paddingVertical: space.s,
              borderRadius: radius.card,
              backgroundColor: C.scrim,
            }}
          >
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: overlayColor }} />
            <Text testID="trang-thai-chup" style={{ color: C.onPrimary, fontWeight: '700' }}>
              {gate.allowed ? 'Sẵn sàng chụp' : 'Chưa đạt'}
            </Text>
          </View>
        )}
        {compact && previous && ghost && liveVisible && view.width > 0 && (
          <ReferenceBand uri={previous} side={view.width} reference={reference} overlap={guidance.overlap} />
        )}
        {compact && !still && liveVisible && ready && !holding && view.width > 0 && guideIndex !== undefined && (
          <LiveGuide
            width={view.width}
            height={view.height}
            arc={arc}
            stability={guidance.stability}
            preview={guidance.stamps.overlay}
          />
        )}
        {controller.canAim && !still && !holding && view.width > 0 && (
          <AimLayer width={view.width} height={view.height} aim={controller.aim} onAim={aimAt} />
        )}
        {compact && !still && liveVisible && !holding && (
          <View
            pointerEvents="none"
            testID="tin-hieu-chup"
            accessible
            accessibilityRole="image"
            accessibilityLabel={
              !canTake ? 'Đỏ. Chưa thể chụp' : green ? 'Xanh. Sẵn sàng chụp' : 'Cam. Kiểm tra trước khi chụp tay'
            }
            style={{ position: 'absolute', inset: 0, borderWidth: 3, borderColor: signal, borderRadius: radius.m }}
          />
        )}
        {still && (
          <Image
            testID="anh-can-quyet-dinh"
            source={{ uri: still }}
            contentFit="contain"
            accessibilityLabel="Ảnh vừa chụp"
            style={{ position: 'absolute', inset: 0, backgroundColor: stage.bg }}
          />
        )}
        {compact && (liveVisible || still) && !!message.text && (
          <View
            pointerEvents="none"
            testID="thong-bao-anh"
            style={{ position: 'absolute', left: space.m, right: space.m, [place]: space.m, alignItems: 'center' }}
          >
            <View
              onLayout={({ nativeEvent: { layout } }) =>
                setMessageSize((old) =>
                  old.width === layout.width && old.height === layout.height
                    ? old
                    : { width: layout.width, height: layout.height },
                )
              }
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.s,
                maxWidth: '100%',
                paddingHorizontal: space.m,
                paddingVertical: space.s,
                borderRadius: radius.m,
                backgroundColor: stage.messageBg,
              }}
            >
              <Ionicons name={message.icon} size={22} color={message.tint} />
              <Text
                testID={message.testID}
                accessibilityLiveRegion="polite"
                accessibilityRole={failure || notice?.warn ? 'alert' : undefined}
                style={{
                  flexShrink: 1,
                  color: stage.text,
                  fontSize: frame.width < 260 ? T.min : T.body,
                  fontWeight: '700',
                }}
              >
                {message.text}
              </Text>
            </View>
          </View>
        )}
      </View>
      {onStage && !compact ? instructionText : null}
      {liveVisible && !compact ? (
        <Text
          testID="trang-thai-dieu-kien"
          accessibilityLiveRegion="polite"
          style={{ textAlign: 'center', fontWeight: '600', color: gate.allowed ? K.green : K.amber }}
        >
          {gate.allowed || !ready ? statusText : `Cần sửa: ${statusText}`}
        </Text>
      ) : null}
      {onStage ? shootRow : null}
      {!compact && (
        <Muted>{`Chế độ: ${CAPTURE_PROFILE_LABEL[useAr ? 'ar_live' : 'standard_live']}${useAr ? '' : '. Camera thường không đo khoảng cách.'}`}</Muted>
      )}
      {!compact && live && ready && !gate.allowed && firstBlock ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: firstBlock.ok === false ? K.amber : K.textSoft, fontWeight: '700' }}
        >{`${firstBlock.ok === false ? 'Chưa đạt' : 'Đang kiểm tra'}: ${firstBlock.label}`}</Text>
      ) : null}
      {error && (!compact || !liveVisible) ? (
        <Text accessibilityRole="alert" style={{ color: K.red, fontWeight: '600' }}>
          {error}
        </Text>
      ) : null}
      {issueCode ? <IssueNotice code={issueCode} tone="red" onAction={{ retry_camera: () => void start() }} /> : null}
      {blocked.length && !compact ? (
        <View accessibilityRole="alert" style={{ gap: space.xs }} testID="ly-do-chan">
          {blocked.map((r) => (
            <Text key={r} style={{ color: K.amber, fontWeight: '600' }}>{`• ${r}`}</Text>
          ))}
        </View>
      ) : null}
      {onStage ? null : shootRow}
      {liveVisible && ready && !compact && (
        <Card>
          <Disclosure
            title="Kiểm tra trước khi chụp"
            summary={gate.allowed ? 'Có thể chụp' : statusText}
            icon="checkmark-done-outline"
          >
            <GateList checks={gate.checks} />
          </Disclosure>
        </Card>
      )}
      {arAvailable && (!compact || (useAr && (!!issueCode || !!error || !allowed))) && (
        <Button
          label={useAr ? 'Dùng camera thường (không có AR)' : 'Dùng camera AR'}
          icon="swap-horizontal"
          variant="ghost"
          disabled={busy}
          onPress={() => {
            setAuto?.(false);
            switchCamera();
          }}
        />
      )}
    </View>
  );
}

export type SetControls = {
  needsPermission: boolean;
  busy: boolean;
  autoAvailable: boolean;
  shutter: ReactNode;
  /** Có khi không dùng AR và ảnh hiện tại đang chờ bác sĩ xác nhận đúng góc. Chỉ có hiệu lực cho một góc. */
  confirmAngle?: () => void;
};

function CameraActions({
  live,
  allowed,
  shutterDisabled,
  busy,
  useAr,
  adding,
  start,
  take,
}: {
  live: boolean;
  shutterDisabled: boolean;
  allowed: boolean;
  busy: boolean;
  useAr: boolean;
  prefer?: 'camera' | 'library';
  adding: boolean;
  start: () => void;
  take: () => void;
}) {
  return (
    <View testID="camera-actions" style={{ flexDirection: 'row', gap: space.s }}>
      {live ? (
        <Button
          label={allowed ? (adding ? 'Chụp thêm' : 'Chụp ảnh') : 'Chờ đạt điều kiện'}
          icon="camera"
          loading={busy}
          disabled={shutterDisabled}
          onPress={() => void take()}
          style={{ flex: 1 }}
        />
      ) : (
        <Button
          label={useAr ? 'Mở camera AR' : 'Mở camera'}
          icon="camera"
          variant="primary"
          loading={busy}
          disabled={shutterDisabled}
          onPress={start}
          style={{ flex: 1 }}
        />
      )}
    </View>
  );
}
