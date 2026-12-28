import { useContext, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { FontScaleContext, Text } from '@/components/base/Text';
import { Button, Card, Header } from '@/components/base/ui';
import type { LiveTone } from '@/lib/plan/liveSessionView';
import { C, orb, T, space } from '@/theme';

/**
 * Các khối của màn "Đang điều trị" (bệnh nhân, theo ảnh mẫu Plasma Pro).
 * Chỉ trình bày: số liệu lấy từ bản tin máy và thông số đợt, không gửi lệnh nào. Nút Dừng gọi đúng hàm dừng của màn theo dõi.
 */

/** Đầu màn, cùng thanh tiêu đề với các màn khác: tên việc đang diễn ra và vết thương của phiên. */
export function LiveHeader({ woundText }: { woundText: string | null }) {
  return (
    <View testID="dau-man-phien">
      <Header back title="Đang điều trị" subtitle={woundText ?? undefined} />
    </View>
  );
}

/** Điểm trên đường tròn theo phần đã đi (0 ở đỉnh, theo chiều kim đồng hồ). */
function arcPath(c: number, r: number, p: number): string {
  const a = 2 * Math.PI * Math.min(p, 0.9999);
  const x = c + r * Math.sin(a);
  const y = c - r * Math.cos(a);
  return `M ${c} ${c - r} A ${r} ${r} 0 ${p > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
}

/**
 * Vòng tròn xanh dương có quầng sáng, chữ "Còn lại" và đồng hồ phút:giây. Cung trắng chạy theo phần thời gian đã trôi.
 * Chỉ hiển thị thông tin: không bấm được.
 */
export function SessionOrb({
  size,
  caption,
  clock,
  progress,
  label,
}: {
  size: number;
  caption: string;
  clock: string;
  progress: number | null;
  label: string;
}) {
  const k = useContext(FontScaleContext);
  const c = size / 2;
  // Lõi chiếm khoảng 70% khung (như ảnh mẫu), phần ngoài là quầng sáng mờ dần.
  const core = size * 0.35;
  const stroke = Math.max(6, Math.round(size * 0.03));
  const ring = core - stroke * 1.6;
  // Cỡ chữ theo cỡ vòng; chia hệ số chữ của vai trò để Text nhân lại đúng cỡ mong muốn.
  const clockPx = Math.round((core * 0.5) / k);
  const captionPx = Math.max(T.caption, Math.round((core * 0.14) / k));
  return (
    <View
      testID="vong-dem-nguoc"
      accessible
      accessibilityRole="timer"
      accessibilityLabel={label}
      style={{ width: size, height: size, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={size} height={size} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Defs>
          <RadialGradient id="orbGlow" cx="50%" cy="50%" r="50%">
            <Stop offset="0.6" stopColor={orb.glow} stopOpacity={0.55} />
            <Stop offset="0.78" stopColor={orb.glow} stopOpacity={0.22} />
            <Stop offset="1" stopColor={orb.glow} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="orbCore" cx="30%" cy="22%" r="85%">
            <Stop offset="0" stopColor={orb.highlight} />
            <Stop offset="0.3" stopColor={orb.light} />
            <Stop offset="0.6" stopColor={orb.mid} />
            <Stop offset="1" stopColor={orb.deep} />
          </RadialGradient>
        </Defs>
        <Circle cx={c} cy={c} r={c} fill="url(#orbGlow)" />
        <Circle
          cx={c}
          cy={c}
          r={core + (c - core) * 0.35}
          fill="none"
          stroke={orb.glow}
          strokeOpacity={0.14}
          strokeWidth={1}
        />
        <Circle
          cx={c}
          cy={c}
          r={core + (c - core) * 0.65}
          fill="none"
          stroke={orb.glow}
          strokeOpacity={0.08}
          strokeWidth={1}
        />
        <Circle cx={c} cy={c} r={core} fill="url(#orbCore)" />
        <Circle cx={c} cy={c} r={core - 1} fill="none" stroke={orb.rim} strokeOpacity={0.55} strokeWidth={1.5} />
        <Circle cx={c} cy={c} r={ring} fill="none" stroke={orb.track} strokeWidth={stroke} />
        {progress != null && progress > 0 ? (
          progress >= 0.9999 ? (
            <Circle cx={c} cy={c} r={ring} fill="none" stroke={orb.arc} strokeWidth={stroke} />
          ) : (
            <Path
              d={arcPath(c, ring, progress)}
              fill="none"
              stroke={orb.arc}
              strokeWidth={stroke}
              strokeLinecap="round"
            />
          )
        ) : null}
      </Svg>
      <View
        style={{ alignItems: 'center', maxWidth: ring * 1.6 }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Text
          style={{ color: C.onPrimary, fontSize: captionPx, fontWeight: '600', textAlign: 'center', opacity: 0.92 }}
          numberOfLines={2}
        >
          {caption}
        </Text>
        <Text
          testID="dong-ho-phien"
          style={{
            color: C.onPrimary,
            fontSize: clockPx,
            lineHeight: Math.round(clockPx * 1.18),
            fontWeight: '700',
            fontVariant: ['tabular-nums'],
          }}
        >
          {clock}
        </Text>
      </View>
    </View>
  );
}

const TONE_DOT: Record<LiveTone, string> = {
  running: C.primary,
  stopping: C.amber,
  stopWait: C.red,
  stale: C.amber,
  lost: C.red,
};

/** Trạng thái phiên ngay dưới vòng tròn, kèm một dòng hướng dẫn khi cần. */
export function LiveStatus({ tone, status, hint }: { tone: LiveTone; status: string; hint?: string | null }) {
  return (
    <View
      testID="trang-thai-phien"
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={hint ? `${status}. ${hint}` : status}
      style={{ alignItems: 'center', gap: space.xs }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: TONE_DOT[tone] }} />
        <Text style={{ fontSize: T.titleM, fontWeight: '700', color: C.text }}>{status}</Text>
      </View>
      {hint ? <Text style={{ fontSize: T.small, color: C.textSoft, textAlign: 'center' }}>{hint}</Text> : null}
    </View>
  );
}

/** Thẻ ba cột thông số của phiên, chỉ đọc. */
export function LiveParams({ items }: { items: { label: string; value: string }[] }) {
  const cols: ReactNode[] = [];
  items.forEach((it, i) => {
    if (i > 0)
      cols.push(<View key={`d${i}`} style={{ width: 1, alignSelf: 'stretch', backgroundColor: C.hairline }} />);
    cols.push(
      <View
        key={it.label}
        style={{ flex: 1, alignItems: 'center', gap: space.xxs }}
        accessible
        accessibilityLabel={`${it.label}: ${it.value}`}
      >
        <Text style={{ fontSize: T.caption, color: C.textSoft }} numberOfLines={1}>
          {it.label}
        </Text>
        <Text style={{ fontSize: T.titleM, fontWeight: '700', color: C.text }} numberOfLines={1}>
          {it.value}
        </Text>
      </View>,
    );
  });
  return (
    <Card
      testID="thong-so-phien"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: space.m,
        paddingHorizontal: space.s,
        gap: 0,
      }}
    >
      {cols}
    </Card>
  );
}

/** Nút "Dừng điều trị", nút chính của màn. Khi đã gửi yêu cầu, nút khóa và ghi "Đang yêu cầu dừng" cho tới khi máy trả lời. */
export function StopPill({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  return (
    <View testID="dung-phien">
      <Button
        label={busy ? 'Đang yêu cầu dừng' : 'Dừng điều trị'}
        icon="stop"
        loading={busy}
        disabled={busy}
        onPress={onPress}
      />
    </View>
  );
}
