import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Button, Card, Field, Header, Muted, Screen, SectionTitle } from '@/components/ui';
import { useLookups, useStore } from '@/lib/store';
import type { Patient } from '@/lib/types';

export default function PatientInfo() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const { recordDemographics } = useStore();
  const p = useLookups().patient(id);
  const allowed = useCanManage(p);
  const prev = p?.demographics?.at(-1);
  const [age, setAge] = useState(prev ? String(prev.age) : '');
  const [sex, setSex] = useState<NonNullable<Patient['demographics']>[number]['sex'] | undefined>(prev?.sex);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!p || p.identity !== 'code_only' || !allowed || p.archivedAt) return <NoAccess />;
  const valid = /^\d{1,3}$/.test(age) && Number(age) <= 130;
  const save = async () => {
    if (!sex || !valid || busy) return;
    setBusy(true);
    try {
      await recordDemographics(id, Number(age), sex);
      if (from === 'capture') router.replace({ pathname: '/capture', params: { bn: id } });
      else if (from === 'edit') router.back();
      else router.replace({ pathname: '/patients/[id]', params: { id } });
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa lưu được thông tin.'); setBusy(false); }
  };
  return <Screen header={<Header back title="Thông tin bệnh nhân" identity={{ patient: p.code }} />}
    footer={<Button loading={busy} disabled={!valid || !sex} label={from === 'edit' ? 'Lưu' : 'Tiếp tục'} onPress={() => void save()} />}>
    <Card>
      <SectionTitle>Giới tính</SectionTitle>
      {(['Nam', 'Nữ', 'Chưa rõ'] as const).map(v => <Button key={v} label={v} variant={sex === v ? 'primary' : 'secondary'} onPress={() => setSex(v)} />)}
      <Field label="Tuổi tại lần ghi nhận" keyboardType="number-pad" maxLength={3} value={age} onChangeText={setAge}
        error={age && !valid ? 'Nhập số tuổi từ 0 đến 130.' : undefined} />
      {error ? <Muted>{error}</Muted> : null}
    </Card>
  </Screen>;
}
