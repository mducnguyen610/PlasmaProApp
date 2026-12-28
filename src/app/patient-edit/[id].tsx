import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { space } from '@/theme';

import { NoAccess, useCanView } from '@/components/roles/Guard';
import { useDiscardGuard } from '@/components/base/useDiscardGuard';
import { Section, Button, Card, Field, Header, InfoRow, Muted, Notice, Screen } from '@/components/base/ui';
import { localDay } from '@/lib/plan/course';
import { confirm, success } from '@/lib/dialog';
import { maskDateInput } from '@/lib/format';
import { isoToVn, patientFormDirty, validatePatientEdit, type PatientFormErrors } from '@/lib/patient/patientIdentity';
import { useLookups, useStore } from '@/lib/store';

// B04a – Chỉnh sửa hồ sơ (bác sĩ phụ trách): họ tên, ngày sinh (Giai đoạn B, XN-11), số điện thoại. Giới tính và bác sĩ phụ trách chỉ xem.
// Lưu gọi updatePatient (cùng hàm với đồng ý nghiên cứu); quyền và kiểm tra nằm ở store, màn này chỉ hiện lỗi theo ô.
export default function PatientEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me, updatePatient } = useStore();
  const { patient, account } = useLookups();
  const p = patient(id);
  const canView = useCanView(p);
  const [name, setName] = useState(p?.name ?? '');
  // Hồ sơ cũ chỉ có năm sinh: ô trống, bác sĩ phải nhập ngày đầy đủ; không tự đặt ngày.
  const [birthDate, setBirthDate] = useState(isoToVn(p?.birthDate));
  const [phone, setPhone] = useState(p?.phone ?? '');
  const [errors, setErrors] = useState<PatientFormErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const dirty = !!p && patientFormDirty({ name, birthDate, phone }, p);
  const allowLeave = useDiscardGuard(dirty && !busy);
  // Mở thẳng bằng đường dẫn (không có màn trước) thì về màn gốc thay vì không đi đâu.
  const leave = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/patients/[id]', params: { id: id ?? '' } });

  if (!p) return <NoAccess notFound />;
  // Giai đoạn B (CN1 H8, H9): chỉ bác sĩ phụ trách sửa; bác sĩ khác xem hồ sơ nhưng không vào được màn sửa.
  if (!canView || me?.role !== 'doctor' || p.doctorId !== me.id) return <NoAccess />;
  if (p.archivedAt) {
    return (
      <Screen header={<Header back title="Sửa hồ sơ" identity={{ patient: p }} />}>
        <Notice tone="gray" icon="archive-outline">
          Hồ sơ đã lưu trữ, chỉ xem được. Hãy khôi phục hồ sơ trước khi sửa.
        </Notice>
        <Button label="Quay lại hồ sơ" variant="secondary" onPress={() => leave()} />
      </Screen>
    );
  }

  const save = async (force = false) => {
    // Chặn chạm đúp: ref đổi ngay, trạng thái busy chỉ đổi ở lần vẽ sau.
    if (saving.current) return;
    const { errors: errs, warnings } = validatePatientEdit({ name, birthDate, phone }, p, data.patients, localDay());
    setErrors(errs);
    setFailure(null);
    if (Object.keys(errs).length) return;
    // CN1 H3: chỉ trùng số điện thoại thì hỏi lại, vẫn cho lưu.
    if (warnings.phone && !force) {
      confirm(
        `Lưu số này vào hồ sơ đang mở?`,
        warnings.phone,
        () => {
          void save(true);
        },
        'Vẫn lưu',
        'Sửa lại',
      );
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      const iso = birthDate.trim().split('/').reverse().join('-');
      await updatePatient(p.id, { name, birthDate: iso, phone: phone.trim() });
      allowLeave();
      success('Đã lưu hồ sơ', `Thông tin hồ sơ đã được cập nhật. Vết thương và lịch sử điều trị giữ nguyên.`);
      leave();
    } catch (e) {
      // Lưu lỗi: dữ liệu đã lưu không đổi, nội dung đang nhập giữ nguyên để sửa rồi lưu lại.
      setFailure(e instanceof Error ? e.message : String(e));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  // Ô sửa và phần chỉ xem tách thành hai nhóm có tiêu đề; năm sinh và số điện thoại một hàng khi đủ rộng; lỗi lưu nằm ngay trên nút.
  return (
    <Screen
      header={<Header back title="Sửa hồ sơ" identity={{ patient: p }} />}
      footer={
        <View style={{ gap: space.s }}>
          {failure && <Notice tone="red" icon="alert-circle-outline">{`Chưa lưu được: ${failure}`}</Notice>}
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button style={{ flex: 1 }} label="Hủy" variant="secondary" disabled={busy} onPress={() => leave()} />
            <Button
              style={{ flex: 1 }}
              label="Lưu"
              icon="save-outline"
              loading={busy}
              disabled={!dirty}
              onPress={() => save()}
            />
          </View>
        </View>
      }
    >
      <Section title="Thông tin sửa được">
        <Card flat style={{ gap: space.m }}>
          <Field
            label="Họ và tên"
            value={name}
            onChangeText={(v) => {
              setName(v);
              setErrors((x) => ({ ...x, name: undefined }));
            }}
            error={errors.name}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
            <View style={{ flexGrow: 1, flexBasis: 200 }}>
              <Field
                label="Ngày sinh"
                value={birthDate}
                onChangeText={(v) => {
                  setBirthDate(maskDateInput(v));
                  setErrors((x) => ({ ...x, birthDate: undefined }));
                }}
                keyboardType="number-pad"
                maxLength={10}
                placeholder="dd/mm/yyyy"
                error={errors.birthDate}
                hint={p.birthDate ? undefined : `Hồ sơ cũ chỉ có năm sinh ${p.birthYear}. Nhập ngày sinh đầy đủ.`}
              />
            </View>
            <View style={{ flexGrow: 2, flexBasis: 220 }}>
              <Field
                label="Số điện thoại"
                value={phone}
                onChangeText={(v) => {
                  setPhone(v);
                  setErrors((x) => ({ ...x, phone: undefined }));
                }}
                keyboardType="phone-pad"
                error={errors.phone}
                hint="10 số bắt đầu bằng 0, hoặc +84 và 9 số"
              />
            </View>
          </View>
        </Card>
      </Section>
      <Section title="Không đổi được ở đây">
        <Card flat>
          <InfoRow label="Giới tính" value={p.sex} />
          <InfoRow label="Bác sĩ phụ trách" value={account(p.doctorId)?.name ?? '—'} />
          <Muted>Quản trị viên là người đổi bác sĩ phụ trách.</Muted>
        </Card>
      </Section>
    </Screen>
  );
}
