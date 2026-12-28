import { useState } from 'react';
import { View } from 'react-native';
import { space } from '@/theme';

import { ActivationCode } from '@/components/patient/ActivationCode';
import { Button, Notice } from '@/components/base/ui';
import { confirmDanger } from '@/lib/dialog';
import { serverClient } from '@/lib/server/serverApi';
import type { Activation } from '@/lib/store';

/** Bác sĩ phụ trách cấp tên đăng nhập và mã cho bệnh nhân. Cấp lại cũng là cách đặt lại mật khẩu khi bệnh nhân quên. */
export function PatientLoginCode({ patientId }: { patientId: string }) {
  const [activation, setActivation] = useState<Activation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const issue = async () => {
    setBusy(true);
    setError('');
    try { setActivation(await serverClient.request(`/patients/${patientId}/activation`, 'POST')); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <View style={{ gap: space.s }}>
      {error ? <Notice tone="red">{error}</Notice> : null}
      {activation ? <ActivationCode activation={activation} /> : null}
      <Button label="Cấp mã đăng nhập cho bệnh nhân" variant="secondary" icon="key-outline" loading={busy}
        onPress={() => confirmDanger('Cấp mã đăng nhập?', 'Mã cũ hết hiệu lực. Nếu bệnh nhân đã có mật khẩu, họ đặt mật khẩu mới bằng mã này.', () => void issue(), 'Cấp mã')} />
    </View>
  );
}
