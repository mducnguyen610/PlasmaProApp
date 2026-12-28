import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { NoAccess, useCanManage } from '@/components/roles/Guard';
import { Button, Card, Field, Header, Muted, Screen, SectionTitle } from '@/components/base/ui';
import { useLookups, useStore } from '@/lib/store';
import type { Patient } from '@/lib/types';

export default function PatientInfo() {
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const { recordDemographics, server, createServerPatient } = useStore();
  const p = useLookups().patient(id);
  const allowed = useCanManage(p);
  const prev = p?.demographics?.at(-1);
  const [age, setAge] = useState(prev ? String(prev.age) : '');
  const [sex, setSex] = useState<NonNullable<Patient['demographics']>[number]['sex'] | undefined>(prev?.sex);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Không có id: tạo hồ sơ mới trên máy chủ. Hồ sơ trên máy tạo bằng quét mã.
  const creating = !id && !!server;
  if (!creating && (!p || p.identity !== 'code_only' || !allowed || p.archivedAt)) return <NoAccess />;
  const valid = /^\d{1,3}$/.test(age) && Number(age) <= 130;
  const save = async () => {
    if (!sex || !valid || busy) return;
    setBusy(true);
    try {
      if (!id) {
        const made = await createServerPatient(Number(age), sex);
        router.replace({ pathname: '/patients/[id]', params: { id: made } });
        return;
      }
      await recordDemographics(id, Number(age), sex);
      if (from === 'capture') router.replace({ pathname: '/patients/[id]', params: { id, chup: '1' } });
      else if (from === 'edit') router.back();
      else router.replace({ pathname: '/patients/[id]', params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa lưu được thông tin.');
      setBusy(false);
    }
  };
  return (
    <Screen
      header={<Header back title={creating ? 'Thêm hồ sơ' : 'Thông tin bệnh nhân'} identity={p && { patient: p }} />}
      footer={
        <Button
          loading={busy}
          disabled={!valid || !sex}
          label={creating ? 'Tạo hồ sơ' : from === 'edit' ? 'Lưu' : 'Tiếp tục'}
          onPress={() => void save()}
        />
      }
    >
      <Card flat>
        <SectionTitle>Giới tính</SectionTitle>
        {(['Nam', 'Nữ', 'Chưa rõ'] as const).map((v) => (
          <Button key={v} label={v} variant={sex === v ? 'primary' : 'secondary'} onPress={() => setSex(v)} />
        ))}
        <Field
          label="Tuổi khi khám"
          keyboardType="number-pad"
          maxLength={3}
          value={age}
          onChangeText={setAge}
          error={age && !valid ? 'Nhập số tuổi từ 0 đến 130.' : undefined}
        />
        {error ? <Muted>{error}</Muted> : null}
      </Card>
    </Screen>
  );
}
