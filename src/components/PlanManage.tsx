import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Text } from '@/components/Text';
import { Button, Card, InfoRow, Muted, Notice, SectionTitle, WoundPhoto } from '@/components/ui';
import { fmtDuration } from '@/lib/course';
import { fmtDateTime } from '@/lib/format';
import { useStore } from '@/lib/store';
import type { WoundImage } from '@/lib/types';
import { photoName } from '@/lib/photoShape';
import { C, T, radius } from '@/theme';

/**
 * Giai đoạn B (CN3 P1, P3; AU-06): kiểm tra điều kiện trước khi lập phác đồ mới. Liệt kê ảnh hợp lệ của vết chụp hôm nay,
 * chọn sẵn ảnh mới nhất (đề xuất), bác sĩ đổi được. Không có ảnh hợp lệ thì không lập được, có lối chụp ảnh.
 */
export function PlanEligibility({ woundId, candidates, value, onChange }: { woundId: string; candidates: WoundImage[]; value: string; onChange: (id: string) => void }) {
  if (!candidates.length) {
    return (
      <Card testID="dieu-kien-phac-do" style={{ gap: 10 }}>
        <SectionTitle icon="clipboard-outline">Kiểm tra điều kiện</SectionTitle>
        <Notice icon="camera-outline">Cần ảnh chụp hôm nay, đã lưu, có chất lượng Đạt và không bị đánh dấu “Không sử dụng”. Không cần kết quả AI.</Notice>
        <Button label="Chụp ảnh vết thương" icon="camera" onPress={() => router.push({ pathname: '/guided-capture', params: { woundId } })} />
        <Muted>Bật “Ảnh đo đạt chất lượng” khi lưu bộ ảnh, hoặc đánh giá ở thẻ Nhãn ảnh.</Muted>
      </Card>
    );
  }
  return (
    <Card testID="dieu-kien-phac-do" style={{ gap: 10 }}>
      <SectionTitle icon="clipboard-outline">Kiểm tra điều kiện</SectionTitle>
      <Muted>{`Đạt điều kiện: ${candidates.length} ảnh hợp lệ hôm nay. Ảnh mới nhất làm ảnh căn cứ, đổi được.`}</Muted>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {candidates.map((im, i) => {
          const on = im.id === value;
          return (
            <Pressable key={im.id} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={`Ảnh căn cứ ${im.id}${i === 0 ? ', đề xuất' : ''}`}
              onPress={() => onChange(im.id)} style={{ width: 120, gap: 4, borderRadius: radius.m, borderWidth: 2, borderColor: on ? C.primary : 'transparent', padding: 2 }}>
              <WoundPhoto full image={im} fit="contain" style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.m }} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={16} color={on ? C.primary : C.textSoft} />
                <Text style={{ fontSize: T.caption, color: C.text, fontWeight: '600' }}>{photoName(im)}</Text>
              </View>
              {i === 0 && <Text style={{ fontSize: T.caption, color: C.textSoft }}>Đề xuất</Text>}
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

/** Giai đoạn B (CN3 P10): lịch sử phiên theo vết, chỉ xem: thời lượng dự kiến (theo phiên bản), thực tế, hoàn tất hay gián đoạn. */
export function SessionHistoryCard({ woundId }: { woundId: string }) {
  const { data } = useStore();
  const list = data.sessions.filter((s) => s.woundId === woundId).sort((a, b) => b.start.localeCompare(a.start));
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, 10);
  const STATUS = { completed: 'Hoàn tất', interrupted: 'Gián đoạn', over_limit: 'Vượt giới hạn', unknown: 'Chưa đủ dữ liệu' } as const;
  return (
    <Card testID="lich-su-phien" style={{ gap: 6 }}>
      <SectionTitle icon="pulse-outline" caption="Chỉ xem. Phiên cũ chưa ghi phiên bản hiện dấu gạch.">{`Lịch sử phiên (${list.length})`}</SectionTitle>
      {list.length === 0 && <Muted>Chưa có phiên điều trị nào của vết này.</Muted>}
      {shown.map((s) => {
        const pl = s.planId ? data.plans.find((x) => x.id === s.planId) : undefined;
        return (
          <View key={s.sessionId} accessible style={{ gap: 2, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.border }}>
            <Text style={{ fontSize: T.small, fontWeight: '600', color: C.text }}>{`${fmtDateTime(s.start)} · ${STATUS[s.status]}`}</Text>
            <InfoRow label="Thực tế" value={`${s.durationMin} phút`} />
            <InfoRow label="Dự kiến" value={pl?.durationSec != null ? fmtDuration(pl.durationSec) : '—'} />
            <InfoRow label="Phiên bản" value={s.planVersion ? `v${s.planVersion}` : '—'} />
          </View>
        );
      })}
      {list.length > 10 && <Button label={all ? 'Thu gọn' : `Xem tất cả ${list.length} phiên`} variant="ghost" onPress={() => setAll(!all)} />}
    </Card>
  );
}
