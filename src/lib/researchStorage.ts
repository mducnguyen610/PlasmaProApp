import type { SQLiteDatabase } from 'expo-sqlite';

import { measureVersionOf, tissueVersionOf } from './criteriaAssessment.ts';
import { missingForConfirm, trainingEligible } from './imageLabel.ts';
import { STORAGE_KEY, type KeyValueStore } from './persistence.ts';
import { schemaV1, schemaV2 } from './researchSchema.ts';
import { tissueState } from './tissueRegions.ts';
import type { AppData, Evaluation, WoundImage } from './types.ts';

export type Database = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync' | 'runAsync' | 'execAsync' | 'withTransactionAsync'>;
type NewId = () => string;

async function initialize(db: Database) {
  await db.execAsync('PRAGMA foreign_keys=ON');
  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (version?.user_version === 0) {
    await db.withTransactionAsync(async () => { await db.execAsync(schemaV1); });
  } else if (version?.user_version !== 1 && version?.user_version !== 2) {
    throw new Error('Phiên bản dữ liệu mới hơn ứng dụng. Cần cập nhật ứng dụng.');
  }
  if (version.user_version < 2) {
    await db.withTransactionAsync(async () => { await db.execAsync(schemaV2); });
  }
  return db;
}

// Chỉ bản AppData chuyển sang SQLite. Phiên đăng nhập và các khóa sao lưu giữ nguyên.
// createPersistence tuần tự hóa các lần ghi. Chỉ kết nối này được dùng trong giao dịch.
export function createResearchStorage(legacy: KeyValueStore, open: () => Promise<Database>, newId: NewId) {
  let connection: Promise<Database> | undefined;
  const database = () => {
    connection ??= open().then(initialize);
    return connection;
  };
  let importing = false;
  const storage: KeyValueStore = {
    async getItem(key) {
      if (key !== STORAGE_KEY) return legacy.getItem(key);
      const db = await database();
      const row = await db.getFirstAsync<{ payload: string }>('SELECT payload FROM app_state WHERE id=1');
      if (row) return row.payload;
      const old = await legacy.getItem(key);
      importing = old !== null;
      return old;
    },
    async setItem(key, value) {
      if (key !== STORAGE_KEY) return legacy.setItem(key, value);
      const db = await database();
      const next: AppData = JSON.parse(value);
      await db.withTransactionAsync(async () => {
        const row = await db.getFirstAsync<{ payload: string }>('SELECT payload FROM app_state WHERE id=1');
        if (row?.payload === value) return;
        const previous: AppData | undefined = row ? JSON.parse(row.payload) : undefined;
        await syncResearch(db, next, previous, newId);
        await db.runAsync('INSERT OR REPLACE INTO app_state(id,payload) VALUES(1,?)', value);
      });
      importing = false;
    },
    removeItem(key) {
      if (key === STORAGE_KEY) throw new Error('Hãy dùng thao tác khôi phục dữ liệu mẫu.');
      return legacy.removeItem(key);
    },
  };
  return { storage, database, needsImport: () => importing };
}

function byId<T extends { id: string }>(rows: T[] = []) {
  return new Map(rows.map(row => [row.id, row]));
}

