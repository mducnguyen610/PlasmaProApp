/** Việc nền mỗi phút: chuyển trạng thái phác đồ tới hạn, rồi gửi các thông báo đang chờ qua dịch vụ đẩy (Expo Push API). */
import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { settleDue } from '../care/service.js';
import { config } from '../config.js';
import { Db } from '../db.js';
import { LIVE_TOKENS, NOTICES, type NoticeKind } from './notify.js';

const MINUTE = 60_000;
/** Lần cuối cách lần đầu khoảng 15 phút: 1, 2, 4, 8 phút. */
const MAX_ATTEMPTS = 5;
const BATCH = 100;

interface Ticket { status: 'ok' | 'error'; details?: { error?: string } }
/** error trống là đã nhận. */
interface Outcome { error?: string; retry?: boolean }

@Injectable()
export class NotificationsService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly db: Db) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), MINUTE);
    this.timer.unref();
  }
  onModuleDestroy() { clearInterval(this.timer); }

  private async tick() {
    if (this.running) return;
    this.running = true;
    // Hai việc độc lập: việc này lỗi thì việc kia vẫn chạy.
    for (const work of [() => this.settle(), () => this.deliver()]) await work().catch((e) => console.error('Việc nền thông báo lỗi:', e.message));
    this.running = false;
  }

  /** Bản phác đồ chờ tới ngày áp dụng thì báo ngay, không đợi ai mở hồ sơ. */
  settle() { return settleDue(this.db, '$1::uuid IS NULL', null); }

  async deliver() {
    if (!config.pushUrl) return;
    // Tăng số lần thử và hẹn lần sau trước khi gửi: server tắt giữa chừng thì lần sau thử lại, không kẹt.
    const due = await this.db.query<{ id: string; account_id: string; kind: NoticeKind; attempts: number; read: boolean }>(
      `UPDATE notification SET attempts = attempts + 1, next_attempt_at = now() + make_interval(mins => (2 ^ attempts)::int)
       WHERE id IN (SELECT id FROM notification WHERE push_state = 'pending' AND next_attempt_at <= now() ORDER BY next_attempt_at LIMIT ${BATCH} FOR UPDATE SKIP LOCKED)
       RETURNING id, account_id, kind, attempts, read_at IS NOT NULL AS read`);
    if (!due.length) return;
    const tokens = await this.db.query<{ token: string; account_id: string }>(`SELECT t.token, t.account_id FROM ${LIVE_TOKENS} AND t.account_id = ANY ($1)`, [due.map((n) => n.account_id)]);
    const messages = due.filter((n) => !n.read).flatMap((n) => tokens.filter((t) => t.account_id === n.account_id).map((t) => ({ id: n.id, kind: n.kind, token: t.token })));
    const outcomes = new Map<string, Outcome[]>();
    for (let i = 0; i < messages.length; i += BATCH) {
      const chunk = messages.slice(i, i + BATCH);
      const results = await this.push(chunk);
      for (const [k, m] of chunk.entries()) {
        outcomes.set(m.id, [...(outcomes.get(m.id) ?? []), results[k]]);
        if (results[k].error === 'DeviceNotRegistered') await this.db.query('UPDATE push_token SET revoked_at = now() WHERE token = $1', [m.token]);
      }
    }
    for (const n of due) {
      const got = outcomes.get(n.id);
      const error = got?.find((o) => o.error)?.error ?? null;
      // Đã đọc trong ứng dụng hoặc không còn điện thoại nào đăng nhập: không cần gửi nữa.
      const state = !got ? 'none' : got.some((o) => !o.error) ? 'sent' : got.some((o) => o.retry) && n.attempts < MAX_ATTEMPTS ? 'pending' : 'failed';
      await this.db.query(`UPDATE notification SET push_state = $2, last_error = $3, sent_at = CASE WHEN $2 = 'sent' THEN now() END WHERE id = $1`, [n.id, state, error]);
    }
  }

  /** Trả một kết quả cho mỗi tin, đúng thứ tự. Không ném lỗi. */
  private async push(messages: { kind: NoticeKind; id: string; token: string }[]): Promise<Outcome[]> {
    const all = (o: Outcome) => messages.map(() => o);
    try {
      const res = await fetch(config.pushUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', ...(config.pushAccessToken && { authorization: `Bearer ${config.pushAccessToken}` }) },
        body: JSON.stringify(messages.map(({ kind, id, token }) => ({ to: token, title: NOTICES[kind].title, body: NOTICES[kind].body, data: { notificationId: id, kind } }))),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return all({ error: `HTTP ${res.status}`, retry: res.status === 429 || res.status >= 500 });
      const { data } = await res.json() as { data?: Ticket[] };
      if (data?.length !== messages.length) return all({ error: 'Phản hồi không hợp lệ' });
      return data.map((t) => {
        if (t.status === 'ok') return {};
        const error = t.details?.error ?? 'Bị từ chối';
        return { error, retry: error === 'MessageRateExceeded' };
      });
    } catch {
      return all({ error: 'Không kết nối được dịch vụ gửi', retry: true });
    }
  }
}
