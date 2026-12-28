import { useCallback, useEffect, useState } from 'react';
import { space } from '@/theme';

import { ActivationCode } from '@/components/patient/ActivationCode';
import { AdminLog, BackupStatus } from '@/components/server/AdminLog';
import { Button, Card, Chip, Disclosure, Field, InfoRow } from '@/components/base/ui';
import { vnTimestamp } from '@/lib/capture/captureRecord';
import { confirmDanger } from '@/lib/dialog';
import { fmtDateTime } from '@/lib/format';
import { serverClient } from '@/lib/server/serverApi';
import type { Activation } from '@/lib/store';

interface Account { id: string; role: 'doctor' | 'patient' | 'admin'; name: string; username: string; locked: boolean; activated: boolean; lockedUntil: string | null }
const ROLE = { doctor: 'Bác sĩ', patient: 'Bệnh nhân', admin: 'Quản trị viên' };

/** Quản trị trên máy chủ: tạo tài khoản bác sĩ, cấp mã khi chưa kích hoạt hoặc quên mật khẩu, khóa và mở khóa. */
export function AdminAccounts({ userId, username: myName, busy, run, plainText }: {
  userId: string; username: string; busy: boolean; run: (work: () => Promise<void>) => Promise<void>; plainText: object;
}) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [issued, setIssued] = useState<Activation | null>(null);
  // Mã của tài khoản vừa tạo hiện ngay dưới ô nhập; mã cấp lại hiện trong thẻ của tài khoản đó.
  const [fresh, setFresh] = useState(false);

  const list = useCallback(async () => setAccounts(await serverClient.request('/accounts')), []);
  useEffect(() => { void run(list); }, [run, list, myName]);

  const create = () => run(async () => {
    setIssued(await serverClient.request('/accounts', 'POST', { name, username }));
    setFresh(true);
    setName('');
    setUsername('');
    await list();
  });
  const reissue = (id: string) => run(async () => {
    setIssued(await serverClient.request(`/accounts/${id}/activation`, 'POST'));
    setFresh(false);
  });
  const setLocked = (a: Account, locked: boolean) => run(async () => {
    await serverClient.request(`/accounts/${a.id}`, 'PATCH', { locked });
    await list();
  });

  return (
    <>
      <BackupStatus />
      <AdminLog />
      <Card flat style={{ gap: space.m }}>
        <Disclosure title="Thêm tài khoản bác sĩ" icon="person-add-outline">
          <Field label="Họ tên" value={name} onChangeText={setName} maxLength={100} />
          <Field label="Tên đăng nhập" hint="3 đến 50 ký tự: chữ không dấu, số, dấu chấm, gạch" value={username} onChangeText={setUsername} {...plainText} />
          <Button label="Tạo tài khoản" icon="add" disabled={busy || !name.trim() || !username.trim()} onPress={create} />
        </Disclosure>
        {issued && fresh ? <ActivationCode activation={issued} /> : null}
      </Card>
      {accounts.map((a) => (
        <Card flat key={a.id} style={{ gap: space.s }} testID={`tai-khoan-may-chu-${a.username}`}>
          <InfoRow label={ROLE[a.role]} value={a.name} />
          <InfoRow label="Tên đăng nhập" value={a.username} />
          {a.locked ? <Chip label="Đã khóa" tone="red" /> : !a.activated ? <Chip label="Chưa kích hoạt" tone="amber" /> : null}
          {!a.locked && a.lockedUntil ? <>
            <Chip label={`Tạm khóa tới ${fmtDateTime(vnTimestamp(Date.parse(a.lockedUntil)))}`} tone="amber" icon="time-outline" />
            <Button label="Bỏ tạm khóa" variant="secondary" icon="lock-open-outline" disabled={busy} onPress={() => void setLocked(a, false)} />
          </> : null}
          {issued && !fresh && issued.username === a.username ? <ActivationCode activation={issued} /> : null}
          {a.role === 'doctor' && !a.locked && <Button label={a.activated ? 'Đặt lại mật khẩu' : 'Cấp lại mã'} variant="secondary" icon="key-outline" disabled={busy}
            onPress={() => (a.activated ? confirmDanger('Đặt lại mật khẩu?', `Chỉ cấp khi đúng chủ tài khoản ${a.username} yêu cầu. Việc cấp mã được ghi nhật ký. Mật khẩu cũ mất hiệu lực khi mã được dùng.`, () => void reissue(a.id), 'Cấp mã') : void reissue(a.id))} />}
          {a.id !== userId && <Button label={a.locked ? 'Mở khóa' : 'Khóa tài khoản'} variant="ghost" icon={a.locked ? 'lock-open-outline' : 'lock-closed-outline'} disabled={busy}
            onPress={() => (a.locked ? void setLocked(a, false) : confirmDanger('Khóa tài khoản?', `${a.username} bị đăng xuất ngay và không đăng nhập được cho tới khi mở khóa.`, () => void setLocked(a, true), 'Khóa'))} />}
        </Card>
      ))}
    </>
  );
}
