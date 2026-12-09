/**
 * 08/12/2026 (hồ sơ diễn tiến, mục C1, C2): thẻ một vết thương trên trang hồ sơ bệnh nhân.
 * 08/12/2026 (chỉnh UI ba nhóm): hàng gọn trả lời "Cần mở vết nào?": ảnh, tên vị trí ngắn, mã vết và lần khám gần nhất (chạm mở hồ sơ vết),
 * dòng phác đồ là vùng chạm riêng (PlanLink). Phiếu nháp, số lượt chưa đo, thay đổi diện tích chuyển vào hồ sơ vết.
 * 09/12/2026 (phác đồ một chạm): thẻ gọn theo mẫu: ảnh gần nhất, vị trí, mã vết và lần khám gần nhất (chạm mở hồ sơ vết);
 * thẻ phác đồ ngay dưới, nút là vùng chạm riêng (mở phác đồ, tạo phác đồ đã điền sẵn vết, hoặc tiếp tục nháp).
 * Dải ảnh theo thời gian chuyển vào hồ sơ vết (lịch sử lần khám, album). Dòng so sánh diện tích giữ một dòng, theo lần khám (visits.ts),
 * chỉ là thay đổi diện tích, không phải đánh giá lâm sàng; không có chip "Xấu đi" (quyết định 12/11/2026).
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { PlanLink } from '@/components/PlanCard';
import { Text } from '@/components/Text';
import { Chip } from '@/components/ui';
import { fmtDate, WOUND_STATUS } from '@/lib/format';
import { DEMO_ASSETS } from '@/lib/seed';
import { useLookups, useStore } from '@/lib/store';
import { woundDisplayName } from '@/lib/woundLocation';
import { coverImage } from '@/lib/woundImages';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import { visitTime, woundVisits } from '@/lib/visits';
import { CARE_STATUS, woundCareStatus } from '@/lib/woundStatus';
import { C, numeric, radius, T } from '@/theme';

const TILE = 64;
const byTime = (a: WoundImage, b: WoundImage) => (a.captureDate || a.uploadDate).localeCompare(b.captureDate || b.uploadDate) || a.id.localeCompare(b.id);

function Thumb({ image }: { image?: WoundImage }) {
  const [failed, setFailed] = useState(false);
  const source = image?.uri ? { uri: image.uri } : image?.demoAsset ? DEMO_ASSETS[image.demoAsset] : null;
  if (!source || failed) {
    return (
      <View testID="anh-thieu" style={{ width: TILE, height: TILE, borderRadius: radius.s, backgroundColor: C.photoPlaceholder, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="image-outline" size={22} color={C.textSoft} />
      </View>
    );
  }
  return <Image source={source} onError={() => setFailed(true)} style={{ width: TILE, height: TILE, borderRadius: radius.s, backgroundColor: C.photoPlaceholder }} contentFit="cover" transition={120} />;
}

export function WoundRecordCard({ patient: p, wound: w }: { patient: Patient; wound: Wound; isDoctor: boolean; canEdit?: boolean }) {
  const { data } = useStore();
  const { imagesOf } = useLookups();
  const images = [...imagesOf(w.id)].sort(byTime);
  const visits = woundVisits(w.id, images, data.evaluations, data.visits ?? []);
  const latest = visits[visits.length - 1];
  const care = CARE_STATUS[woundCareStatus(w, data.plans)];
  // 09/12/2026: tên trùng vị trí kèm mã vết; ảnh đại diện là ảnh bìa (ảnh mới nhất biết thời điểm chụp, kể cả ảnh bệnh nhân).
  const name = woundDisplayName(w, data.wounds);
  const cover = coverImage(images, w.id, data.visits ?? []);
  // 08/12/2026: dòng phụ "VT02 · Khám gần nhất 08/12 lúc 08:30"; tỷ lệ thay đổi diện tích và số lượt chưa đo chuyển vào hồ sơ vết.
  const lastText = latest ? `Khám gần nhất ${fmtDate(latest.date).slice(0, 5)}${latest.at ? ` lúc ${visitTime(latest.at)}` : ''}` : 'Chưa có lần khám';
  const openWound = () => router.push({ pathname: '/wounds/[id]', params: { id: w.id } });

  return (
    <View testID={`the-vet-${w.code}`} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12 }}>
      <Pressable testID="anh-dai-dien-vet" accessibilityRole="button" onPress={openWound} accessibilityLabel={`Ảnh ${name}, ${w.code}. Mở hồ sơ vết thương`}>
        <Thumb image={cover} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Pressable testID="dong-vet" accessibilityRole="button" onPress={openWound}
          accessibilityLabel={`${name}, ${w.code}, ${lastText}, ${care.label}. Mở hồ sơ vết thương`}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, opacity: pressed ? 0.7 : 1 })}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontWeight: '700', color: C.text, fontSize: T.titleM }}>{name}</Text>
            <Text testID="lan-kham-gan-nhat" style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${w.code} · ${lastText}`}</Text>
            {w.status === 'awaiting_closure' || w.status === 'closed' ? <View style={{ flexDirection: 'row', marginTop: 2 }}><Chip label={WOUND_STATUS[w.status].label} tone="gray" /></View> : null}
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
        </Pressable>
        <View style={{ borderTopWidth: 1, borderTopColor: C.divider, marginTop: 4 }}>
          <PlanLink patient={p} wound={w} />
        </View>
      </View>
    </View>
  );
}
