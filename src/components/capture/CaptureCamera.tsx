import { holdsPrompt, PROMPT_MS, samePrompt, type ShownPrompt } from '@/lib/capture/promptHold';
import { angleText, cameraPrompt, overshot, CHECKING, SHOOTING, READING_ANGLE } from './cameraPrompt';
import { AimLayer, aimText } from './AimLayer';
import { AngleDial } from './AngleDial';
import { LiveGuide, ReferenceBand } from './LiveGuide';
import { aligned, autoStep } from '@/lib/capture/autoShot';
import { emptyHold, HOLD_MS } from '@/lib/capture/steady';
import { cameraGate } from '@/lib/capture/cameraGate';
import { useCaptureCamera } from '@/lib/capture/useCaptureCamera';
import type { CaptureOptions } from '@/lib/capture/useCaptureCamera';
import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { CameraView } from 'expo-camera';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Image } from 'expo-image';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Svg, { Circle } from 'react-native-svg';
import { ActivityIndicator, useWindowDimensions, View } from 'react-native';

import { IssueNotice } from '@/components/wound/RecordParts';
import { useInk, useSurface } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { ActionPressable, Button, Card, Disclosure, Muted } from '@/components/base/ui';
import { WoundOverlay } from '@/components/wound/WoundOverlay';
import { movement } from '@/lib/capture/liveGuidance';
import { pulseReady, pulseTaken } from '@/lib/capture/pulse';
import { capturePulse } from '@/lib/store';
import { TRACE, traceStamp } from '@/lib/capture/stampTrace';
import { arcSpot, overlaps, pointsBox } from '@/lib/capture/stageLayout';
import { CAPTURE_DISTANCE } from '@/lib/capture/readiness';
import { CAPTURE_PROFILE_LABEL, type GateCheck } from '@/lib/capture/gate';
import { C, captureUI, radius, space, stage, T, type Ink } from '@/theme';

export type { CapturedPhoto } from '@/lib/capture/useCaptureCamera';

const toneColor = (K: Ink) => ({
  green: K.green,
  amber: K.amber,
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

/** Bốn trạng thái của khung ngắm. Đỏ và cam vẫn chụp tay được, trừ khi camera báo lỗi. */
const SIGNAL = {
  stop: { color: stage.red, icon: 'close-circle', label: 'Đỏ. Chưa nên chụp' },
  adjust: { color: stage.amber, icon: 'alert-circle', label: 'Cam. Nên chỉnh thêm' },
  good: { color: stage.green, icon: 'checkmark-circle', label: 'Xanh. Sẵn sàng chụp' },
  wait: { color: stage.textSoft, icon: 'ellipsis-horizontal-circle', label: 'Xám. Đang chờ' },
} as const;
type Signal = keyof typeof SIGNAL;
const STOP_AFTER_MS = 500;
/** Mất xanh lâu hơn mức này rồi xanh lại thì báo rung lần nữa. Ngắn hơn là tay run, không báo. */
const REARM_MS = 2000;
const FLASH_MS = 140;
/** Đủ hai dòng chữ cỡ thường. */
const MESSAGE_MIN = 64;

/** true khi `on` đã giữ liên tục đủ `ms`. Tắt ngay khi `on` tắt. */
function useSustained(on: boolean, ms: number) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => setHeld(true), ms);
    return () => {
      clearTimeout(timer);
      setHeld(false);
    };
  }, [on, ms]);
  return on && held;
}

