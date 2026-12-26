import { router } from 'expo-router';

import type { AppIconName } from '@/components/AppIcon';
import { FlatRow, FlatRows, LeadBlock } from '@/components/Lead';
import { useActivityDay } from '@/components/ActivityHeading';
import { recordMoment } from '@/lib/activityGroups';
import type { DoctorTodo, TodoKind, TodoRow } from '@/lib/doctorTodo';
import type { InProgressKind } from '@/lib/inProgress';

const ICON: Record<Exclude<TodoKind, 'unfinished'>, AppIconName> = {
  retakes: 'camera-reverse-outline', forms: 'assessment-list', unlabeled: 'pricetag-outline', revisit: 'calendar-outline',
};
const UNFINISHED: Record<InProgressKind, AppIconName> = {
  capture_draft: 'camera-outline', evaluation_draft: 'assessment-list', label_draft: 'pricetag-outline', open_visit: 'time-outline',
};

/** Khối "Làm trước": báo cáo bất thường và máy báo lỗi. Cả khối là vùng chạm, không có nút riêng để không tranh nút quét. */
export function DoctorAlert({ alerts }: { alerts: NonNullable<DoctorTodo['alerts']> }) {
  const device = !alerts.reports;
  return <LeadBlock tone={device ? 'danger' : 'attention'} icon={device ? 'plasma-device' : 'warning-outline'} eyebrow="Làm trước" title={alerts.title}
    testID={device ? 'may-bao-loi' : 'canh-bao-bao-cao'} onPress={() => router.push(alerts.href as never)} />;
}

/** Dòng việc: việc chưa hoàn tất ghi vết, hồ sơ và bước đang dừng; nhóm nhiều mục ghi số lượng. */
export function DoctorTodoRows({ rows, onGroup }: { rows: TodoRow[]; onGroup?: (group: 'chup-lai' | 'chua-nhan') => void }) {
  const today = useActivityDay();
  return <FlatRows testID="viec-can-lam">{rows.map(({ key, kind, title, count, href, item }) => {
    // Đang ở "Việc cần làm" thì mở bảng của nhóm ngay tại chỗ, không mở thêm chính màn này.
    const open = () => onGroup && href.pathname === '/notifications' ? onGroup(key as 'chup-lai' | 'chua-nhan') : router.navigate(href as never);
    if (kind === 'unfinished' && item) return <FlatRow key={key} testID={`dang-lam-${key}`} icon={UNFINISHED[item.kind]} title={title}
      sub={[`${item.detail} · ${item.identity}`, [item.step, `lưu ${recordMoment(item.at, today).toLowerCase()}`].filter(Boolean).join(' · ')].join('\n')}
      accessibilityLabel={[title, item.context, item.step, 'Chạm để làm tiếp'].filter(Boolean).join('. ')} onPress={() => router.push(href as never)} />;
    return <FlatRow key={key} testID={`nhom-${key}`} icon={ICON[kind as keyof typeof ICON]} title={title} value={String(count)}
      accessibilityLabel={`${title} (${count})`} onPress={open} />;
  })}</FlatRows>;
}