async function syncResearch(db: Database, data: AppData, previous: AppData | undefined, newId: NewId) {
  const patients = byId(data.patients);
  const wounds = byId(data.wounds);
  const images = byId(data.images);
  // Khôi phục demo có thể tái sử dụng mã hiển thị. Xóa theo thứ tự khóa ngoại.
  if (previous && data.resetId && data.resetId !== previous.resetId) {
    await db.execAsync('DELETE FROM uploads; DELETE FROM regions; DELETE FROM labels; DELETE FROM assessments; ' +
      'DELETE FROM ai_runs; DELETE FROM images; DELETE FROM wounds; DELETE FROM consents; DELETE FROM subjects;');
    previous = undefined;
  }
  // Ảnh bị gỡ không được tiếp tục nằm trong hàng đợi. Chỉ khôi phục demo mới xóa lịch sử.
  for (const im of previous?.images ?? []) {
    if (images.get(im.id)?.uri && patients.has(im.patientId)) continue;
    if (!im.uri) continue;
    await db.runAsync('UPDATE images SET excluded=1 WHERE local_code=? AND wound_id=?', im.id, im.woundId);
    await db.runAsync(`UPDATE uploads SET state='blocked' WHERE state IN ('pending','sending','retry','complete')
      AND label_id IN (SELECT label_id FROM labels JOIN images USING(image_id) WHERE local_code=? AND wound_id=?)`, im.id, im.woundId);
  }
  const oldPatients = byId(previous?.patients);
  for (const patient of data.patients) {
    const old = oldPatients.get(patient.id);
    if (!patient.researchCode) continue;
    if (old?.researchCode !== patient.researchCode) {
      await db.runAsync('INSERT INTO subjects VALUES (?,?) ON CONFLICT(subject_id) DO UPDATE SET research_code=excluded.research_code',
        patient.id, patient.researchCode);
    }
    if (!old?.researchCode || old.researchConsent !== patient.researchConsent || old.consentDate !== patient.consentDate) {
      // Chưa ghi nhận quyết định thì để trống lịch sử.
      if (!patient.researchConsent && !patient.consentDate && !old?.researchConsent) continue;
      const decision = patient.researchConsent ? 'granted' : old?.researchConsent ? 'withdrawn' : 'declined';
      await db.runAsync(`INSERT INTO consents
        SELECT ?, ?, coalesce(max(revision),0)+1, ?, ?, ? FROM consents WHERE subject_id=?`,
        newId(), patient.id, decision, patient.consentDate ?? null, 'AppData.researchConsent', patient.id);
    }
  }
  const oldWounds = byId(previous?.wounds);
  for (const id of oldWounds.keys()) {
    if (!wounds.has(id)) await db.runAsync('DELETE FROM wounds WHERE wound_id=?', id);
  }
  for (const wound of data.wounds) {
    if (!patients.get(wound.patientId)?.researchCode) continue;
    const old = oldWounds.get(wound.id);
    if (old && old.code === wound.code && JSON.stringify(old.locationCode) === JSON.stringify(wound.locationCode) && oldPatients.get(wound.patientId)?.researchCode) continue;
    await db.runAsync(`INSERT INTO wounds VALUES(?,?,?,?) ON CONFLICT(wound_id) DO UPDATE SET
      wound_code=excluded.wound_code, location_code=excluded.location_code`,
      wound.id, wound.patientId, wound.code, wound.locationCode ? JSON.stringify(wound.locationCode) : null);
  }

  const oldImages = byId(previous?.images);
  const oldEvaluations = byId(previous?.evaluations);
  const attached = new Map<string, Evaluation[]>();
  for (const ev of data.evaluations) {
    const wound = wounds.get(ev.woundId);
    if (!ev.criteria || !wound || !patients.get(wound.patientId)?.researchCode) continue;
    const id = ev.criteria.imageId;
    if (!id && !ev.imageId) {
      if (!oldEvaluations.has(ev.id)) await addAssessment(db, ev, null);
    } else if (id && (!ev.imageId || ev.imageId === id) && images.get(id)?.woundId === ev.woundId) {
      const list = attached.get(id) ?? [];
      list.push(ev);
      attached.set(id, list);
    }
  }
  for (const im of data.images) {
    const patient = patients.get(im.patientId);
    if (!patient?.researchCode || !im.uri || im.source === 'demo' || wounds.get(im.woundId)?.patientId !== im.patientId) continue;
    const old = oldPatients.get(im.patientId);
    const forms = attached.get(im.id) ?? [];
    if (old?.researchCode && old.researchConsent === patient.researchConsent &&
        JSON.stringify(oldImages.get(im.id)) === JSON.stringify(im) && forms.every(ev => oldEvaluations.has(ev.id))) continue;
    await saveImage(db, im, forms, trainingEligible(im, patient), newId);
  }
}

async function addAssessment(db: Database, ev: Evaluation, imageId: string | null) {
  const form = ev.criteria!;
  await db.runAsync(`INSERT INTO assessments VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(assessment_id) DO NOTHING`, ev.id, ev.woundId, imageId, form.catalogVersion,
    JSON.stringify(form.results), form.measureVersion, form.tissueVersion, form.confirmedAt);
}

