/**
 * 09/12/2026 (chọn vị trí thống nhất): sơ đồ cơ thể (mặt trước, mặt sau) và danh sách theo danh mục giải phẫu, dùng chung cho
 * tạo vết, sửa vị trí và luồng chụp vết mới. Chạm một vùng trên sơ đồ điền vùng, vị trí và bên; danh sách bên dưới chỉnh tiếp được.
 * Trái, phải theo người bệnh: ở mặt trước, bên phải người bệnh nằm bên trái màn hình.
 * Trùng vị trí với vết có sẵn: hiện vết trùng để mở vết cũ, hoặc nhập mô tả phân biệt để tạo mã vết mới.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Ellipse, Rect, Text as SvgText } from 'react-native-svg';

import { LocationPicker } from '@/components/assessment/AssessmentForm';
import { Text } from '@/components/Text';
import { Field, Muted, Notice, Segmented, TextLink } from '@/components/ui';
import { locationProblem, locationText, type LocationCode, type RegionCode, type SideCode, type SiteCode } from '@/lib/clinicalCatalog';
import type { Wound } from '@/lib/types';
import { DETAIL_MAX } from '@/lib/woundLocation';
import { C, F } from '@/theme';

type Zone = { key: string; region: RegionCode; site: SiteCode; side: SideCode; shape: 'r' | 'e'; x: number; y: number; w: number; h: number };
const z = (key: string, region: RegionCode, site: SiteCode, side: SideCode, shape: 'r' | 'e', x: number, y: number, w: number, h: number): Zone => ({ key, region, site, side, shape, x, y, w, h });

/** Chi hai bên. flip: mặt sau (bên trái người bệnh nằm bên trái màn hình). */
function limbs(flip: boolean): Zone[] {
  const L = (s: 'v' | 'p') => (flip ? (s === 'v' ? 'left' : 'right') : (s === 'v' ? 'right' : 'left')) as SideCode;
  const both = (key: string, region: RegionCode, site: SiteCode, shape: 'r' | 'e', x: number, y: number, w: number, h: number) =>
    [z(`${key}-a`, region, site, L('v'), shape, x, y, w, h), z(`${key}-b`, region, site, L('p'), shape, 160 - x - w, y, w, h)];
  return [
    ...both('vai', 'upper_limb', 'shoulder', 'e', 34, 64, 20, 18),
    ...both('canh-tay', 'upper_limb', 'upper_arm', 'r', 30, 84, 16, 40),
    ...both('khuyu', 'upper_limb', 'elbow', 'e', 28, 124, 18, 12),
    ...both('cang-tay', 'upper_limb', 'forearm', 'r', 26, 136, 16, 38),
    ...both('co-tay', 'upper_limb', 'wrist', 'r', 25, 174, 16, 8),
    ...both('ban-tay', 'upper_limb', 'hand', 'r', 21, 182, 22, 22),
    ...both('ngon-tay', 'upper_limb', 'finger', 'r', 21, 204, 22, 10),
    ...both('dui', 'lower_limb', 'thigh', 'r', 57, 168, 22, 60),
    ...both('goi', 'lower_limb', 'knee', 'e', 58, 228, 20, 16),
    ...both('cang-chan', 'lower_limb', 'lower_leg', 'r', 59, 244, 18, 56),
    ...both('mat-ca', 'lower_limb', 'ankle', 'r', 59, 300, 18, 8),
    ...(flip ? both('got', 'lower_limb', 'heel', 'r', 59, 308, 18, 12) : both('ban-chan', 'lower_limb', 'foot', 'r', 53, 308, 24, 12)),
    ...(flip ? [] : both('ngon-chan', 'lower_limb', 'toe', 'r', 53, 320, 24, 8)),
  ];
}
const FRONT: Zone[] = [
  z('dau', 'head_neck', 'head', 'midline', 'e', 62, 4, 36, 44),
  z('co', 'head_neck', 'neck', 'midline', 'r', 72, 48, 16, 12),
  z('nguc-a', 'trunk', 'chest', 'right', 'r', 56, 62, 24, 46), z('nguc-b', 'trunk', 'chest', 'left', 'r', 80, 62, 24, 46),
  z('bung-a', 'trunk', 'abdomen', 'right', 'r', 56, 108, 24, 58), z('bung-b', 'trunk', 'abdomen', 'left', 'r', 80, 108, 24, 58),
  ...limbs(false),
];
const BACK: Zone[] = [
  z('dau-sau', 'head_neck', 'head', 'midline', 'e', 62, 4, 36, 44),
  z('co-sau', 'head_neck', 'neck', 'midline', 'r', 72, 48, 16, 12),
  z('lung-a', 'trunk', 'back', 'left', 'r', 56, 62, 24, 76), z('lung-b', 'trunk', 'back', 'right', 'r', 80, 62, 24, 76),
  z('cung-cut', 'trunk', 'sacrococcygeal', 'midline', 'r', 72, 138, 16, 12),
  z('mong-a', 'trunk', 'buttock', 'left', 'r', 56, 150, 24, 18), z('mong-b', 'trunk', 'buttock', 'right', 'r', 80, 150, 24, 18),
  ...limbs(true),
];

