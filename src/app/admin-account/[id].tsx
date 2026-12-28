import { confirm, confirmDanger, notify, success } from '@/lib/dialog';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { NoAccess } from '@/components/roles/Guard';
import { MoreMenu, type MenuItem } from '@/components/base/MoreMenu';
import { Button, Card, Chip, Disclosure, Header, InfoRow, Muted, Screen, Section } from '@/components/base/ui';
import { ACCOUNT_STATUS, accountDisplayName, accountStatus, ROLE_LABEL, ROLE_PERMISSIONS } from '@/lib/roles/adminView';
import { useStore } from '@/lib/store';
import type { Account } from '@/lib/types';
import { space } from '@/theme';

// Q01b Chi tiết tài khoản (Stage 6): tác vụ toàn màn, mở từ danh sách Q01. Phần trên chỉ xem (thông tin, trạng thái, quyền);
// phần "Thao tác" là các thao tác cũ của Q01; tất cả đều hỏi xác nhận (Đợt 8 chỉ hỏi khi khóa và cấp quyền). Không có thao tác đổi vai trò, sửa tên hay tạo tài khoản vì kho dữ liệu chưa hỗ trợ.
export default function AdminAccountDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me, updateAccount } = useStore();
  if (!me || me.role !== 'admin') return <NoAccess />;
  const a = data.accounts.find((x) => x.id === id);
  if (!a) return <NoAccess notFound />;

  const name = accountDisplayName(data, a);
  const st = ACCOUNT_STATUS[accountStatus(a)];
  const isMe = a.id === me.id;
  const managed = a.role === 'doctor' ? data.patients.filter((p) => p.doctorId === a.id).length : 0;
  const research = (a.role === 'doctor' || a.role === 'admin') && !a.pendingApproval;
  const deptName = a.departmentCode
    ? ((data.departments ?? []).find((x) => x.code === a.departmentCode)?.name ?? a.departmentCode)
    : null;
  const run = async (patch: Partial<Account>, message: string) => {
    try {
      await updateAccount(a.id, patch);
    } catch (e) {
      notify('Chưa lưu được', e instanceof Error ? e.message : String(e));
      return;
    }
    success(message);
  };

  const lock = () =>
    confirmDanger(
      `Khóa tài khoản ${a.name}?`,
      `${a.name} sẽ không đăng nhập được.${managed ? `\nTài khoản này đang phụ trách ${managed} bệnh nhân. Hãy phân công bác sĩ khác nếu cần.` : ''}`,
      () => run({ locked: true }, 'Đã khóa tài khoản'),
      'Khóa tài khoản',
    );
  // Người dùng chốt 14/11/2026: duyệt, mở khóa, thu quyền cũng hỏi xác nhận như khóa và cấp quyền.
  const approve = () =>
    confirm(
      `Duyệt tài khoản ${a.name}?`,
      `${a.name} sẽ đăng nhập được với vai trò ${ROLE_LABEL[a.role].toLowerCase()}.`,
      () => run({ pendingApproval: false, locked: false }, 'Đã duyệt tài khoản'),
      'Duyệt tài khoản',
    );
  const unlock = () =>
    confirm(
      `Mở khóa tài khoản ${a.name}?`,
      `${a.name} sẽ đăng nhập lại được.`,
      () => run({ locked: false }, 'Đã mở khóa tài khoản'),
      'Mở khóa',
    );
  const revoke = () =>
    confirmDanger(
      `Thu quyền xuất dữ liệu của ${a.name}?`,
      `Tài khoản này sẽ không tải được bộ dữ liệu nghiên cứu nữa. Tệp đã tải trước đó không thu hồi được.`,
      () => run({ researchAccess: false }, 'Đã thu quyền xuất dữ liệu'),
      'Thu quyền',
    );
  const grant = () =>
    confirmDanger(
      `Cấp quyền xuất dữ liệu cho ${a.name}?`,
      `Tài khoản này sẽ tải được ảnh vết thương và diện tích của các bệnh nhân đã đồng ý nghiên cứu.`,
      () => run({ researchAccess: true }, 'Đã cấp quyền xuất dữ liệu'),
      'Cấp quyền',
    );

  // Đầu màn chỉ nêu tên một lần; thẻ đầu là vai trò, trạng thái và thông tin đăng nhập. Duyệt là việc chính nên nằm ở chân màn;
  // khóa tài khoản và quyền xuất dữ liệu là thao tác ít dùng, tác động lớn nên nằm trong menu ba chấm, vẫn hỏi xác nhận.
  const actions: MenuItem[] = [
    ...(research
      ? [
          a.researchAccess
            ? {
                label: 'Thu quyền xuất dữ liệu',
                icon: 'remove-circle-outline' as const,
                testID: 'thu-quyen',
                onPress: revoke,
              }
            : { label: 'Cấp quyền xuất dữ liệu', icon: 'key-outline' as const, testID: 'cap-quyen', onPress: grant },
        ]
      : []),
    ...(isMe
      ? []
      : [
          a.locked
            ? { label: 'Mở khóa tài khoản', icon: 'lock-open-outline' as const, testID: 'mo-khoa', onPress: unlock }
            : {
                label: 'Khóa tài khoản',
                icon: 'lock-closed-outline' as const,
                testID: 'khoa-tai-khoan',
                danger: true,
                onPress: lock,
              },
        ]),
  ];
  return (
    <Screen
      header={
        <Header
          back
          help="accounts"
          title={name}
          subtitle={ROLE_LABEL[a.role]}
          rightInline
          right={
            <MoreMenu title="Tài khoản" label="Thao tác khác với tài khoản" testID="menu-tai-khoan" items={actions} />
          }
        />
      }
      footer={
        a.pendingApproval ? (
          <Button label="Duyệt tài khoản" icon="checkmark-circle-outline" onPress={approve} />
        ) : undefined
      }
    >
      <Section title="Thông tin tài khoản">
        <Card testID="thong-tin-tai-khoan">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
            <Chip label={st.label} tone={st.tone} />
            {isMe && <Chip label="Đang đăng nhập" tone="gray" />}
          </View>
          <InfoRow label="Tên đăng nhập" value={`@${a.username}`} />
          {a.title ? <InfoRow label="Chức danh" value={a.title} /> : null}
          {a.role === 'doctor' && <InfoRow label="Khoa" value={deptName ?? 'Chưa gắn khoa'} />}
          {a.role === 'doctor' && <InfoRow label="Bệnh nhân phụ trách" value={String(managed)} />}
          {a.role === 'patient' && <Muted>Chỉ hiện mã hồ sơ, không hiện họ tên và dữ liệu lâm sàng.</Muted>}
          {isMe && <Muted>Tài khoản đang đăng nhập không khóa được.</Muted>}
        </Card>
      </Section>

      <Section title="Quyền">
        <Card>
          {research ? (
            <InfoRow
              label="Xuất dữ liệu nghiên cứu"
              value={
                <Chip label={a.researchAccess ? 'Được cấp' : 'Chưa cấp'} tone={a.researchAccess ? 'green' : 'gray'} />
              }
            />
          ) : (
            <Muted>
              {a.role === 'patient'
                ? 'Bệnh nhân không có quyền xuất dữ liệu.'
                : 'Hãy duyệt tài khoản trước khi cấp quyền xuất dữ liệu.'}
            </Muted>
          )}
          <Disclosure title={`Quyền của vai trò ${ROLE_LABEL[a.role].toLowerCase()}`}>
            {ROLE_PERMISSIONS[a.role].map((line) => (
              <Muted key={line}>{`• ${line}`}</Muted>
            ))}
            <Muted>Vai trò của tài khoản này không đổi được.</Muted>
          </Disclosure>
        </Card>
      </Section>
    </Screen>
  );
}
