/**
 * 08/12/2026 (hồ sơ diễn tiến, mục C1, C2): thẻ một vết thương trên trang hồ sơ bệnh nhân.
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

import { PlanCard } from '@/components/PlanCard';
import { Text } from '@/components/Text';
import { Chip, TextLink } from '@/components/ui';
import { localDay } from '@/lib/course';
import { draftOf } from '@/lib/evaluationDraft';
import { fmtDateTime, WOUND_STATUS } from '@/lib/format';
import { DEMO_ASSETS } from '@/lib/seed';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import { compareText, shortVisitDate, visitSummary, visitTime, woundVisits } from '@/lib/visits';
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

export function WoundRecordCard({ patient: p, wound: w, isDoctor }: { patient: Patient; wound: Wound; isDoctor: boolean; canEdit?: boolean }) {
  const { data, me } = useStore();
  const { imagesOf } = useLookups();
  const today = localDay();
  const images = [...imagesOf(w.id)].sort(byTime);
  const visits = woundVisits(w.id, images, data.evaluations, data.visits ?? []);
  const sum = visitSummary(visits);
  const care = CARE_STATUS[woundCareStatus(w, data.plans)];
  const draft = isDoctor ? draftOf(data, w.id, me?.id) : undefined;
  const latest = sum.latest;
  const lastText = latest ? `Khám ${shortVisitDate(latest.date, today)}${latest.at ? ` lúc ${visitTime(latest.at)}` : ''}` : 'Chưa có lần khám';
  const openWound = () => router.push({ pathname: '/wounds/[id]', params: { id: w.id } });
  // Bác sĩ: số lần khám, số lần chưa đo và thay đổi diện tích so với lần trước, lần đầu (PR 82, giữ dạng gọn hai dòng).
  const countLine = isDoctor && sum.count > 0 ? `Số lần khám: ${sum.count} · Chưa đo: ${sum.unmeasured}` : null;
  const trend = isDoctor && sum.count > 1 ? `So với lần trước: ${compareText(sum.previous)} · lần đầu: ${compareText(sum.first)}` : null;

  return (
    <View testID={`the-vet-${w.code}`} style={{ paddingVertical: 12, gap: 10 }}>
      <Pressable testID="dong-vet" accessibilityRole="button" onPress={openWound}
        accessibilityLabel={`${w.location}, ${w.code}, ${lastText}, ${care.label}. Mở hồ sơ vết thương`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, opacity: pressed ? 0.7 : 1 })}>
        <Thumb image={images[images.length - 1]} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontWeight: '700', color: C.text }}>{w.location}</Text>
          <Text testID="lan-kham-gan-nhat" style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${w.code} · ${lastText}`}</Text>
          {countLine ? <Text testID="so-lan-kham" style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{countLine}</Text> : null}
          {trend ? <Text testID="so-voi-lan-truoc" style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{trend}</Text> : null}
          {w.status === 'awaiting_closure' || w.status === 'closed' ? <View style={{ flexDirection: 'row' }}><Chip label={WOUND_STATUS[w.status].label} tone="gray" /></View> : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
      </Pressable>
      <PlanCard patient={p} wound={w} />
      {draft ? (
        <View testID="o-phieu-nhap" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="document-text-outline" size={18} color={C.amber} />
          <Text style={[{ flex: 1, color: C.textBody, fontSize: T.small }, numeric]}>{`Phiếu đánh giá nháp, lưu ${fmtDateTime(draft.updatedAt)}`}</Text>
          <TextLink label="Tiếp tục" accessibilityLabel={`Tiếp tục phiếu đánh giá nháp ${w.code}`} onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draft.id } })} />
        </View>
      ) : null}
    </View>
  );
}
