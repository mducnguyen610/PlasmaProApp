import { useCallback, useEffect, useState } from 'react';

import { ActivationCode } from '@/components/ActivationCode';
import { Button, Card, Chip, Disclosure, Field, InfoRow } from '@/components/ui';
import { confirmDanger } from '@/lib/dialog';
import { serverClient } from '@/lib/serverApi';
import type { Activation } from '@/lib/store';

interface Account { id: string; role: 'doctor' | 'patient' | 'admin'; name: string; username: string; locked: boolean; activated: boolean }
const ROLE = { doctor: 'Bác sĩ', patient: 'Bệnh nhân', admin: 'Quản trị' };

/** Quản trị trên máy chủ: tạo tài khoản bác sĩ, cấp lại mã khi chưa kích hoạt, khóa và mở khóa. */
export function AdminAccounts({ userId, username: myName, busy, run, plainText }: {
  userId: string; username: string; busy: boolean; run: (work: () => Promise<void>) => Promise<void>; plainText: object;
}) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [issued, setIssued] = useState<Activation | null>(null);

  const list = useCallback(async () => setAccounts(await serverClient.request('/accounts')), []);
  useEffect(() => { void run(list); }, [run, list, myName]);

  const create = () => run(async () => {
    setIssued(await serverClient.request('/accounts', 'POST', { name, username }));
    setName('');
    setUsername('');
    await list();
  });
  const reissue = (id: string) => run(async () => {
    setIssued(await serverClient.request(`/accounts/${id}/activation`, 'POST'));
  });
  const lock = (a: Account) => run(async () => {
    await serverClient.request(`/accounts/${a.id}`, 'PATCH', { locked: !a.locked });
    await list();
  });

  return (
    <>
      <Card style={{ gap: 12 }}>
        <Disclosure title="Thêm tài khoản bác sĩ" icon="person-add-outline">
          <Field label="Họ tên" value={name} onChangeText={setName} maxLength={100} />
          <Field label="Tên đăng nhập" hint="3 đến 50 ký tự: chữ không dấu, số, dấu chấm, gạch" value={username} onChangeText={setUsername} {...plainText} />
          <Button label="Tạo tài khoản" icon="add" disabled={busy || !name.trim() || !username.trim()} onPress={create} />
        </Disclosure>
        {issued ? <ActivationCode activation={issued} /> : null}
      </Card>
      {accounts.map((a) => (
        <Card key={a.id} style={{ gap: 8 }} testID={`tai-khoan-may-chu-${a.username}`}>
          <InfoRow label={ROLE[a.role]} value={a.name} />
          <InfoRow label="Tên đăng nhập" value={a.username} />
          {a.locked ? <Chip label="Đã khóa" tone="red" /> : !a.activated ? <Chip label="Chưa kích hoạt" tone="amber" /> : null}
          {a.role === 'doctor' && !a.activated && !a.locked && <Button label="Cấp lại mã" variant="secondary" icon="key-outline" disabled={busy} onPress={() => reissue(a.id)} />}
          {a.id !== userId && <Button label={a.locked ? 'Mở khóa' : 'Khóa tài khoản'} variant="ghost" icon={a.locked ? 'lock-open-outline' : 'lock-closed-outline'} disabled={busy}
            onPress={() => (a.locked ? void lock(a) : confirmDanger('Khóa tài khoản?', `${a.username} bị đăng xuất ngay và không đăng nhập được cho tới khi mở khóa.`, () => void lock(a), 'Khóa'))} />}
        </Card>
      ))}
    </>
  );
}