function BodyMap({ zones, value, onPick, back }: { zones: Zone[]; value: Partial<LocationCode>; onPick: (zn: Zone) => void; back: boolean }) {
  const on = (zn: Zone) => zn.region === value.region && zn.site === value.site && zn.side === value.side;
  return (
    <View style={{ alignItems: 'center' }} accessibilityLabel={`Sơ đồ cơ thể ${back ? 'mặt sau' : 'mặt trước'}. Chọn bằng danh sách bên dưới nếu khó chạm.`}>
      <Svg width={220} height={330 * 220 / 160} viewBox="0 0 160 330">
        <SvgText x={4} y={14} fontSize={11} fill={C.textSoft} fontFamily={F.bold}>{back ? 'T' : 'P'}</SvgText>
        <SvgText x={150} y={14} fontSize={11} fill={C.textSoft} fontFamily={F.bold}>{back ? 'P' : 'T'}</SvgText>
        {zones.map((zn) => {
          const sel = on(zn);
          const common = { fill: sel ? C.primary : C.primarySoft, stroke: sel ? C.navy : C.cardBorder, strokeWidth: 1, onPress: () => onPick(zn) };
          return zn.shape === 'e'
            ? <Ellipse key={zn.key} cx={zn.x + zn.w / 2} cy={zn.y + zn.h / 2} rx={zn.w / 2} ry={zn.h / 2} {...common} />
            : <Rect key={zn.key} x={zn.x} y={zn.y} width={zn.w} height={zn.h} rx={4} {...common} />;
        })}
      </Svg>
    </View>
  );
}

export function BodyLocationPicker({ value, onChange, detail, onDetail, error, duplicates = [], showDetail = true }: {
  value: Partial<LocationCode>; onChange: (v: Partial<LocationCode>) => void;
  detail?: string; onDetail?: (v: string) => void; error?: string;
  /** Vết của cùng hồ sơ trùng vị trí (woundLocation.sameLocationWounds). */
  duplicates?: Wound[];
  showDetail?: boolean;
}) {
  const [side, setSide] = useState<'truoc' | 'sau'>(value.site && ['back', 'buttock', 'sacrococcygeal', 'heel'].includes(value.site) ? 'sau' : 'truoc');
  const complete = !locationProblem(value);
  return (
    <View testID="chon-vi-tri-so-do" style={{ gap: 10 }}>
      <Segmented<'truoc' | 'sau'> value={side} onChange={setSide} options={[{ value: 'truoc', label: 'Mặt trước' }, { value: 'sau', label: 'Mặt sau' }]} />
      <BodyMap zones={side === 'truoc' ? FRONT : BACK} back={side === 'sau'} value={value} onPick={(zn) => onChange({ region: zn.region, site: zn.site, side: zn.side })} />
      <Muted>{`Trái, phải tính theo người bệnh. ${side === 'truoc' ? 'Mặt trước: bên phải người bệnh (P) nằm bên trái màn hình.' : 'Mặt sau: bên trái người bệnh (T) nằm bên trái màn hình.'}`}</Muted>
      {complete ? <Text testID="vi-tri-da-chon" style={{ color: C.text, fontWeight: '700' }}>{`Đã chọn: ${locationText(value as LocationCode)}`}</Text> : null}
      <LocationPicker value={value} onChange={onChange} error={error} />
      {showDetail && onDetail ? <Field label="Mô tả thêm" optional value={detail ?? ''} onChangeText={onDetail} placeholder="Ví dụ: mu bàn tay, cách mắt cá 3 cm" maxLength={DETAIL_MAX} /> : null}
      {duplicates.length > 0 ? (
        <View testID="trung-vi-tri" style={{ gap: 6 }}>
          <Notice icon="copy-outline">{`Vị trí này đã có ${duplicates.map((w) => `${w.code} (${w.location})`).join(', ')}. Nếu là cùng vết, mở vết cũ. Nếu là vết khác, nhập mô tả để phân biệt rồi tạo mã vết mới.`}</Notice>
          {duplicates.map((w) => <TextLink key={w.id} label={`Mở ${w.code}`} accessibilityLabel={`Mở vết cũ ${w.code}`} onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: w.id } })} />)}
        </View>
      ) : null}
    </View>
  );
}
