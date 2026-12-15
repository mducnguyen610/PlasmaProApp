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
import { cardArea, compareText, visitTime, woundVisits } from '@/lib/visits';
import { formatAreaDisplay } from '@/lib/naming';
import { CARE_STATUS, woundCareStatus } from '@/lib/woundStatus';
import { C, numeric, radius, raised, stage, T } from '@/theme';

const byTime = (a: WoundImage, b: WoundImage) => (a.captureDate || a.uploadDate).localeCompare(b.captureDate || b.uploadDate) || a.id.localeCompare(b.id);
/**
 * Ảnh đại diện lớn ở đầu thẻ: khung 16:10 để thẻ đồng nhất; ảnh hiện đủ (contain), không cắt vết hay tem, không kéo giãn,
 * phần thừa là nền tối trung tính (15/12/2026, chủ dự án chốt khi duyệt PR 98). Nguồn và ngày ảnh ghi ngay dưới khung, không đè lên ảnh.
 */
const COVER_RATIO = 16 / 10;

function Cover({ image, label }: { image?: WoundImage; label: string | null }) {
  const [failed, setFailed] = useState(false);
  const source = image?.uri ? { uri: image.uri } : image?.demoAsset ? DEMO_ASSETS[image.demoAsset] : null;
  const shown = !!source && !failed;
  return (
    <View style={{ gap: 6 }}>
    <View testID="khung-anh-dai-dien" style={{ width: '100%', aspectRatio: COVER_RATIO, borderRadius: radius.m + 2, overflow: 'hidden', backgroundColor: shown ? stage.bg : C.photoPlaceholder }}>
      {shown
        ? <Image source={source} onError={() => setFailed(true)} style={{ width: '100%', height: '100%' }} contentFit="contain" transition={120} accessibilityIgnoresInvertColors />
        : <View testID="anh-thieu" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <Ionicons name="image-outline" size={28} color={C.textSoft} />
          <Text style={{ color: C.textSoft, fontSize: T.small }}>Chưa có ảnh</Text>
        </View>}
    </View>
      {/* Nguồn và ngày của chính ảnh đại diện, để không nhầm với ngày của số đo bên dưới; nằm ngoài khung ảnh nên không che nội dung ảnh. */}
      {shown && label ? <View testID="nguon-anh-dai-dien" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
        <Ionicons name="camera-outline" size={16} color={C.textSoft} />
        <Text style={[{ color: C.textSoft, fontSize: T.caption, fontWeight: '600' }, numeric]}>{label}</Text>
      </View> : null}
    </View>
  );
}

/**
 * 15/12/2026 (cải thiện giao diện bác sĩ, theo màn mẫu bên trái): mỗi vết một thẻ trắng có bóng nhẹ. Ảnh đại diện lớn phía trên (kèm nguồn,
 * ngày của ảnh), tên vị trí, trạng thái khi cần, hai số liệu lớn "Diện tích" và "So với lần đo trước", ngày đo; dòng phác đồ là vùng chạm riêng.
 * Số đo là diện tích bác sĩ đã xác nhận của lần đo gần nhất (cardArea, visits.ts); phần trăm chỉ khi có hai số đo hợp lệ ở hai lần khám khác nhau.
 * Thiếu dữ liệu ghi "—", không coi là 0. Mũi tên chỉ chiều thay đổi diện tích, màu trung tính: không tự kết luận hồi phục hay nặng hơn.
 */
