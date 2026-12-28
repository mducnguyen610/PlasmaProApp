import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';

import type { AppIconName } from '@/components/base/AppIcon';
import { FlatRow, FlatRows, LeadBlock } from '@/components/base/Lead';
import { useActivityDay } from '@/components/base/ActivityHeading';
import { WoundThumb } from '@/components/patient/PatientCheck';
import { TextLink } from '@/components/base/ui';
import { activityLabel, activityStamp } from '@/lib/roles/activityGroups';
import type { AlertRow, DoctorTodo, TodoKind, TodoRow } from '@/lib/roles/doctorTodo';
import type { InProgressKind } from '@/lib/roles/inProgress';
import { C } from '@/theme';

const ICON: Record<Exclude<TodoKind, 'unfinished'>, AppIconName> = {
  retakes: 'camera-reverse-outline',
  forms: 'assessment-list',
  unlabeled: 'pricetag-outline',
  revisit: 'calendar-outline',
};
const UNFINISHED: Record<InProgressKind, AppIconName> = {
  capture_draft: 'camera-outline',
  evaluation_draft: 'assessment-list',
  label_draft: 'pricetag-outline',
  open_visit: 'time-outline',
};

/** Khối "Làm trước": báo cáo bất thường và máy báo lỗi. Cả khối là vùng chạm, không có nút riêng để không tranh nút quét. */
export function DoctorAlert({ alerts }: { alerts: NonNullable<DoctorTodo['alerts']> }) {
  const device = !alerts.reports && !alerts.held;
  return (
    <LeadBlock
      tone={device ? 'danger' : 'attention'}
      icon={device ? 'plasma-device' : 'warning-outline'}
      eyebrow="Làm trước"
      title={alerts.title}
      testID={device ? 'may-bao-loi' : 'canh-bao-bao-cao'}
      onPress={() => router.push(alerts.href as never)}
    />
  );
}

/** Số việc hiện sẵn trong một nhóm. */
const FIRST = 3;
/** Giờ nếu là hôm nay, không thì ngày. Luôn nằm bên phải tên dòng. */
const when = (at: string, today: string) => {
  const label = activityLabel(activityStamp(at), today);
  return label.text || label.full;
};

/** Nhóm nhiều việc: hiện vài việc đầu, còn lại mở tại chỗ. `keep` là số việc đầu danh sách không được ẩn. */
export function TodoGroup<T>({
  items,
  keep = 0,
  children,
}: {
  items: T[];
  keep?: number;
  children: (shown: T[]) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, Math.max(FIRST, keep));
  return (
    <>
      {children(shown)}
      {items.length > shown.length && (
        <TextLink label={`Xem thêm ${items.length - shown.length} việc`} onPress={() => setAll(true)} />
      )}
    </>
  );
}

const ALERT: Record<AlertRow['kind'], { icon: AppIconName; tone: 'red' | 'amber' }> = {
  fault: { icon: 'plasma-device', tone: 'red' },
  device_report: { icon: 'plasma-device', tone: 'amber' },
  symptom: { icon: 'chatbubble-ellipses-outline', tone: 'amber' },
  held: { icon: 'time-outline', tone: 'amber' },
};

/** Từng việc trong "Làm trước": vị trí vết hoặc mã máy, ảnh vết ở đầu dòng, thời điểm bên phải, việc rồi giới và tuổi ở dòng phụ. */
export function DoctorAlertRows({ rows }: { rows: AlertRow[] }) {
  const today = useActivityDay();
  return (
    <TodoGroup items={rows} keep={rows.filter((r) => r.always).length}>
      {(shown) => (
        <FlatRows testID="lam-truoc">
          {shown.map((r) => (
            <FlatRow
              key={r.key}
              testID={r.key}
              title={r.title}
              media={<WoundThumb woundId={r.woundId} icon={ALERT[r.kind].icon} color={C[ALERT[r.kind].tone]} />}
              sub={r.sub}
              value={when(r.at, today)}
              onPress={() => router.push(r.href as never)}
            />
          ))}
        </FlatRows>
      )}
    </TodoGroup>
  );
}

/** Dòng việc: việc chưa hoàn tất ghi vết, hồ sơ và bước đang dừng; nhóm nhiều mục ghi số lượng. */
export function DoctorTodoRows({
  rows,
  onGroup,
}: {
  rows: TodoRow[];
  onGroup?: (group: 'chup-lai' | 'chua-nhan') => void;
}) {
  const today = useActivityDay();
  return (
    <FlatRows testID="viec-can-lam">
      {rows.map(({ key, kind, title, count, href, item }) => {
        // Đang ở "Việc cần làm" thì mở bảng của nhóm ngay tại chỗ, không mở thêm chính màn này.
        const open = () =>
          onGroup && href.pathname === '/notifications'
            ? onGroup(key as 'chup-lai' | 'chua-nhan')
            : router.navigate(href as never);
        if (kind === 'unfinished' && item)
          return (
            <FlatRow
              key={key}
              testID={`dang-lam-${key}`}
              media={<WoundThumb woundId={item.href.params.woundId} icon={UNFINISHED[item.kind]} />}
              title={item.detail}
              value={when(item.at, today)}
              sub={`${[title, item.step].filter(Boolean).join(' · ')}\n${item.identity}`}
              accessibilityLabel={[title, item.context, item.step, 'Chạm để làm tiếp'].filter(Boolean).join('. ')}
              onPress={() => router.push(href as never)}
            />
          );
        return (
          <FlatRow
            key={key}
            testID={`nhom-${key}`}
            icon={ICON[kind as keyof typeof ICON]}
            title={title}
            value={String(count)}
            accessibilityLabel={`${title} (${count})`}
            onPress={open}
          />
        );
      })}
    </FlatRows>
  );
}
