import { randomUUID } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import { BadRequestException, ConflictException, Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { lockOwnedPatient, notFound, woundOf } from '../access.js';
import type { User } from '../auth/user.js';
import { Db, type Queryable } from '../db.js';
import { stripMetadata } from '../images/metadata.js';
import { imageType, removeFiles, saveFile, storagePath } from '../images/storage.js';
import { closeDraft } from './close.js';
import { DRAFT_ID, type CloseDraft, type DraftKind, type SaveDraft } from './dto.js';

const HOUR = 3600_000;
const DIR = 'drafts';
const conflict = (code: 'draft_conflict' | 'draft_closed', message: string) => new ConflictException({ message, code });

@Injectable()
export class DraftsService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private readonly db: Db) {}

  onApplicationBootstrap() {
    const clean = () => this.purge().then(() => this.sweep()).catch((e) => console.error('Chưa dọn được tệp nháp:', e.message));
    void clean();
    this.timer = setInterval(clean, HOUR);
    this.timer.unref();
  }
  onModuleDestroy() { clearInterval(this.timer); }

  /** Nháp đang mở của chính bác sĩ, chỉ với hồ sơ người đó còn phụ trách. */
  async list(user: User) {
    return this.db.query(
      `SELECT d.kind, d.id, d.revision, d.content, d.updated_at AS "savedAt",
         ARRAY(SELECT f.key FROM draft_file f WHERE (f.doctor_id, f.kind, f.draft_id) = (d.doctor_id, d.kind, d.id) AND f.removed_at IS NULL) AS files
       FROM draft d LEFT JOIN patient p ON p.id = d.patient_id
       WHERE d.doctor_id = $1 AND d.closed_at IS NULL AND (d.patient_id IS NULL OR p.doctor_id = $1) ORDER BY d.created_at, d.id`, [user.id]);
  }

  async save(user: User, kind: DraftKind, id: string, body: SaveDraft) {
    const keys = this.shotKeys(kind, body.content);
    const result = await this.db.transaction(async (tx) => {
      await this.lock(tx, user);
      if (body.patientId) {
        await lockOwnedPatient(tx, user, body.patientId);
        if (body.woundId) {
          const wound = await woundOf(tx, body.woundId);
          if (wound.patient_id !== body.patientId) throw notFound();
          if (wound.status === 'closed') throw new ConflictException('Vết thương đã kết thúc theo dõi.');
        }
      } else if (body.woundId || kind !== 'capture') throw new BadRequestException('Nháp thiếu hồ sơ bệnh nhân.');
      const row = await this.find(tx, user, kind, id);
      if (!body.overwrite && row && row.revision !== body.revision && !body.base?.includes(row.revision)) {
        throw row.closed_at ? conflict('draft_closed', 'Nháp này đã được lưu thành hồ sơ hoặc đã bỏ ở máy khác.')
          : conflict('draft_conflict', 'Nháp đã được sửa trên máy khác. Chọn bản muốn giữ.');
      }
      if (!body.overwrite && row?.closed_at) throw conflict('draft_closed', 'Nháp này đã được lưu thành hồ sơ hoặc đã bỏ ở máy khác.');
      const { rows: [twin] } = await tx.query('SELECT id FROM draft WHERE doctor_id = $1 AND kind = $2 AND scope = $3 AND id <> $4 AND closed_at IS NULL', [user.id, kind, body.scope, id]);
      if (twin && !body.overwrite) throw conflict('draft_conflict', 'Đã có nháp khác cho cùng công việc này trên máy khác. Chọn bản muốn giữ.');
      if (twin) await closeDraft(tx, user, { kind, id: twin.id });
      const { rows: [saved] } = await tx.query(
        `INSERT INTO draft (doctor_id, kind, id, patient_id, wound_id, scope, revision, content) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (doctor_id, kind, id) DO UPDATE SET patient_id = excluded.patient_id, wound_id = excluded.wound_id, scope = excluded.scope,
           revision = excluded.revision, content = excluded.content, updated_at = now(), closed_at = NULL
         RETURNING updated_at AS "savedAt"`,
        [user.id, kind, id, body.patientId, body.woundId, body.scope, body.revision, JSON.stringify(body.content)]);
      await tx.query('UPDATE draft_file SET removed_at = now() WHERE doctor_id = $1 AND kind = $2 AND draft_id = $3 AND removed_at IS NULL AND key <> ALL ($4)', [user.id, kind, id, keys]);
      return { revision: body.revision, savedAt: saved.savedAt, missing: await this.missing(tx, user, kind, id, keys) };
    });
    await this.purge();
    return result;
  }

  async close(user: User, kind: DraftKind, id: string, body: CloseDraft) {
    await this.db.transaction(async (tx) => {
      await this.lock(tx, user);
      const row = await this.find(tx, user, kind, id);
      if (row && !row.closed_at && body.base && !body.base.includes(row.revision)) throw conflict('draft_conflict', 'Nháp đã được sửa trên máy khác. Chọn bản muốn giữ.');
      await closeDraft(tx, user, { kind, id });
    });
    await this.purge();
    return { closed: true };
  }

  /** Nhận tệp của một ảnh trong nháp. Gửi lại cùng khóa thì giữ tệp đã có. missing rỗng nghĩa là máy chủ có đủ nháp và tệp. */
  async addFile(user: User, id: string, key: string, file: Express.Multer.File | undefined) {
    const type = file && imageType(file.buffer);
    if (!type || type.mime === 'image/heic') throw new BadRequestException('Chỉ nhận ảnh JPEG, PNG hoặc WebP.');
    const data = stripMetadata(file.buffer, type.mime);
    if (!data) throw new BadRequestException('Tệp ảnh bị hỏng.');
    const path = `${DIR}/${randomUUID()}.${type.ext}`;
    try {
      return await this.db.transaction(async (tx) => {
        await this.lock(tx, user);
        const row = await this.find(tx, user, 'capture', id);
        if (!row) throw notFound();
        if (row.closed_at) throw conflict('draft_closed', 'Nháp này đã được lưu thành hồ sơ hoặc đã bỏ ở máy khác.');
        const keys = this.shotKeys('capture', row.content);
        if (!keys.includes(key)) throw conflict('draft_conflict', 'Ảnh không còn trong nháp trên máy chủ.');
        const { rowCount } = await tx.query(
          `INSERT INTO draft_file (doctor_id, kind, draft_id, key, storage_key, mime) VALUES ($1, 'capture', $2, $3, $4, $5)
           ON CONFLICT (doctor_id, kind, draft_id, key) DO UPDATE SET storage_key = excluded.storage_key, mime = excluded.mime, created_at = now(), removed_at = NULL, purged_at = NULL
             WHERE draft_file.purged_at IS NOT NULL`, [user.id, id, key, path, type.mime]);
        if (rowCount) await saveFile(path, data);
        // Khóa vừa bị bỏ mà tệp chưa dọn: lấy lại tệp đó.
        else await tx.query(`UPDATE draft_file SET removed_at = NULL WHERE doctor_id = $1 AND kind = 'capture' AND draft_id = $2 AND key = $3`, [user.id, id, key]);
        return { missing: await this.missing(tx, user, 'capture', id, keys) };
      });
    } catch (e) {
      await removeFiles([path]);
      throw e;
    }
  }

  async file(user: User, id: string, key: string) {
    const [row] = await this.db.query(
      `SELECT f.storage_key, f.mime FROM draft_file f JOIN draft d ON (d.doctor_id, d.kind, d.id) = (f.doctor_id, f.kind, f.draft_id) LEFT JOIN patient p ON p.id = d.patient_id
       WHERE f.doctor_id = $1 AND f.kind = 'capture' AND f.draft_id = $2 AND f.key = $3 AND f.removed_at IS NULL AND (d.patient_id IS NULL OR p.doctor_id = $1)`, [user.id, id, key]);
    if (!row) throw notFound();
    return row as { storage_key: string; mime: string };
  }

  /** Xóa tệp của ảnh đã bỏ khỏi nháp. Khóa dòng để không xóa tệp đang được lấy lại. */
  async purge() {
    await this.db.transaction(async (tx) => {
      const { rows } = await tx.query('SELECT storage_key FROM draft_file WHERE removed_at IS NOT NULL AND purged_at IS NULL FOR UPDATE SKIP LOCKED');
      if (!rows.length) return;
      const keys = rows.map((r) => r.storage_key);
      await removeFiles(keys);
      await tx.query('UPDATE draft_file SET purged_at = now() WHERE storage_key = ANY ($1)', [keys]);
    });
  }

  /** Tệp mồ côi: ghi xong nhưng máy chủ tắt trước khi lưu giao dịch. Chừa tệp mới một giờ vì có thể đang gửi. */
  async sweep(olderThan = HOUR) {
    const names = await readdir(storagePath(DIR)).catch(() => []);
    if (!names.length) return;
    const known = new Set((await this.db.query('SELECT storage_key FROM draft_file WHERE purged_at IS NULL')).map((r) => r.storage_key));
    for (const key of names.map((n) => `${DIR}/${n}`).filter((k) => !known.has(k))) {
      const info = await stat(storagePath(key)).catch(() => null);
      if (info && Date.now() - info.mtimeMs >= olderThan) await removeFiles([key]);
    }
  }

  /** Lần lượt từng thao tác nháp của một bác sĩ: hai máy cùng lưu thì máy sau thấy kết quả của máy trước. */
  private lock(tx: Queryable, user: User) { return tx.query("SELECT pg_advisory_xact_lock(hashtext('draft:' || $1))", [user.id]); }

  private async find(tx: Queryable, user: User, kind: DraftKind, id: string) {
    const { rows: [row] } = await tx.query('SELECT revision, content, closed_at FROM draft WHERE doctor_id = $1 AND kind = $2 AND id = $3 FOR UPDATE', [user.id, kind, id]);
    return row as { revision: string; content: object; closed_at: Date | null } | undefined;
  }

  private async missing(tx: Queryable, user: User, kind: DraftKind, id: string, keys: string[]) {
    const { rows } = await tx.query('SELECT key FROM draft_file WHERE doctor_id = $1 AND kind = $2 AND draft_id = $3 AND removed_at IS NULL', [user.id, kind, id]);
    const have = new Set(rows.map((r) => r.key));
    return keys.filter((k) => !have.has(k));
  }

  private shotKeys(kind: DraftKind, content: object): string[] {
    if (kind !== 'capture') return [];
    const shots = (content as { shots?: { key?: unknown }[] }).shots;
    const keys = Array.isArray(shots) ? shots.map((s) => s?.key) : [];
    if (!keys.length || keys.length > 5 || new Set(keys).size !== keys.length || !keys.every((k) => typeof k === 'string' && DRAFT_ID.test(k))) {
      throw new BadRequestException('Nháp bộ ảnh cần 1 đến 5 ảnh, mỗi ảnh một mã.');
    }
    return keys as string[];
  }
}
