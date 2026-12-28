import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Text } from '@/components/base/Text';
import { Button, Card, InfoRow, Muted, Notice, SectionTitle, WoundPhoto } from '@/components/base/ui';
import { fmtDuration } from '@/lib/plan/course';
import { fmtDateTime } from '@/lib/format';
import { useStore } from '@/lib/store';
import type { WoundImage } from '@/lib/types';
import { photoName } from '@/lib/images/photoShape';
import { C, T, radius, space } from '@/theme';

/**
 * Giai đoạn B (CN3 P1, P3; AU-06): kiểm tra điều kiện trước khi lập phác đồ mới. Liệt kê ảnh hợp lệ của vết chụp hôm nay,
 * chọn sẵn ảnh mới nhất (đề xuất), bác sĩ đổi được (BasisPhotoPicker). Không có ảnh hợp lệ thì không lập được, có lối chụp ảnh.
 */
export function PlanEligibility({ woundId }: { woundId: string }) {
  return (
    <Card flat testID="dieu-kien-phac-do" style={{ gap: space.s }}>
      <SectionTitle icon="clipboard-outline">Kiểm tra điều kiện</SectionTitle>
      <Notice tone="blue" icon="camera-outline">
        Cần một ảnh chụp hôm nay, chất lượng Đạt và không bị đánh dấu “Không sử dụng”.
      </Notice>
      <Button
        label="Chụp ảnh vết thương"
        icon="camera"
        onPress={() => router.push({ pathname: '/guided-capture', params: { woundId } })}
      />
      <Muted>Chọn “Đạt” khi lưu bộ ảnh, hoặc đánh giá ở thẻ Nhãn ảnh.</Muted>
    </Card>
  );
}

/** Chọn ảnh căn cứ của phác đồ mới, mở từ dòng "Ảnh căn cứ". */
export function BasisPhotoPicker({
  candidates,
  value,
  onChange,
}: {
  candidates: WoundImage[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <View testID="dieu-kien-phac-do" style={{ gap: space.s }}>
      <Muted>{`Hôm nay có ${candidates.length} ảnh đạt. Ứng dụng chọn sẵn ảnh mới nhất, có thể đổi.`}</Muted>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {candidates.map((im, i) => {
          const on = im.id === value;
          return (
            <Pressable
              key={im.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, selected: on }}
              accessibilityLabel={`Ảnh lập phác đồ ${im.id}${i === 0 ? ', đề xuất' : ''}`}
              onPress={() => onChange(im.id)}
              style={{
                width: 120,
                gap: space.xs,
                borderRadius: radius.m,
                borderWidth: 2,
                borderColor: on ? C.primary : 'transparent',
                padding: space.xxs,
              }}
            >
              <WoundPhoto
                full
                image={im}
                fit="contain"
                style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.m }}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                <Ionicons
                  name={on ? 'radio-button-on' : 'radio-button-off'}
                  size={16}
                  color={on ? C.primary : C.textSoft}
                />
                <Text style={{ fontSize: T.caption, color: C.text, fontWeight: '600' }}>{photoName(im)}</Text>
              </View>
              {i === 0 && <Text style={{ fontSize: T.caption, color: C.textSoft }}>Đề xuất</Text>}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Giai đoạn B (CN3 P10): lịch sử phiên theo vết, chỉ xem: thời lượng dự kiến (theo phiên bản), thực tế, hoàn tất hay gián đoạn. */
export function SessionHistoryCard({ woundId }: { woundId: string }) {
  const { data } = useStore();
  const list = data.sessions.filter((s) => s.woundId === woundId).sort((a, b) => b.start.localeCompare(a.start));
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, 10);
  const STATUS = {
    completed: 'Hoàn tất',
    interrupted: 'Gián đoạn',
    over_limit: 'Vượt giới hạn',
    unknown: 'Chưa đủ dữ liệu',
  } as const;
  return (
    <Card flat testID="lich-su-phien" style={{ gap: space.s }}>
      <SectionTitle
        icon="pulse-outline"
        caption="Dấu gạch là phiên cũ chưa ghi phiên bản phác đồ."
      >{`Lịch sử phiên (${list.length})`}</SectionTitle>
      {list.length === 0 && <Muted>Chưa có phiên điều trị nào của vết này.</Muted>}
      {shown.map((s) => {
        const pl = s.planId ? data.plans.find((x) => x.id === s.planId) : undefined;
        return (
          <View
            key={s.sessionId}
            accessible
            style={{ gap: space.xxs, paddingVertical: space.s, borderTopWidth: 1, borderTopColor: C.border }}
          >
            <Text
              style={{ fontSize: T.small, fontWeight: '600', color: C.text }}
            >{`${fmtDateTime(s.start)} · ${STATUS[s.status]}`}</Text>
            <InfoRow label="Thực tế" value={`${s.durationMin} phút`} />
            <InfoRow label="Dự kiến" value={pl?.durationSec != null ? fmtDuration(pl.durationSec) : '—'} />
            <InfoRow label="Phiên bản" value={s.planVersion ? `v${s.planVersion}` : '—'} />
          </View>
        );
      })}
      {list.length > 10 && (
        <Button
          label={all ? 'Thu gọn' : `Xem tất cả ${list.length} phiên`}
          variant="ghost"
          onPress={() => setAll(!all)}
        />
      )}
    </Card>
  );
}
