import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/base/Text';
import { Button, Card, Disclosure, Muted, Notice, Segmented } from '@/components/base/ui';
import { actionText, backupState, LOG_GROUPS, logTarget, type BackupRun, type LogGroup, type LogRow } from '@/lib/roles/adminLog';
import { vnTimestamp } from '@/lib/capture/captureRecord';
import { fmtDateTime } from '@/lib/format';
import { serverClient } from '@/lib/server/serverApi';
import { C, space, T } from '@/theme';

const at = (iso: string) => fmtDateTime(vnTimestamp(Date.parse(iso)));
const SHOWN = 30;

/** Tải khi mở và khi đổi đường dẫn. Lỗi hiện tại chỗ, không chặn phần quản lý tài khoản. */
function useServerRows<Row>(path: string | null) {
  const [got, setGot] = useState<{ path: string; rows: Row[]; now: number } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!path) return;
    try { const rows = await serverClient.request(path); setGot({ path, rows, now: Date.now() }); setError(''); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, [path]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- đặt trạng thái sau khi máy chủ trả lời
  useEffect(() => { void load(); }, [load]);
  return { got: got?.path === path ? got : null, error, load };
}

/** Bản sao lưu gần nhất. Hỏng hoặc quá hạn thì thành cảnh báo. */
export function BackupStatus() {
  const { got, error } = useServerRows<BackupRun>('/audit/backups');
  if (error) return <Notice>{`Chưa xem được tình trạng sao lưu. ${error}`}</Notice>;
  if (!got) return null;
  const { ok, text } = backupState(got.rows, got.now);
  const last = got.rows.find((r) => r.ok);
  return (
    <View testID="tinh-trang-sao-luu">
      <Notice tone={ok ? 'green' : 'red'} icon={ok ? 'checkmark-circle-outline' : 'alert-circle-outline'}>
        {`${ok ? 'Sao lưu' : 'Cần kiểm tra sao lưu'}: ${text.replace(/\.$/, '')}.${last ? ` Bản tốt gần nhất: ${at(last.at)}.` : ''}`}
      </Notice>
    </View>
  );
}

/** Nhật ký theo nhóm, mới trước. Chỉ có mã hồ sơ, không có nội dung lâm sàng. */
export function AdminLog() {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<LogGroup>('login');
  const { got, error, load } = useServerRows<LogRow>(open ? `/audit?group=${group}` : null);
  return (
    <Card flat>
      <Disclosure title="Nhật ký" icon="list-outline" testID="nhat-ky-may-chu" open={open} onToggle={setOpen}>
        <View style={{ gap: space.m }}>
          <Segmented value={group} options={LOG_GROUPS} onChange={setGroup} />
          {error ? <Notice>{error}</Notice> : !got ? <Muted>Đang tải…</Muted> : !got.rows.length ? <Muted>Chưa có dòng nào.</Muted> : null}
          {got?.rows.slice(0, SHOWN).map((r) => (
            <View key={r.seq} style={{ gap: space.xxs }}>
              <Text style={{ color: r.action === 'login_failed' || r.action === 'login_blocked' ? C.red : C.text, fontWeight: '600', fontSize: T.small }}>{actionText(r.action)}</Text>
              <Muted>{`${at(r.at)} · ${logTarget(r)}`}</Muted>
            </View>
          ))}
          {got && got.rows.length > SHOWN ? <Muted>{`Hiện ${SHOWN} dòng mới nhất.`}</Muted> : null}
          <Button label="Tải lại" variant="ghost" icon="refresh-outline" onPress={() => void load()} />
        </View>
      </Disclosure>
    </Card>
  );
}
