import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button, Card, Chip, Muted, Notice } from '@/components/ui';
import { reconfirmReasons, activeAssessment, hasConfirmedMeasure, hasGeometry, setAssessmentState, setDraft, setImages, woundSets, type SetAssessmentState } from '@/lib/captureSet';
import { confirm } from '@/lib/dialog';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { DEMO_ASSETS } from '@/lib/seed';
import { confirmedArea, indepArea } from '@/lib/visits';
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
  const { data, me, changeRepresentative } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState('');
  const records = data.visits ?? [];
  const sets = woundSets(data, w.id).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!sets.length) return null;
  const evaluated = (s: CaptureSet) => !!s.assessmentId;
  // 16/12/2026 (review PR 101, P0-03): nút theo trạng thái phiếu của bộ (một phiếu có hiệu lực, một nháp).
  const STATE_CHIP: Record<SetAssessmentState, { label: string; tone: 'green' | 'gray' | 'amber' | 'blue' }> = {
    none: { label: 'Chưa đánh giá', tone: 'gray' }, draft: { label: 'Đang đánh giá (nháp)', tone: 'blue' }, done: { label: 'Đã đánh giá', tone: 'green' }, reconfirm: { label: 'Cần xác nhận lại', tone: 'amber' },
  };
  const areaText = (s: CaptureSet, rep: WoundImage | undefined) => {
    const a = rep ? confirmedArea(rep) ?? indepArea(rep) : null;
    if (a !== null) return formatAreaDisplay(a);
    return s.needsReconfirm ? 'Cần xác nhận lại số đo' : 'Chưa có số đo';
  };
  const actions = (s: CaptureSet, st: SetAssessmentState, rep: WoundImage | undefined) => {
    const ev = activeAssessment(data, s);
    const open = (params: Record<string, string>) => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, ...(rep ? { imageId: rep.id } : {}), visitId: s.visitId, ...params } });
    const view = ev ? <View testID={`xem-danh-gia-${s.id}`}><Button label={st === 'reconfirm' ? 'Xem đánh giá trước đó' : 'Xem đánh giá'} icon="document-text-outline" variant="secondary"
      onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: ev.id } })} /></View> : null;
    if (!canEdit) return view;
    if (st === 'none') return <View testID={`danh-gia-${s.id}`}><Button label="Đánh giá vết thương" icon="clipboard-outline" onPress={() => open({})} /></View>;
    if (st === 'draft') { const dr = setDraft(data, s); return <>{view}<View testID={`tiep-tuc-danh-gia-${s.id}`}><Button label="Tiếp tục đánh giá" icon="play-outline" onPress={() => open(dr ? { nhap: dr.id } : {})} /></View></>; }
    if (!ev) return null;
    if (st === 'reconfirm' && rep && reconfirmReasons(data, s).includes('measure'))
      return <>{view}<View testID={`do-lai-${s.id}`}><Button label="Đo và gán nhãn ảnh đại diện" icon="create-outline"
        onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: rep.id } })} /></View></>;
    return <>{view}<View testID={`sua-danh-gia-${s.id}`}><Button label={st === 'reconfirm' ? 'Xác nhận lại đánh giá' : 'Chỉnh sửa đánh giá'} icon="create-outline" variant={st === 'reconfirm' ? 'primary' : 'secondary'} onPress={() => open({ sua: ev.id })} /></View></>;
  };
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
      const st = setAssessmentState(data, s, me?.id);
      return <View key={s.id} testID={`bo-${s.id}`} style={{ gap: 8, borderTopWidth: 1, borderTopColor: C.divider, paddingTop: 10 }}>
        <Pressable testID={`mo-bo-${s.id}`} accessibilityRole="button" accessibilityState={{ expanded: on }} aria-expanded={on}
          accessibilityLabel={`${v?.code ?? 'Lần khám'}, ${list.length} ảnh, ${areaText(s, rep)}, ${STATE_CHIP[st].label}. ${on ? 'Thu gọn' : 'Xem cả bộ'}`}
          onPress={() => setOpen(on ? null : s.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {rep ? <Image source={thumb(rep)} style={{ width: 72, height: 72, borderRadius: radius.m, backgroundColor: C.photoPlaceholder }} contentFit="cover" /> : null}
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`${v?.code ?? 'Ngoài lần khám'} · ${fmtDate((v?.startedAt ?? s.createdAt).slice(0, 10))}`}</Text>
            <Text testID={`bo-${s.id}-tom-tat`} style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${list.length} ảnh · ${areaText(s, rep)}`}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <View testID={`bo-${s.id}-trang-thai`}><Chip label={STATE_CHIP[st].label} tone={STATE_CHIP[st].tone} {...(st === 'reconfirm' ? { icon: 'alert-circle-outline' as const } : {})} /></View>
              {s.needsReconfirm && st !== 'reconfirm' ? <Chip label="Cần xác nhận lại số đo" tone="amber" icon="alert-circle-outline" /> : null}
            </View>
          </View>
          <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={20} color={C.textSoft} />
        </Pressable>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{actions(s, st, rep)}</View>
        {on ? <View style={{ gap: 8 }}>
          {s.needsReconfirm ? <Notice icon="alert-circle-outline">{`Ảnh đại diện đã đổi. ${rep && hasConfirmedMeasure(rep) ? '' : 'Đo và xác nhận số đo trên ảnh đại diện mới. '}${ev ? 'Mở phiếu trước đó để xác nhận lại theo ảnh đại diện mới.' : ''}`.trim()}</Notice> : null}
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
          {canEdit && rep && st !== 'reconfirm' && (s.needsReconfirm || !hasConfirmedMeasure(rep)) ? <Button label="Đo và gán nhãn ảnh đại diện" icon="create-outline" variant="secondary"
            onPress={() => router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: rep.id } })} /> : null}
        </View> : null}
      </View>;
    })}
  </Card>;
}
