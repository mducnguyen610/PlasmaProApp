import { useState } from 'react';
import { space } from '@/theme';

import { Button, Card, Disclosure, Field } from '@/components/base/ui';
import { success } from '@/lib/dialog';
import { serverClient } from '@/lib/server/serverApi';

/** Đổi mật khẩu của tài khoản máy chủ đang đăng nhập. */
export function ChangePassword({ busy, run }: { busy: boolean; run: (work: () => Promise<void>) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const clear = () => { setCurrent(''); setNext(''); setRepeat(''); setError(''); };

  const save = () => run(async () => {
    // Báo lỗi ngay tại ô: thông báo chung của màn nằm ở đầu trang, có thể đã cuộn khuất.
    try { await serverClient.changePassword(current, next); } catch (e) { setError(e instanceof Error ? e.message : String(e)); return; }
    clear();
    setOpen(false);
    success('Đã đổi mật khẩu', 'Các máy khác đang dùng tài khoản này đã bị đăng xuất.');
  });

  return (
    <Card flat style={{ gap: space.m }}>
      <Disclosure title="Đổi mật khẩu" icon="key-outline" testID="doi-mat-khau" open={open} onToggle={(o) => { setOpen(o); clear(); }}>
        <Field label="Mật khẩu hiện tại" value={current} onChangeText={(v) => { setCurrent(v); setError(''); }} secureTextEntry error={error || null} />
        <Field label="Mật khẩu mới" hint="Ít nhất 8 ký tự" value={next} onChangeText={setNext} secureTextEntry />
        <Field label="Nhập lại mật khẩu mới" value={repeat} onChangeText={setRepeat} secureTextEntry error={repeat && repeat !== next ? 'Chưa giống mật khẩu mới.' : null} />
        <Button label="Lưu mật khẩu mới" icon="save-outline" disabled={busy || !current || next.length < 8 || next !== repeat} onPress={save} />
      </Disclosure>
    </Card>
  );
}
