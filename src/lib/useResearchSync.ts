import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { imageSize } from './research';
import { deliverNext, queueFor, type Reply, type Worker } from './researchDelivery';
import type { Account, AppData } from './types';

const deployment = process.env.EXPO_PUBLIC_RESEARCH_SCRIPT_ID ?? '';
const configured = /^[A-Za-z0-9_-]{20,200}$/.test(deployment);
const endpoint = 'https://script.google.com/macros/s/' + deployment + '/exec';
const messages: Record<string, string> = {
  auth: 'Mã kết nối không hợp lệ hoặc đã bị thu hồi.',
  size: 'Ảnh PNG vượt giới hạn 12 MiB. Ảnh gốc vẫn còn trên máy.',
  invalid: 'Kho từ chối ảnh hoặc nhãn. Kiểm tra lại dữ liệu.',
  conflict: 'Gói dữ liệu khác với lần gửi trước. Cần đối chiếu với quản trị viên.',
  setup: 'Quản trị viên cần khởi tạo kho dữ liệu.',
  receipt: 'Chưa nhận đủ xác nhận của kho. Ứng dụng sẽ thử lại.',
  withdraw_pending: 'Đang chờ xác nhận rút phiên bản trước khi gửi ảnh mới.',
  withdrawn: 'Phiên bản này đã được rút khỏi kho.',
};
function message(error: unknown) {
  return (error instanceof Error && messages[error.message]) || 'Chưa kết nối được kho. Kiểm tra mạng và cấu hình.';
}

async function request(actor: string, code: string, body: Record<string, unknown>): Promise<Reply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, actor, code }), signal: controller.signal,
    });
    if (!response.ok) throw new Error('connection');
    const result: Reply = await response.json();
    if (!result?.ok) throw new Error(result?.error ?? 'receipt');
    return result;
  } finally {
    clearTimeout(timer);
  }
}

const prepare: Worker['prepare'] = async photo => {
  if (!photo.uri) throw new Error('invalid');
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const { File } = await import('expo-file-system');
  const context = ImageManipulator.manipulate(photo.uri);
  try {
    const rendered = await context.renderAsync();
    try {
      const saved = await rendered.saveAsync({ format: SaveFormat.PNG, compress: 1 });
      const file = new File(saved.uri);
      try {
        if (file.size > 12 * 1024 * 1024) throw new Error('size');
        const size = imageSize(await file.bytes());
        if (!size) throw new Error('invalid');
        return { png: await file.base64(), ...size };
      } finally {
        if (file.uri !== photo.uri && file.exists) file.delete();
      }
    } finally {
      rendered.release();
    }
  } finally {
    context.release();
  }
};

interface Status {
  account: string;
  connected: boolean;
  pending: number;
  sent: number;
  withdrawals: number;
  error: string;
  sending: boolean;
}
const initial: Status = { account:'', connected:false, pending:0, sent:0, withdrawals:0, error:'', sending:false };

export function useResearchSync(actor: Account | null, data: AppData, access: Worker['access'], currentData: () => boolean) {
  const [status, setStatus] = useState(initial);
  const control = useRef({ busy: false, kick: null as ((force: boolean) => void) | null, epoch: 0 });
  const [generation, setGeneration] = useState(0);
  const account = actor?.role === 'doctor' && configured && Platform.OS !== 'web' ? actor.id : '';
  const keyFor = useCallback(() => digestStringAsync(CryptoDigestAlgorithm.SHA256, JSON.stringify([deployment,account,data.resetId])), [account, data.resetId]);
  useEffect(() => {
    if (!account || !actor) return;
    const runner = control.current;
    const epoch = runner.epoch;
    let alive = true;
    const current = () => alive && runner.epoch === epoch && currentData();
    const refresh = async (force: boolean) => {
      if (!current() || runner.busy || AppState.currentState !== 'active') return;
      runner.busy = true;
      try {
        const secure = await import('expo-secure-store');
        const code = await secure.getItemAsync(await keyFor());
        if (!current()) return;
        if (!code) {
          setStatus(previous => previous.account === account && !previous.connected ? previous : {...initial, account});
          return;
        }
        const rows = await access(db => queueFor(db, actor, data));
        const withdrawals = await access(db => db.getFirstAsync<{n:number}>(
          'SELECT count(*) AS n FROM upload_withdrawals WHERE actor_id=?',account));
        if (!current()) return;
        const sent = rows.filter(r => r.state === 'complete').length;
        const pending = rows.length - sent;
        const waiting = withdrawals?.n ?? 0;
        const error = rows.find(r => r.last_error)?.last_error;
        setStatus({ account, connected: !!code, pending, sent, withdrawals:waiting,
          error: code && error ? message(new Error(error)) : '', sending:false });
        if (!pending && !waiting) return;
        const sentOne = await deliverNext({
          actor, data, access, current, prepare,
          send: body => {
            if (!current()) throw new Error('connection');
            setStatus(s => ({...s, sending:true}));
            return request(account, code, body);
          },
        },force);
        if (current() && sentOne) setTimeout(() => void refresh(false), 100);
      } catch (error) {
        if (current()) setStatus(s => ({...s, account, error:message(error)}));
      } finally {
        runner.busy = false;
        if (current()) setStatus(s => s.sending ? {...s,sending:false} : s);
      }
    };
    runner.kick = force => void refresh(force);
    const first = setTimeout(() => void refresh(false), 350);
    const timer = setInterval(() => void refresh(false), 15000);
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refresh(false); });
    return () => {
      alive = false;
      runner.kick = null;
      clearTimeout(first);
      clearInterval(timer);
      sub.remove();
    };
  }, [account, actor, data, access, control, currentData, keyFor, generation]);

  const connect = async (code: string) => {
    if (!account || !currentData()) throw new Error('auth');
    const secure = await import('expo-secure-store');
    const key = await keyFor();
    if (code) {
      const check = await request(account, code, {action:'check'});
      if (check.action !== 'check' || !currentData()) throw new Error('auth');
      await secure.setItemAsync(key,code);
    } else {
      control.current.epoch += 1;
      try { await secure.deleteItemAsync(key); } finally { setGeneration(n => n+1); }
    }
    setStatus(s => ({...s, account, connected:!!code, error:''}));
    if (code) setGeneration(n => n+1);
  };
  return { ...(status.account === account ? status : initial), configured,
    retry: () => control.current.kick?.(true),
    configure: async (code:string) => {
      try { await connect(code); } catch (error) { throw new Error(message(error)); }
    },
  };
}