export function WoundRecordCard({ patient: p, wound: w }: { patient: Patient; wound: Wound; isDoctor: boolean; canEdit?: boolean }) {
  const { data } = useStore();
  const { imagesOf } = useLookups();
  const images = [...imagesOf(w.id)].sort(byTime);
  const visits = woundVisits(w.id, images, data.evaluations, data.visits ?? []);
  const latestVisit = visits[visits.length - 1];
  const care = CARE_STATUS[woundCareStatus(w, data.plans)];
  const name = woundDisplayName(w, data.wounds);
  const cover = coverImage(images, w.id, data.visits ?? []);
  const coverLabel = cover ? `${cover.source === 'patient' ? 'Bệnh nhân gửi' : 'Ảnh'} · ${fmtDate(cover.captureDate || cover.uploadDate).slice(0, 5)}` : null;
  const a = cardArea(visits);
  const areaText = a.latest ? formatAreaDisplay(a.latest.areaCm2!) : '—';
  const ch = a.change;
  const changeText = !ch || ch.kind === 'insufficient' || ch.kind === 'no_baseline' ? '—' : ch.kind === 'same' ? 'Không đổi' : ch.under1 ? '< 1%' : `${ch.pct}%`;
  const arrow = ch && (ch.kind === 'down' || ch.kind === 'up') ? (ch.kind === 'down' ? 'arrow-down' : 'arrow-up') : null;
  const changeLabel = 'So với lần đo trước';
  const changeA11y = ch ? compareText(ch) : 'Chưa đủ hai số đo';
  // Ngày dưới số liệu: ngày của lần đo (nguồn số đo); chưa đo thì ngày khám gần nhất.
  const dateLine = a.latest ? `Đo ngày ${fmtDate(a.latest.date)}${a.latest.code ? ` · ${a.latest.code}` : ''}`
    : latestVisit ? `Khám gần nhất ${fmtDate(latestVisit.date)}${latestVisit.at ? ` lúc ${visitTime(latestVisit.at)}` : ''} · chưa có số đo` : 'Chưa có lần khám';
  const openWound = () => router.push({ pathname: '/wounds/[id]', params: { id: w.id } });
  const showStatus = w.status === 'awaiting_closure' || w.status === 'closed' || care.label === 'Cần tái khám';

  return (
    <View testID={`the-vet-${w.code}`} style={{ borderRadius: radius.card, backgroundColor: C.card, ...raised, padding: 12, gap: 12 }}>
      <Pressable testID="dong-vet" accessibilityRole="button" onPress={openWound}
        accessibilityLabel={`${name}, ${w.code}. Diện tích ${a.latest ? areaText : 'chưa có số đo'}. ${changeLabel}: ${changeA11y}. ${dateLine}. Mở hồ sơ vết thương`}
        style={({ pressed }) => ({ gap: 12, opacity: pressed ? 0.85 : 1 })}>
        <View testID="anh-dai-dien-vet"><Cover image={cover} label={coverLabel} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
          <Text style={{ flex: 1, fontWeight: '700', color: C.text, fontSize: T.titleM }}>{name}</Text>
          {showStatus ? <Chip label={w.status === 'awaiting_closure' || w.status === 'closed' ? WOUND_STATUS[w.status].label : care.label} tone={w.status === 'closed' ? 'gray' : 'amber'} /> : null}
          <Ionicons name="chevron-forward" size={20} color={C.textFaint} />
        </View>
        <View testID="so-lieu-vet" style={{ flexDirection: 'row', paddingHorizontal: 4 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: C.textSoft, fontSize: T.small }}>Diện tích</Text>
            <Text testID="dien-tich-vet" style={[{ color: C.text, fontSize: T.stat, fontWeight: '700', lineHeight: 30 }, numeric]}>{areaText}</Text>
          </View>
          <View style={{ width: 1, backgroundColor: C.divider, marginHorizontal: 12 }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: C.textSoft, fontSize: T.small }}>{changeLabel}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              {arrow ? <Ionicons name={arrow} size={22} color={C.text} /> : null}
              <Text testID="thay-doi-vet" style={[{ color: C.text, fontSize: T.stat, fontWeight: '700', lineHeight: 30 }, numeric]}>{changeText}</Text>
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
          <Ionicons name="calendar-outline" size={16} color={C.textSoft} />
          <Text testID="lan-kham-gan-nhat" style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${w.code} · ${dateLine}`}</Text>
        </View>
      </Pressable>
      <View style={{ borderTopWidth: 1, borderTopColor: C.divider, paddingHorizontal: 4 }}>
        <PlanLink patient={p} wound={w} />
      </View>
    </View>
  );
}
