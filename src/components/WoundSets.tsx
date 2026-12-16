import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button, Card, Chip, Muted, Notice } from '@/components/ui';
import { hasGeometry, setImages, woundSets } from '@/lib/captureSet';
import { confirm } from '@/lib/dialog';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { DEMO_ASSETS } from '@/lib/seed';
import { useStore } from '@/lib/store';
import type { CaptureSet, Wound, WoundImage } from '@/lib/types';
import { C, numeric, radius, T } from '@/theme';

/**
 * 16/12/2026 (biên bản 15/12/2026, mục IX): ảnh của vết nhóm theo lần khám. Mỗi bộ: ảnh đại diện làm ảnh bìa, "N ảnh", diện tích (chỉ từ
 * ảnh đại diện), trạng thái đánh giá. Mở bộ để xem đủ 3 đến 5 ảnh, phân biệt ảnh đại diện và ảnh hỗ trợ; đổi ảnh đại diện có cảnh báo
 * (kết quả đo của ảnh cũ ở lại làm lịch sử, ảnh mới không thừa hưởng, cần đo và gán nhãn lại).
 */
const thumb = (im: WoundImage) => (im.uri ? { uri: im.uri } : DEMO_ASSETS[im.demoAsset ?? 1]);

export function WoundSetsCard({ wound: w, canEdit, onOpenImage }: { wound: Wound; canEdit: boolean; onOpenImage?: (id: string) => void }) {
  const { data, changeRepresentative } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState('');
  const records = data.visits ?? [];
  const sets = woundSets(data, w.id).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!sets.length) return null;
  const evaluated = (s: CaptureSet) => !!s.assessmentId || data.evaluations.some((e) => e.criteria?.captureSetId === s.id || (!!e.imageId && s.imageIds.includes(e.imageId)));
  const swap = (s: CaptureSet, im: WoundImage) => {
    const rep = data.images.find((i) => i.id === s.representativeImageId);
    const measured = !!rep && hasGeometry(rep);
    confirm('Đổi ảnh đại diện?', `${measured ? 'Ảnh đại diện hiện tại đã có số đo, nhãn: kết quả này được giữ làm lịch sử và không chuyển sang ảnh mới. ' : ''}Ảnh ${im.id} sẽ là ảnh đại diện; cần hiệu chuẩn, đo và gán nhãn lại trên ảnh này.${evaluated(s) ? ' Phiếu đánh giá của lần khám cần được kiểm tra lại.' : ''}`,
      async () => { setError(''); try { await changeRepresentative(s.id, im.id); } catch (e) { setError(e instanceof Error ? e.message : 'Chưa đổi được ảnh đại diện.'); } }, 'Đổi ảnh đại diện', 'Giữ nguyên');
  };
  return <Card testID="bo-anh-theo-lan-kham" style={{ gap: 10 }}>
    <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Bộ ảnh theo lần khám</Text>
    {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
    {sets.map((s) => {
      const list = setImages(data, s);
      const rep = list.find((x) => x.representative)?.image;
      const v = records.find((r) => r.id === s.visitId);
      const on = open === s.id;
      const ev = evaluated(s);
      return <View key={s.id} testID={`bo-${s.id}`} style={{ gap: 8, borderTopWidth: 1, borderTopColor: C.divider, paddingTop: 10 }}>
        <Pressable testID={`mo-bo-${s.id}`} accessibilityRole="button" accessibilityState={{ expanded: on }} aria-expanded={on}
          accessibilityLabel={`${v?.code ?? 'Lần khám'}, ${list.length} ảnh${rep?.areaCm2 != null ? `, diện tích ${formatAreaDisplay(rep.areaCm2)}` : ''}, ${ev ? 'đã đánh giá' : 'chưa đánh giá'}. ${on ? 'Thu gọn' : 'Xem cả bộ'}`}
          onPress={() => setOpen(on ? null : s.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {rep ? <Image source={thumb(rep)} style={{ width: 72, height: 72, borderRadius: radius.m, backgroundColor: C.photoPlaceholder }} contentFit="cover" /> : null}
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`${v?.code ?? 'Ngoài lần khám'} · ${fmtDate((v?.startedAt ?? s.createdAt).slice(0, 10))}`}</Text>
            <Text testID={`bo-${s.id}-tom-tat`} style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${list.length} ảnh · ${rep?.areaCm2 != null ? formatAreaDisplay(rep.areaCm2) : 'chưa đo'}`}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Chip label={ev ? 'Đã đánh giá' : 'Chưa đánh giá'} tone={ev ? 'green' : 'gray'} />
              {s.needsReconfirm ? <Chip label="Cần xác nhận lại" tone="amber" icon="alert-circle-outline" /> : null}
            </View>
          </View>
          <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={20} color={C.textSoft} />
        </Pressable>
        {on ? <View style={{ gap: 8 }}>
          {s.needsReconfirm ? <Notice icon="alert-circle-outline">Ảnh đại diện đã đổi. Đo và gán nhãn lại ảnh đại diện, rồi kiểm tra phiếu đánh giá.</Notice> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {list.map(({ image: im, seq, representative }) => <View key={im.id} testID={`bo-anh-${seq}`} style={{ width: 96, gap: 4 }}>
              <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Ảnh ${seq}, ${representative ? 'ảnh đại diện' : 'ảnh hỗ trợ'}. Mở ảnh`}
                onPress={() => (onOpenImage ? onOpenImage(im.id) : router.push({ pathname: '/images/[id]', params: { id: im.id } }))}
                style={{ borderRadius: radius.m, borderWidth: representative ? 3 : 1, borderColor: representative ? C.primary : C.border, overflow: 'hidden' }}>
                <Image source={thumb(im)} style={{ width: '100%', height: 80, backgroundColor: C.photoPlaceholder }} contentFit="cover" />
              </Pressable>
              <Text style={[{ color: representative ? C.primary : C.textBody, fontWeight: representative ? '700' : '400', fontSize: T.caption }, numeric]}>{representative ? `${seq} · Ảnh đại diện` : `${seq} · Ảnh hỗ trợ`}</Text>
              {canEdit && !representative ? <Pressable testID={`dat-dai-dien-${seq}`} accessibilityRole="button" accessibilityLabel={`Đặt ảnh ${seq} làm ảnh đại diện`} onPress={() => swap(s, im)} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ color: C.primary, fontWeight: '600', fontSize: T.small }}>Đặt làm đại diện</Text>
              </Pressable> : null}
            </View>)}
          </View>
          <Muted>Số đo, vùng mô và biểu đồ diện tích chỉ lấy từ ảnh đại diện. Ảnh hỗ trợ không cần gán nhãn.</Muted>
          {canEdit && rep && (s.needsReconfirm || !hasGeometry(rep)) ? <Button label="Đo và gán nhãn ảnh đại diện" icon="create-outline" variant="secondary"
            onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: rep.id } })} /> : null}
        </View> : null}
      </View>;
    })}
  </Card>;
}
