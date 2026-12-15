import { canManagePatient } from './access.ts';
import { TRAITS, missingForConfirm, trainingEligible } from './imageLabel.ts';
import { tissueExport } from './tissueRegions.ts';
import type { Database } from './researchStorage';
import type { Account, AppData, WoundImage } from './types';
import type { CriterionResult } from './criteriaAssessment';

export interface Delivery {
  upload_id: string;
  image_id: string;
  local_code: string;
  local_uri: string;
  revision: number;
  subject_id: string;
  wound_id: string;
  wound_code: string;
  research_code: string;
  attempt_count: number;
  catalog_version: number | null;
  results_json: string | null;
  state: string;
  last_error: string | null;
  next_retry_at: string | null;
}

export function eligiblePhoto(row: Delivery, data: AppData, actor: Account) {
  const patient = data.patients.find(p => p.id === row.subject_id);
  const im = data.images.find(i => i.id === row.local_code && i.woundId === row.wound_id);
  if (!canManagePatient(actor, patient) || !im || im.patientId !== row.subject_id ||
      im.uri !== row.local_uri || im.source !== 'doctor' || im.label?.confirmedBy !== actor.id ||
      !trainingEligible(im, patient) || missingForConfirm(im.label).length) return null;
  return im;
}

// Chỉ lấy trường nghiên cứu. Bỏ thông tin tài khoản, đường dẫn, ngày chụp và ghi chú tự do.
export function packageLabel(row: Delivery, photo: WoundImage, width: number, height: number) {
  const label = photo.label!;
  const results: CriterionResult[] = row.results_json ? JSON.parse(row.results_json) : [];
  return {
    schema: 1, image_id: row.image_id, revision: row.revision, subject_code: row.research_code,
    wound_code: row.wound_code, image_width: width, image_height: height,
    image_type: label.imageType, quality: label.quality, confidence: label.confidence,
    outline: label.outline, outline_source: label.outlineSource ?? null,
    traits: Object.fromEntries(TRAITS.map(t => [t.key, label.traits?.[t.key]?.level])),
    ...tissueExport(photo.tissue),
    area_reference_cm2: photo.areaCm2 ?? null,
    automatic_area_cm2: photo.capture?.automaticMeasurement?.areaCm2 ?? null,
    model_version: photo.capture?.wound?.modelVersion ?? null,
    criteria: row.catalog_version == null ? null : {
      version: row.catalog_version,
      results: results.map(({ criterionId, status, value, source }) => ({ criterionId, status, value, source })),
    },
  };
}

export async function queueFor(db: Database, actor: Account, data: AppData) {
  const rows = await db.getAllAsync<Delivery>(`SELECT u.*, i.local_code, i.local_uri, i.wound_id, w.wound_code,
    v.subject_id, v.image_id, v.revision, s.research_code, a.catalog_version, a.results_json
    FROM eligible_versions v JOIN uploads u USING(label_id) JOIN labels l USING(label_id)
    JOIN images i ON i.image_id=v.image_id JOIN wounds w ON w.wound_id=i.wound_id
    JOIN subjects s ON s.subject_id=v.subject_id LEFT JOIN assessments a ON a.assessment_id=l.assessment_id
    WHERE l.confirmed_by=? AND u.state IN ('pending','retry','sending','complete')
    ORDER BY u.attempt_count, u.rowid`, actor.id);
  return rows.filter(row => eligiblePhoto(row, data, actor));
}

export interface Reply {
  ok?: boolean;
  id?: string;
  action?: string;
  pngId?: string;
  jsonId?: string;
  receivedAt?: string;
  error?: string;
}

export function checkReceipt(id: string, reply: Reply) {
  if (!reply.ok || reply.id !== id || reply.action !== 'upload' || !reply.pngId || !reply.jsonId ||
      reply.pngId === reply.jsonId || !reply.receivedAt || !Number.isFinite(Date.parse(reply.receivedAt))) {
    throw new Error(reply.error || 'receipt');
  }
  return [reply.pngId, reply.jsonId, reply.receivedAt];
}

type Access = <T>(work: (db: Database) => Promise<T>) => Promise<T>;
type Send = (body: Record<string, unknown>) => Promise<Reply>;
export interface Worker {
  access: Access;
  actor: Account;
  data: AppData;
  current: () => boolean;
  prepare: (photo: WoundImage) => Promise<{png: string; width: number; height: number}>;
  send: Send;
}

// Một lượt mỗi lần. Chỉ thao tác SQL đi qua hàng ghi, mạng không chặn thao tác lưu của bác sĩ.
export async function deliverNext(worker: Worker, force = false) {
  const { access, actor, data, current, prepare, send } = worker;
  if (!current() || actor.role !== 'doctor' || actor.locked || actor.pendingApproval) return false;
  const now = new Date().toISOString();
  const withdrawal = await access(db => db.getFirstAsync<{upload_id: string}>(`
    SELECT upload_id FROM upload_withdrawals WHERE actor_id=? AND
    (? OR next_retry_at IS NULL OR next_retry_at<=?) LIMIT 1`, actor.id, Number(force), now));
  if (withdrawal && current()) {
    const id = withdrawal.upload_id;
    try {
      const reply = await send({ action: 'withdraw', id });
      if (!reply.ok || reply.id !== id || reply.action !== 'withdraw') throw new Error(reply.error || 'receipt');
      await access(db => db.runAsync('DELETE FROM upload_withdrawals WHERE upload_id=?', id));
    } catch (error) {
      await access(db => db.runAsync('UPDATE upload_withdrawals SET next_retry_at=? WHERE upload_id=?',
        new Date(Date.now()+60000).toISOString(), id));
      throw error;
    }
    return true;
  }
  if (await access(db => db.getFirstAsync('SELECT 1 FROM upload_withdrawals WHERE actor_id=? LIMIT 1', actor.id))) {
    throw new Error('withdraw_pending');
  }
  const rows = await access(db => queueFor(db, actor, data));
  const row = rows.find(r => r.state !== 'complete' && (force || !r.next_retry_at || r.next_retry_at <= now));
  if (!row || !current()) return false;
  const id = row.upload_id;
  try {
    const photo = eligiblePhoto(row, data, actor)!;
    const { png, width, height } = await prepare(photo);
    if (!current()) return false;
    const claimed = await access(async db => {
      if (!current()) return false;
      const result = await db.runAsync(`UPDATE uploads SET state='sending',attempt_count=attempt_count+1
        WHERE upload_id=? AND state IN ('pending','retry','sending')
        AND label_id IN (SELECT label_id FROM eligible_versions)`, id);
      return result.changes === 1;
    });
    if (!claimed || !current()) return false;
    const reply = await send({ action: 'upload', id, consent: true, png, label: packageLabel(row, photo, width, height) });
    const [image, json, at] = checkReceipt(id, reply);
    await access(db => db.runAsync(`UPDATE uploads SET state='complete',png_file_id=?,json_file_id=?,
      received_at=?,last_error=NULL,next_retry_at=NULL WHERE upload_id=? AND state='sending'`, image, json, at, id));
  } catch (error) {
    const delay = Math.min(900, 15 * 2 ** Math.min(row.attempt_count, 6));
    const reason = error instanceof Error && ['auth','size','invalid','conflict','setup','receipt','withdrawn'].includes(error.message)
      ? error.message : 'connection';
    await access(db => db.runAsync(`UPDATE uploads SET state='retry',last_error=?,next_retry_at=?
      WHERE upload_id=? AND state IN ('pending','retry','sending')`, reason,new Date(Date.now()+delay*1000).toISOString(),id));
    throw error;
  }
  return true;
}