/** Lời nhắc đang hiện: giữ tối thiểu PROMPT_MS khi chỉ đổi từ việc chỉnh này sang việc chỉnh khác. */
function useHeldPrompt(next: ShownPrompt) {
  const [held, setHeld] = useState({ prompt: next, free: false });
  // Mất số liệu thoáng qua thì giữ câu cũ, chỉ báo khi kéo dài.
  const lost = useSustained(!!next.passing, PROMPT_MS);
  const free = next.passing ? lost : held.free;
  if (!samePrompt(held.prompt, next) && (free || !holdsPrompt(held.prompt, next)))
    setHeld({ prompt: next, free: false });
  useEffect(() => {
    if (held.free) return;
    const timer = setTimeout(() => setHeld((now) => (now === held ? { ...now, free: true } : now)), PROMPT_MS);
    return () => clearTimeout(timer);
  }, [held]);
  return held.prompt;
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
            <AppIcon
              name={c.ok === true ? 'checkmark-circle' : c.ok === false ? 'alert-circle' : 'ellipsis-horizontal-circle'}
              size={24}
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
 * Nút chụp bật khi camera sẵn sàng; hàm chụp kiểm lại ngay lúc bấm (guardedCapture). Độ sáng chỉ nhắc, không khóa nút.
 */
/**
 * FR9: prefer cho biết lần mở lại sau ảnh mờ. 'camera': mở camera ngay khi đã có quyền (chụp lại là thao tác chính).
 */
export type CaptureCameraProps = CaptureOptions & {
  auto?: boolean;
  setAuto?: (value: boolean) => void;
  suspendAuto?: boolean;
  onControls?: (controls: SetControls | null) => void;
  direction?: AppIconName;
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
  const controller = useCaptureCamera(props);
  const {
    live,
    liveVisible,
    cameraMounted,
    ready,
    busy,
    locked,
    allowed,
    canTake,
    opening,
    needsPermission,
    permission,
    lit,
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
  const { camera, onCameraReady, onCameraError, setView } = controller.bindings;
  const { start, take, aimAt } = controller.actions;
  const { uri: previous, visible: ghost, holding } = reference;
  const { tip, stability } = guidance;
  const { height: winH } = useWindowDimensions();
  const onStage = useSurface() === 'stage';
  const shutterDisabled = live ? !canTake : busy || opening;
  const [countdown, setCountdown] = useState(0);
  // Đèn sáng liên tục, không nháy theo lần chụp: khung xem lấy mẫu bằng ảnh nhỏ nên chế độ nháy sẽ chớp liên tục.
  const [torch, setTorch] = useState(false);
  const prompt = cameraPrompt(controller, torch);
  const seconds = Math.max(1, Math.ceil(((1 - countdown) * HOLD_MS) / 1000));
  const { auto, setAuto, suspendAuto } = props;
  const firedIndex = useRef<number | undefined>(undefined);
  const [confirmed, confirmAngle] = useState<number | undefined>(undefined);
  const manualAngle = !needTwo && !!guideIndex;
  const angleConfirmed = manualAngle && auto && confirmed === guideIndex;
  // Đo được góc từ tem thì theo số đo. Chưa đo được, hoặc không đưa máy tới góc đó được, thì bác sĩ tự xác nhận.
  const { angle } = controller;
  const angleReady = angleConfirmed || (angle ? angle.inside : !manualAngle);
  const verifyAngle = auto && !angleReady;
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
    (!guideIndex || !needTwo || ghost);
  // Xanh là chụp được ngay, không đòi giữ yên: lúc bấm máy tự chờ tay yên. Chỉ tự chụp mới cần yên từ trước (autoStep).
  const good = canTake && lit && aligned(guidance) && !holding && !error && !issueCode;
  const green = good && angleReady;
  // Chỉ trượt tem ở khung này, mọi thứ khác vẫn đúng: tự chụp chưa đếm lại ngay.
  const missed =
    !good &&
    angleReady &&
    canTake &&
    !holding &&
    !error &&
    !issueCode &&
    (guidance.stamps.status === 'missing' || guidance.stamps.status === 'unknown');
  // Chỉ báo đỏ khi tình trạng kéo dài, để khung không nhấp nháy theo từng khung xem.
  const stopping = useSustained(!!prompt.stop && canTake, STOP_AFTER_MS);
  // Lỗi cần xử lý là đỏ. Đang mở camera hoặc kiểm tra ảnh chỉ là chờ, dùng màu trung tính.
  const level: Signal =
    error || issueCode || (ready && !allowed)
      ? 'stop'
      : !canTake || !ready
        ? 'wait'
        : prompt.stop && stopping
          ? 'stop'
          : green
            ? 'good'
            : 'adjust';
  const signal = SIGNAL[level].color;
  // Bản gỡ lỗi: ghi mỗi lần điều kiện của viền xanh đổi, để biết điều kiện nào đang chặn.
  const why = TRACE
    ? JSON.stringify({
        level,
        auto: !!auto,
        suspendAuto: !!suspendAuto,
        step: guideIndex,
        canTake,
        lit,
        light: gate.checks.find((c) => c.key === 'light')?.issue ?? null,
        angleReady,
        stability,
        aligned: aligned(guidance),
        stamps: guidance.stamps.status,
        overlay: !!guidance.stamps.overlay,
        warning: guidance.warning,
        correction: guidance.correction,
        quality: guidance.quality?.code,
        prompt: prompt.action,
      })
    : '';
  useEffect(() => {
    if (why && liveVisible) traceStamp('gate', undefined, JSON.parse(why));
  }, [why, liveVisible]);
  const counting = green && auto && autoAvailable && !suspendAuto && !busy;
  const side = Math.max(280, Math.min(440, Math.round(winH * (onStage ? 0.42 : 0.5))));
  const frame = compact && props.frame ? props.frame : { width: side, height: side };
  const K = useInk();
  const TONE_COLOR = toneColor(K);
  const overlayColor = TONE_COLOR[gate.allowed ? 'green' : liveWound?.found ? 'amber' : 'gray'];
  // Chụp đủ 5 góc mất gần một phút mà không chạm màn hình, máy có thể tự tắt màn.
  useEffect(() => {
    if (!liveVisible) return;
    void activateKeepAwakeAsync('buong-chup').catch(() => undefined);
    return () => void deactivateKeepAwake('buong-chup').catch(() => undefined);
  }, [liveVisible]);
  const pulses = useRef(true);
  useEffect(() => void capturePulse.read().then((on) => (pulses.current = on)), []);
  // Bấm tay: rung một nhịp khi vừa đủ điều kiện. Tự chụp thì không, để không lay máy trong lúc đếm.
  const armed = useRef<{ slot?: number; lostAt: number | null }>({ lostAt: null });
  const inviting = green && !auto && compact && guideIndex !== undefined && !busy;
  useEffect(() => {
    const now = Date.now(),
      last = armed.current;
    if (!inviting) {
      last.lostAt ??= now;
      return;
    }
    const again = last.slot !== guideIndex || (last.lostAt !== null && now - last.lostAt >= REARM_MS);
    if (again && pulses.current) pulseReady();
    armed.current = { slot: guideIndex, lostAt: null };
  }, [inviting, guideIndex]);
  // Có ảnh: rung hai nhịp và chớp khung, để biết đã được đổi góc mà không phải đọc chữ.
  const [flashed, setFlashed] = useState(false);
  const wasShooting = useRef(false);
  const { shooting } = controller;
  useEffect(() => {
    const done = wasShooting.current && !shooting && !error;
    wasShooting.current = shooting;
    if (!done || !compact) return;
    if (pulses.current) pulseTaken();
    setFlashed(true);
  }, [shooting, error, compact]);
  useEffect(() => {
    if (!flashed) return;
    const timer = setTimeout(() => setFlashed(false), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flashed]);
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
    const next = autoStep(hold.current, guidance, good, Date.now(), missed);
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
    missed,
    setAuto,
    verifyAngle,
    guideIndex,
    error,
    issueCode,
    liveVisible,
  ]);
  // Chỗ chừa cho thông báo ở mép dưới: lấy lần cao nhất đã hiện, để mũi tên không xê dịch theo số dòng.
  const [messageRoom, setMessageRoom] = useState<number>(MESSAGE_MIN);
  const matched = needTwo && !!guideIndex && guidance.overlap?.status === 'matched';
  // Ảnh trước còn đang kiểm mà đã hướng dẫn góc kế thì không hiện câu chờ.
  const waiting = auto && (busy || (suspendAuto && !locked));
  const needsCorrection = prompt.tone === 'attention' || holding;
  const confirmNow = verifyAngle && manualAngle && !needsCorrection && autoAvailable && !waiting && allowed;
  const manualCheck = !angleReady && !needsCorrection;
  // Chưa có kết quả tem thì chưa có số đo góc: nói rõ đang đọc, không chỉ hướng như đã đo.
  // Ảnh trước còn đang kiểm thì nói luôn góc kế.
  const readingAngle = !locked && manualCheck && manualAngle && !angle && guidance.stamps.status === 'unknown';
  const liveText = !compact
    ? tip
    : waiting
      ? controller.shooting
        ? SHOOTING
        : CHECKING
      : !allowed
        ? statusText
        : level === 'stop' && prompt.stop
          ? prompt.action
          : // Bác sĩ vừa chạm vào vết thì trả lời thao tác đó trước, câu này tự tắt.
            aimText(controller.aim) && !counting
            ? aimText(controller.aim)
            : needsCorrection
              ? prompt.action
              : manualCheck
                ? angle?.toward
                  ? overshot(angle.toward, guideIndex ?? 0) + angleText(angle.toward, !guideIndex)
                  : readingAngle
                    ? READING_ANGLE
                    : tip
                : counting
                  ? 'Hãy giữ yên. Tự chụp sau ' + seconds + ' giây'
                  : green
                    ? 'Đã sẵn sàng. Bấm để chụp'
                    : matched
                      ? 'Giữ yên, kiểm tra vùng chung'
                      : manualAngle && angleReady
                        ? 'Đã đúng góc. Hãy giữ yên máy'
                        : aligned(guidance)
                          ? tip
                          : prompt.action;
  // Một hướng duy nhất cho câu nhắc, cung chỉ hướng và nhãn trợ năng.
  const liveMove =
    still || waiting || !allowed || readingAngle
      ? null
      : manualCheck
        ? (angle?.toward ?? guidance.move)
        : good || (manualAngle && angleReady)
          ? null
          : prompt.move;
  const shown = useHeldPrompt({
    text: liveText ?? '',
    move: liveMove,
    attention: prompt.tone === 'attention',
    steady: compact && level === 'adjust' && !still && !waiting && !aimText(controller.aim),
    passing: readingAngle || guidance.stamps.status === 'unknown',
    slot: guideIndex,
  });
  const instruction = shown.text;
  const move = shown.move as typeof liveMove;
  const angleDone =
    !still &&
    !readingAngle &&
    allowed &&
    !waiting &&
    !move &&
    level !== 'stop' &&
    ((manualAngle && angleReady) || matched);
  const target = move ?? (angleDone && !planes ? movement(needTwo, guideIndex ?? 0, reference.edge) : null);
  const stampBoxes = (guidance.stamps.overlay?.corners ?? []).map((q) =>
    pointsBox(q, view.width, view.height, space.s),
  );
  // Mỗi thứ một chỗ cố định, không né tem: né thì tem trôi tới đâu câu nhắc và đĩa góc nhảy theo tới đó.
  const messageZone = {
    x: 0,
    y: view.height - 2 * space.m - messageRoom,
    width: view.width,
    height: messageRoom + 2 * space.m,
  };
  const dialBox = { x: space.m, y: space.m, width: captureUI.dial, height: captureUI.dial };
  const torchBox = {
    x: view.width - space.m - captureUI.touch,
    y: space.m,
    width: captureUI.touch,
    height: captureUI.touch,
  };
  // Khung quá nhỏ thì bỏ đĩa, mũi tên và câu nhắc vẫn chỉ đủ hướng.
  const dial =
    controller.dial &&
    !still &&
    !holding &&
    guideIndex !== undefined &&
    view.width > 0 &&
    !overlaps(dialBox, messageZone) &&
    !overlaps(dialBox, torchBox)
      ? dialBox
      : null;
  const dialCovers = !!dial && stampBoxes.some((b) => overlaps(b, dial));
  const arc =
    target && view.width > 0
      ? {
          ...arcSpot(view.width, target === 'xuống' ? messageZone.y : view.height, target, [
            messageZone,
            torchBox,
            ...(dial ? [dial] : []),
          ]),
          side: target,
          done: !move,
        }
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
          icon: waiting ? SIGNAL.wait.icon : SIGNAL[level].icon,
        };
  // Nhãn đứng trên câu nhắc, để biết mức độ mà không cần nhớ nghĩa của màu.
  const verdict =
    message.testID === 'huong-dan-chup' && !failure && !waiting && shown.attention
      ? level === 'stop'
        ? 'Chưa nên chụp'
        : level === 'adjust'
          ? 'Nên chỉnh thêm'
          : null
      : null;
  useLayoutEffect(() => {
    if (!onControls) return;
    onControls({
      busy: locked,
      needsPermission,
      autoAvailable: autoAvailable || !!(auto && liveVisible && ready),
      confirmAngle: confirmNow ? () => confirmAngle(guideIndex) : undefined,
      shutter: (
        <ActionPressable
          testID="nut-chup-bo"
          accessibilityRole="button"
          accessibilityLabel={live ? (allowed ? (adding ? 'Chụp thêm' : 'Chụp ảnh') : 'Chờ camera') : 'Mở camera'}
          accessibilityState={{ disabled: shutterDisabled, busy: locked }}
          disabled={shutterDisabled}
          // Chụp tay một góc khó không tắt tự chụp của các góc sau.
          onPress={() => (live ? actions.current.take() : actions.current.start())}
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
            {locked || opening ? (
              <ActivityIndicator color={stage.bg} />
            ) : !live ? (
              <AppIcon name="camera" size={28} color={stage.bg} />
            ) : shutterDisabled ? (
              <AppIcon name="lock-closed" size={24} color={stage.bg} />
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
    locked,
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
    <CameraActions {...{ live, allowed, shutterDisabled, busy, adding, start, take }} />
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
        {direction && allowed && !guidance.correction && <AppIcon name={direction} size={24} color={K.text} />}
        <Text
          testID="huong-dan-chup"
          accessibilityLiveRegion="polite"
          style={{ flexShrink: 1, fontSize: T.body, fontWeight: '700', textAlign: 'center', color: K.text }}
        >
          {instruction}
        </Text>
      </View>
      <Text testID="khoang-cach-chup" style={{ fontSize: T.body, textAlign: 'center', color: K.text }}>
        {`Cách vết thương ${CAPTURE_DISTANCE.replace('–', '\u2060–\u2060')}.`}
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
        {cameraMounted ? (
          <CameraView
            ref={camera}
            style={{ flex: 1 }}
            facing="back"
            flash="off"
            enableTorch={torch && !still}
            animateShutter={false}
            onCameraReady={liveVisible ? onCameraReady : undefined}
            onMountError={onCameraError}
          />
        ) : compact ? null : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 35 }}>
            <AppIcon name="camera-outline" size={44} color={C.onDarkSoft} />
            <Text style={{ color: C.onDarkSoft, textAlign: 'center', marginTop: space.m, lineHeight: 22 }}>
              Ứng dụng kiểm tra độ sáng trước khi chụp. Giữ camera vuông góc với bề mặt vết thương.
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
        {dial && controller.dial && guideIndex !== undefined && (
          <AngleDial
            at={dial}
            angle={controller.dial}
            target={controller.aimView}
            index={guideIndex}
            done={angleReady && level !== 'stop'}
            paused={!controller.dialLive}
            faint={dialCovers}
          />
        )}
        {controller.canAim && !still && !holding && view.width > 0 && (
          <AimLayer width={view.width} height={view.height} aim={controller.aim} onAim={aimAt} />
        )}
        {liveVisible && ready && !still && !holding && (
          <ActionPressable
            testID="den-flash"
            accessibilityRole="switch"
            aria-checked={torch}
            accessibilityLabel="Đèn flash"
            accessibilityState={{ checked: torch, disabled: busy }}
            disabled={busy}
            onPress={() => setTorch((on) => !on)}
            style={({ pressed }) => ({
              position: 'absolute',
              top: space.m,
              right: space.m,
              width: captureUI.touch,
              height: captureUI.touch,
              borderRadius: captureUI.touch / 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: torch ? stage.accent : stage.messageBg,
              opacity: pressed ? 0.5 : 1,
            })}
          >
            <AppIcon
              name={torch ? 'flash' : 'flash-off-outline'}
              size={captureUI.icon}
              color={torch ? stage.bg : stage.text}
            />
          </ActionPressable>
        )}
        {compact && !still && liveVisible && !holding && (
          <View
            pointerEvents="none"
            testID="tin-hieu-chup"
            accessible
            accessibilityRole="image"
            accessibilityLabel={SIGNAL[level].label}
            style={{ position: 'absolute', inset: 0, borderWidth: 3, borderColor: signal, borderRadius: radius.m }}
          />
        )}
        {flashed && !still && (
          <View
            pointerEvents="none"
            testID="chop-da-chup"
            style={{ position: 'absolute', inset: 0, backgroundColor: stage.text, opacity: 0.45 }}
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
            style={{
              position: 'absolute',
              left: space.m,
              right: space.m,
              bottom: space.m,
              alignItems: 'center',
            }}
          >
            <View
              onLayout={({ nativeEvent: { layout } }) =>
                setMessageRoom((old) => Math.max(old, Math.ceil(layout.height)))
              }
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.s,
                // Bề rộng và chiều cao không đổi theo câu dài ngắn, để mắt luôn nhìn một chỗ.
                width: '100%',
                minHeight: MESSAGE_MIN,
                paddingHorizontal: space.m,
                paddingVertical: space.s,
                borderRadius: radius.m,
                backgroundColor: stage.messageBg,
              }}
            >
              <AppIcon name={message.icon} size={24} color={message.tint} />
              <View style={{ flexShrink: 1 }}>
                {verdict ? (
                  <Text testID="nhan-tin-hieu" style={{ color: signal, fontSize: T.min, fontWeight: '700' }}>
                    {verdict}
                  </Text>
                ) : null}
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
      {!compact && <Muted>{`Chế độ: ${CAPTURE_PROFILE_LABEL.standard_live}. Ứng dụng không đo khoảng cách.`}</Muted>}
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
      {issueCode === 'camera_silent' ? (
        <Text testID="thong-tin-camera" selectable style={{ color: K.textSoft, fontSize: T.small }}>
          {`Thông tin kiểm tra: ${cameraGate.report()}`}
        </Text>
      ) : null}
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
    </View>
  );
}

export type SetControls = {
  needsPermission: boolean;
  busy: boolean;
  autoAvailable: boolean;
  shutter: ReactNode;
  /** Có khi ảnh hiện tại đang chờ bác sĩ xác nhận đúng góc. Chỉ có hiệu lực cho một góc. */
  confirmAngle?: () => void;
};

function CameraActions({
  live,
  allowed,
  shutterDisabled,
  busy,
  adding,
  start,
  take,
}: {
  live: boolean;
  shutterDisabled: boolean;
  allowed: boolean;
  busy: boolean;
  prefer?: 'camera' | 'library';
  adding: boolean;
  start: () => void;
  take: () => void;
}) {
  return (
    <View testID="camera-actions" style={{ flexDirection: 'row', gap: space.s }}>
      {live ? (
        <Button
          label={allowed ? (adding ? 'Chụp thêm' : 'Chụp ảnh') : 'Chờ camera'}
          icon="camera"
          loading={busy}
          disabled={shutterDisabled}
          onPress={() => void take()}
          style={{ flex: 1 }}
        />
      ) : (
        <Button
          label="Mở camera"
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
