import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/base/Text';
import { TextLink } from '@/components/base/ui';
import { recordMoment } from '@/lib/roles/activityGroups';
import { formatAreaDisplay } from '@/lib/naming';
import type { DeviceSession, Evaluation, WoundImage } from '@/lib/types';
import { C, T, space } from '@/theme';
import { shortAreaStatus } from '@/lib/wound/areaLabel';
import { withStampArea } from '@/lib/measure/stampArea';

type Item = {
  key: string;
  at: string;
  icon: keyof typeof Ionicons.glyphMap;
  kind: string;
  text: string;
  sub?: string;
  imageId?: string;
  evaluation?: { id: string; woundId: string };
};
const SESSION_STATUS = {
  completed: 'Đủ thời gian',
  interrupted: 'Bị ngắt giữa chừng',
  over_limit: 'Ngắt do vượt ngưỡng',
  unknown: 'Chưa đủ dữ liệu',
} as const;

/**
 * P2-07a (R2-07): dòng thời gian CHỈ của một vết thương, chỉ đọc. Gồm lần đo và ảnh chưa đo (từ WoundImage),
 * nhận xét của bác sĩ đã công bố, buổi điều trị có woundId đúng vết. Buổi không gắn vết không đưa vào (A26).
 */
type TimelineInput = {
  images: WoundImage[];
  evaluations: Evaluation[];
  sessions: DeviceSession[];
  doctorName: (id: string) => string | undefined;
};

/** Các mục của dòng thời gian, mới trước. Tách ra để N05 hiện số mục và mục gần nhất mà không dựng lại danh sách. */
export function woundTimelineItems({ images, evaluations, sessions, doctorName }: TimelineInput): Item[] {
  return [
    ...images
      .filter((im) => im.status !== 'excluded')
      .map((im): Item => {
        const date = im.capture?.sourceDateKnown === false ? null : im.captureDate;
        // Người phụ trách: chỉ ghi khi uploadedBy là tài khoản có thật; không đoán.
        const by = doctorName(im.uploadedBy);
        const measured = withStampArea(im);
        return measured.status === 'labeled' && measured.areaCm2 !== null
          ? {
              key: 'i' + im.id,
              at: date ?? '',
              icon: 'analytics-outline',
              kind: 'Lần đo',
              text: `Ảnh, diện tích ${shortAreaStatus(formatAreaDisplay(measured.areaCm2), measured.measureMethod)}`,
              sub: by,
              imageId: im.id,
            }
          : {
              key: 'i' + im.id,
              at: date ?? '',
              icon: 'image-outline',
              kind: 'Ảnh',
              text: 'Ảnh, chưa đo',
              sub: by,
              imageId: im.id,
            };
      }),
    ...evaluations.map((e): Item => ({
      key: 'e' + e.id,
      at: e.date,
      icon: 'clipboard-outline',
      kind: 'Nhận xét',
      text: 'Nhận xét của bác sĩ',
      sub: doctorName(e.doctorId) ?? 'Bác sĩ',
      evaluation: { id: e.id, woundId: e.woundId },
    })),
    ...sessions.map((s): Item => ({
      key: 's' + s.sessionId + s.start,
      at: s.start,
      icon: 'flash-outline',
      kind: 'Phiên điều trị',
      text: `Phiên điều trị ${s.durationMin} phút`,
      sub: SESSION_STATUS[s.status],
    })),
  ].sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key));
}

/** limit: số mục hiện trước khi bấm "Xem thêm". onPhoto: mở ảnh ở thẻ Ảnh của cùng hồ sơ vết. */
export function WoundTimeline({
  limit = 10,
  today,
  onPhoto,
  ...input
}: TimelineInput & { limit?: number; today: string; onPhoto: (imageId: string) => void }) {
  const [all, setAll] = useState(false);
  const items = woundTimelineItems(input);
  const shown = all ? items : items.slice(0, limit);
  return (
    <>
      {items.length === 0 ? <Text style={{ color: C.textSoft }}>Chưa có mục nào.</Text> : null}
      {shown.map((it, i) => {
        const body = (
          <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
            <Ionicons name={it.icon} size={22} color={C.textSoft} />
            <View style={{ flex: 1, gap: space.xxs }}>
              <Text style={{ color: C.text, fontWeight: '600' }}>{it.text}</Text>
              <Text style={{ color: C.textSoft, fontSize: T.small }}>
                {[it.at ? recordMoment(it.at, today) : 'Ngày chụp chưa rõ', it.sub].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {it.imageId || it.evaluation ? <Ionicons name="chevron-forward" size={18} color={C.textFaint} /> : null}
          </View>
        );
        const style = [
          { minHeight: 44, paddingVertical: space.s, justifyContent: 'center' as const },
          i > 0 && { borderTopWidth: 1, borderTopColor: C.border },
        ];
        // Nhận xét mở màn chi tiết bản ghi (cùng màn "Xem đầy đủ"); buổi điều trị chỉ đọc tại chỗ (màn bản ghi buổi chỉ dành cho bác sĩ).
        if (it.evaluation) {
          const ev = it.evaluation;
          return (
            <Pressable
              key={it.key}
              testID="muc-lich-su"
              accessibilityRole="button"
              accessibilityLabel={`${it.text}, ${it.at ? recordMoment(it.at, today) : 'ngày chụp chưa rõ'}. Mở chi tiết`}
              onPress={() =>
                router.push({ pathname: '/wounds/[id]', params: { id: ev.woundId, the: 'nhan-xet', nx: ev.id } })
              }
              style={style}
            >
              {body}
            </Pressable>
          );
        }
        return it.imageId ? (
          <Pressable
            key={it.key}
            testID="muc-lich-su"
            accessibilityRole="button"
            accessibilityLabel={`${it.text}, ${it.at ? recordMoment(it.at, today) : 'ngày chụp chưa rõ'}. Mở ảnh`}
            onPress={() => onPhoto(it.imageId!)}
            style={style}
          >
            {body}
          </Pressable>
        ) : (
          <View
            key={it.key}
            testID="muc-lich-su"
            accessible
            accessibilityLabel={`${it.text}, ${it.at ? recordMoment(it.at, today) : 'ngày chụp chưa rõ'}`}
            style={style}
          >
            {body}
          </View>
        );
      })}
      {items.length > limit && (
        <TextLink label={all ? 'Thu gọn' : `Xem thêm (${items.length - limit})`} onPress={() => setAll(!all)} />
      )}
    </>
  );
}
