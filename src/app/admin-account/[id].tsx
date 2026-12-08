import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';

import { NoAccess } from '@/components/Guard';
import { Button, Card, Chip, Disclosure, Header, InfoRow, Muted, Notice, PatientAvatar, Screen, SectionTitle } from '@/components/ui';
import { ACCOUNT_STATUS, accountDisplayName, accountStatus, ROLE_LABEL, ROLE_PERMISSIONS } from '@/lib/adminView';
import { confirm, notify } from '@/lib/dialog';
import { useStore } from '@/lib/store';
import type { Account } from '@/lib/types';
import { C, T } from '@/theme';

// Q01b Chi tiết tài khoản (Stage 6): tác vụ toàn màn, mở từ danh sách Q01. Phần trên chỉ xem (thông tin, trạng thái, quyền);
// phần "Thao tác" là các thao tác cũ của Q01; tất cả đều hỏi xác nhận (Đợt 8 chỉ hỏi khi khóa và cấp quyền). Không có thao tác đổi vai trò, sửa tên hay tạo tài khoản vì kho dữ liệu chưa hỗ trợ.
export default function AdminAccountDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me, updateAccount } = useStore();
  const [done, setDone] = useState<string | null>(null);
  if (!me || me.role !== 'admin') return <NoAccess />;
  const a = data.accounts.find((x) => x.id === id);
  if (!a) return <NoAccess notFound />;

  const name = accountDisplayName(data, a);
  const st = ACCOUNT_STATUS[accountStatus(a)];
  const isMe = a.id === me.id;
  const managed = a.role === 'doctor' ? data.patients.filter((p) => p.doctorId === a.id).length : 0;
  const research = (a.role === 'doctor' || a.role === 'admin') && !a.pendingApproval;
  // 08/12/2026 (mẫu theo khoa): khoa của bác sĩ và quyền sửa mẫu dùng chung (tách khỏi quyền dùng mẫu, có sẵn cho bác sĩ cùng khoa).
  const deptName = a.departmentCode ? (data.departments ?? []).find((x) => x.code === a.departmentCode)?.name ?? a.departmentCode : null;
  const run = async (patch: Partial<Account>, message: string) => {
    try {
      await updateAccount(a.id, patch);
    } catch (e) {
      notify('Chưa lưu được', e instanceof Error ? e.message : String(e));
      return;
    }
    setDone(message);
  };

  const lock = () => confirm(
    `Khóa tài khoản ${a.name}?`,
    `${a.name} sẽ không đăng nhập được.${managed ? ` Tài khoản đang phụ trách ${managed} bệnh nhân; hãy phân công bác sĩ khác nếu cần.` : ''}`,
    () => run({ locked: true }, 'Đã khóa tài khoản.'),
    'Khóa tài khoản',
  );
  // Người dùng chốt 14/11/2026: duyệt, mở khóa, thu quyền cũng hỏi xác nhận như khóa và cấp quyền.
  const approve = () => confirm(
    `Duyệt tài khoản ${a.name}?`,
    `${a.name} (${ROLE_LABEL[a.role].toLowerCase()}) sẽ đăng nhập và dùng được ứng dụng.`,
    () => run({ pendingApproval: false, locked: false }, 'Đã duyệt tài khoản.'),
    'Duyệt tài khoản',
  );
  const unlock = () => confirm(
    `Mở khóa tài khoản ${a.name}?`,
    `${a.name} sẽ đăng nhập lại được.`,
    () => run({ locked: false }, 'Đã mở khóa tài khoản.'),
    'Mở khóa',
  );
  const revoke = () => confirm(
    `Thu quyền xuất dữ liệu của ${a.name}?`,
    `${a.name} sẽ không tải được bộ dữ liệu nghiên cứu nữa. Tệp đã tải trước đó không bị thu hồi.`,
    () => run({ researchAccess: false }, 'Đã thu quyền xuất dữ liệu nghiên cứu.'),
    'Thu quyền',
  );
  const grant = () => confirm(
    `Cấp quyền xuất dữ liệu cho ${a.name}?`,
    `${a.name} sẽ tải được ảnh vết thương và diện tích của các bệnh nhân đã đồng ý nghiên cứu.`,
    () => run({ researchAccess: true }, 'Đã cấp quyền xuất dữ liệu nghiên cứu.'),
    'Cấp quyền',
  );

  // Stage 9A (bố cục riêng Q01b): đầu màn là thẻ nhận diện (chữ cái đầu, tên, @tên đăng nhập, trạng thái); tài khoản chờ duyệt có nút
  // Duyệt ngay trong thẻ này (việc chính). Cấp/thu quyền xuất dữ liệu nằm cạnh trạng thái quyền; khóa/mở khóa ở mục cuối riêng.
  // Hộp xác nhận, quyền và quy tắc giữ nguyên.
  return (
    <Screen header={<Header back title={name} />}>
      {done && <Notice tone="green" icon="checkmark-circle-outline">{done}</Notice>}
      <Card hero>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <PatientAvatar name={a.role === 'patient' ? name : a.name} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: T.titleM, fontWeight: '700', color: C.text }}>{name}</Text>
            <Text style={{ color: C.textSoft, fontSize: T.small }}>{ROLE_LABEL[a.role]}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Chip label={st.label} tone={st.tone} />
          {isMe && <Chip label="Đang đăng nhập" tone="gray" />}
        </View>
        <InfoRow label="Tên đăng nhập" value={`@${a.username}`} />
        {a.title ? <InfoRow label="Chức danh" value={a.title} /> : null}
        {a.role === 'doctor' && <InfoRow label="Bệnh nhân phụ trách" value={String(managed)} />}
        {a.role === 'patient' && <Muted>Tài khoản bệnh nhân chỉ hiện mã hồ sơ, không hiện họ tên và dữ liệu lâm sàng.</Muted>}
        {a.pendingApproval && (
          <Button label="Duyệt tài khoản" icon="checkmark-circle-outline" onPress={approve} />
        )}
      </Card>

      <SectionTitle>Quyền</SectionTitle>
      <Card>
        {research ? (
          <>
            <InfoRow label="Xuất dữ liệu nghiên cứu" value={<Chip label={a.researchAccess ? 'Được cấp' : 'Chưa cấp'} tone={a.researchAccess ? 'green' : 'gray'} />} />
            {a.researchAccess ? (
              <Button label="Thu quyền xuất dữ liệu" variant="secondary" icon="remove-circle-outline" onPress={revoke} />
            ) : (
              <Button label="Cấp quyền xuất dữ liệu" variant="secondary" icon="key-outline" onPress={grant} />
            )}
          </>
        ) : (
          <Muted>{a.role === 'patient' ? 'Vai trò bệnh nhân không có quyền xuất dữ liệu.' : 'Duyệt tài khoản trước khi cấp quyền xuất dữ liệu.'}</Muted>
        )}
        {a.role === 'doctor' ? <View testID="quyen-mau-khoa" style={{ gap: 8 }}>
          <InfoRow label="Khoa" value={deptName ?? 'Chưa gắn khoa'} />
          <InfoRow label="Sửa mẫu của khoa" value={<Chip label={a.templateEditor ? 'Được cấp' : 'Chưa cấp'} tone={a.templateEditor ? 'green' : 'gray'} />} />
          {deptName && !a.pendingApproval ? (a.templateEditor
            ? <Button label="Thu quyền sửa mẫu của khoa" variant="secondary" icon="remove-circle-outline" onPress={() => confirm(`Thu quyền sửa mẫu của ${a.name}?`, `${a.name} vẫn dùng được mẫu của ${deptName}, nhưng không tạo, sửa được nữa.`, () => run({ templateEditor: false }, 'Đã thu quyền sửa mẫu của khoa.'), 'Thu quyền')} />
            : <Button label="Cấp quyền sửa mẫu của khoa" variant="secondary" icon="key-outline" onPress={() => confirm(`Cấp quyền sửa mẫu cho ${a.name}?`, `${a.name} sẽ tạo và sửa được mẫu dùng chung của ${deptName}.`, () => run({ templateEditor: true }, 'Đã cấp quyền sửa mẫu của khoa.'), 'Cấp quyền')} />)
            : null}
        </View> : null}
        <Disclosure title={`Quyền của vai trò ${ROLE_LABEL[a.role].toLowerCase()}`}>
          {ROLE_PERMISSIONS[a.role].map((line) => <Muted key={line}>{`• ${line}`}</Muted>)}
          <Muted>Vai trò gắn cố định với tài khoản; ứng dụng không có thao tác đổi vai trò.</Muted>
        </Disclosure>
      </Card>

      <SectionTitle caption="Mọi thao tác ở đây đều hỏi xác nhận trước khi đổi.">Đăng nhập</SectionTitle>
      <Card>
        {isMe ? (
          <Muted>Tài khoản đang đăng nhập, không khóa được.</Muted>
        ) : a.locked ? (
          <Button label="Mở khóa tài khoản" variant="secondary" icon="lock-open-outline" onPress={unlock} />
        ) : (
          <Button label="Khóa tài khoản" variant="danger" icon="lock-closed-outline" onPress={lock} />
        )}
      </Card>
    </Screen>
  );
}