async function saveImage(db: Database, im: WoundImage, forms: Evaluation[], eligible: boolean, newId: NewId) {
  const current = await db.getFirstAsync<{ image_id: string }>(
    'SELECT image_id FROM images WHERE wound_id=? AND local_code=?', im.woundId, im.id);
  const id = current?.image_id ?? newId();
  await db.runAsync(`INSERT INTO images VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(image_id) DO UPDATE SET
    local_uri=excluded.local_uri, excluded=excluded.excluded, frame_fit=excluded.frame_fit, source=excluded.source`,
    id, im.woundId, im.id, im.uri!, im.capture?.sourceDateKnown === false ? null : im.capture?.capturedAt ?? im.captureDate ?? null,
    im.source ?? 'legacy', im.frameFit ?? 'unknown', Number(im.status === 'excluded'));
  const area = im.capture?.automaticMeasurement?.areaCm2;
  if (!current && area != null && area >= 0) {
    await db.runAsync('INSERT INTO ai_runs VALUES(?,?,?,?,?)', newId(), id,
      im.capture?.wound?.modelVersion ?? null, area, im.capture?.recordedAt ?? null);
  }
  for (const ev of forms) await addAssessment(db, ev, id);
  const form = forms.filter(ev => ev.criteria!.measureVersion === measureVersionOf(im) &&
    ev.criteria!.tissueVersion === tissueVersionOf(im))
    .sort((a,b) => b.criteria!.confirmedAt.localeCompare(a.criteria!.confirmedAt))[0];
  const snapshot = JSON.stringify([im.label, im.areaCm2, im.tissue?.version, im.tissue?.confirmedVersion, form?.id, measureVersionOf(im)]);
  const last = await db.getFirstAsync<{label_id: string; revision: number; snapshot: string}>(
    'SELECT label_id, revision, snapshot FROM labels WHERE image_id=? ORDER BY revision DESC LIMIT 1', id);
  if (!last && !im.label && !im.tissue) return;
  const label = im.label ?? {};
  const confirmed = !!label.confirmedAt && !!label.confirmedBy && !missingForConfirm(label).length;
  const changed = !last || last.snapshot !== snapshot;
  const labelId = changed ? newId() : last.label_id;
  if (changed) {
    const event = im.tissue?.history?.at(-1);
    const editedAt = label.confirmedAt ?? label.updatedAt ?? im.uploadDate;
    const tissueEdit = event && (!editedAt || event.at > editedAt);
    await db.runAsync(`INSERT INTO labels (label_id, image_id, revision, run_id, assessment_id, quality,
      snapshot, label_json, reference_cm2, tissue_state, tissue_version, edited_by, edited_at, confirmed_at, confirmed_by)
      VALUES(?,?,?,(SELECT run_id FROM ai_runs WHERE image_id=? LIMIT 1),?,?,?,?,?,?,?,?,?,?,?)`,
      labelId, id, (last?.revision ?? 0)+1, id, form?.id ?? null, label.quality ?? null,
      snapshot, JSON.stringify(label), im.areaCm2 ?? null, tissueState(im.tissue), tissueVersionOf(im),
      tissueEdit ? event.by : label.confirmedBy ?? label.updatedBy ?? im.uploadedBy,
      tissueEdit ? event.at : editedAt ?? null, confirmed ? label.confirmedAt! : null, confirmed ? label.confirmedBy! : null);
    for (const [order, region] of (im.tissue?.regions ?? []).entries()) {
      await db.runAsync('INSERT INTO regions VALUES(?,?,?,?,?)', labelId, region.id, region.tissue, order, JSON.stringify(region.polygon));
    }
  }
  const queue = eligible && confirmed && im.source === 'doctor';
  await db.runAsync(`UPDATE uploads SET state='blocked' WHERE state IN ('pending','retry','sending','complete')
    AND label_id IN (SELECT label_id FROM labels WHERE image_id=?) AND label_id<>?`,id, queue ? labelId : '');
  if (queue) {
    await db.runAsync(`INSERT INTO uploads(upload_id,label_id,state) VALUES(?,?,'pending')
      ON CONFLICT(label_id) DO UPDATE SET state='pending',
      upload_id=CASE WHEN uploads.attempt_count>0 THEN excluded.upload_id ELSE uploads.upload_id END,
      attempt_count=0, next_retry_at=NULL, last_error=NULL, received_at=NULL, png_file_id=NULL, json_file_id=NULL
      WHERE uploads.state='blocked'`, newId(), labelId);
  }
}
