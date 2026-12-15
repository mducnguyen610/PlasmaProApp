const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { randomUUID } = require('node:crypto');
const { createResearchStorage } = require('./researchStorage.ts');
const { STORAGE_KEY, createPersistence } = require('./persistence.ts');
const { TRAITS } = require('./imageLabel.ts');
const { measureVersionOf } = require('./criteriaAssessment.ts');

// Chạy SQL thực trong bộ nhớ với cùng giao diện bất đồng bộ như expo-sqlite.
const sql = new DatabaseSync(':memory:');
const db = {
  execAsync: async statement => sql.exec(statement),
  runAsync: async (statement, ...params) => sql.prepare(statement).run(...params),
  getFirstAsync: async (statement, ...params) => sql.prepare(statement).get(...params) ?? null,
  async withTransactionAsync(work) {
    sql.exec('BEGIN');
    try {
      await work();
      sql.exec('COMMIT');
    } catch (error) {
      sql.exec('ROLLBACK');
      throw error;
    }
  },
};
const rows = query => sql.prepare(query).all();
const stamp = '2026-12-15T09:00:00Z';
const label = {
  quality: 'pass', confidence: 'certain', imageType: 'baseline',
  outline: [[0,0],[1,0],[0,1]], confirmedBy: 'doctor', confirmedAt: stamp,
  traits: Object.fromEntries(TRAITS.map(t => [t.key, { level: 'low' }])),
};
const photo = {
  patientId: 'p', woundId: 'w', source: 'doctor', id: 'IMG0001', uri: 'file:///a.png',
  uploadedBy: 'doctor', uploadDate: stamp, label, frameFit: 'within', areaCm2: 8,
  capture: { automaticMeasurement: { areaCm2: 9 }, recordedAt: stamp },
  tissue: { version: 1, confirmedVersion: 1, regions: [{ id: 'a', polygon: label.outline, tissue: 'granulation' }] },
};
const data = {
  patients: [{ id: 'p', researchCode: 'RS-1', researchConsent: true, consentDate: stamp }],
  wounds: [{ id: 'w', patientId: 'p', code: 'VT01', locationCode: { region: 'foot', site: 'heel', side: 'left' } }],
  images: [photo, { ...photo, id: 'IMG0002', source: 'patient' }],
  evaluations: [{ id: 'e', woundId: 'w', imageId: photo.id, criteria: {
    imageId: photo.id, catalogVersion: 1, results: [], measureVersion: measureVersionOf(photo),
    tissueVersion: 1, confirmedAt: stamp,
  } }],
};
const original = JSON.stringify(data);
const legacy = new Map([[STORAGE_KEY, original]]);
function open() {
  return createResearchStorage({
    getItem: async key => legacy.get(key) ?? null,
    setItem: async (key, value) => legacy.set(key, value),
    removeItem: async key => legacy.delete(key),
  }, async () => db, randomUUID);
}
async function main() {
  const adapter = open();
  const repo = createPersistence(adapter.storage);
  assert.equal((await repo.load()).kind, 'loaded');
  assert.equal(adapter.needsImport(), true);
  await repo.saveData(data);
  assert.equal(adapter.needsImport(), false);
  assert.equal(legacy.get(STORAGE_KEY), original);
  const first = rows('SELECT * FROM uploads');
  assert.equal(first.length, 1);
  assert.equal(first[0].state, 'pending');
  const imageId = rows("SELECT image_id FROM images WHERE source='doctor'")[0].image_id;
  assert.notEqual(imageId, photo.id);
  assert.equal(sql.prepare('SELECT proposed_cm2 FROM ai_runs WHERE image_id=?').get(imageId).proposed_cm2, 9);
  assert.equal(rows('SELECT reference_cm2 FROM labels WHERE assessment_id IS NOT NULL')[0].reference_cm2, 8);
  assert.equal(rows('SELECT * FROM regions').length, 2);
  const reopened = createPersistence(open().storage);
  assert.deepEqual((await reopened.load()).data, data);
  await reopened.saveData({ ...data, accounts: [] });
  assert.deepEqual(rows('SELECT * FROM uploads'), first);

  data.patients[0].researchConsent = false;
  await reopened.saveData(data);
  assert.equal(rows('SELECT * FROM eligible_versions').length, 0);
  assert.equal(rows('SELECT state FROM uploads')[0].state, 'blocked');
  data.patients[0].researchConsent = true;
  await reopened.saveData(data);
  assert.deepEqual(rows('SELECT * FROM uploads'), first);
  photo.label = { ...label, confirmedAt: undefined, confirmedBy: undefined };
  await reopened.saveData(data);
  assert.equal(rows("SELECT * FROM uploads WHERE state='pending'").length, 0);
  photo.label = { ...label, confidence: 'uncertain' };
  await reopened.saveData(data);
  assert.equal(rows("SELECT * FROM uploads WHERE state='pending'").length, 1);
  assert.equal(rows('SELECT * FROM labels WHERE revision=3').length, 1);

  sql.exec("CREATE TRIGGER fail_write BEFORE INSERT ON app_state BEGIN SELECT RAISE(ABORT,'full'); END");
  const before = JSON.stringify(data);
  photo.frameFit = 'beyond';
  await assert.rejects(reopened.saveData(data), /full/);
  assert.equal(JSON.stringify((await reopened.load()).data), before);
  assert.equal(rows("SELECT * FROM uploads WHERE state='pending'").length, 1);
  sql.exec('DROP TRIGGER fail_write');
  await reopened.saveData(data);
  assert.equal(rows("SELECT * FROM uploads WHERE state='pending'").length, 0);
  await reopened.saveData({ resetId: 'reset', patients: [], wounds: [], images: [], evaluations: [] });
  assert.equal(rows('SELECT * FROM labels').length, 0);
  // Máy mới có thể dùng lại IMG0001. Không tái sử dụng UUID và không gửi khi hồ sơ chỉ có mã.
  const imported = JSON.parse(original);
  imported.resetId = 'reset';
  imported.patients[0].researchConsent = false;
  delete imported.patients[0].consentDate;
  await reopened.saveData(imported);
  assert.notEqual(rows("SELECT image_id FROM images WHERE source='doctor'")[0].image_id, imageId);
  assert.equal(rows('SELECT * FROM consents').length, 0);
  assert.equal(rows('SELECT * FROM uploads').length, 0);
  assert.deepEqual(rows('PRAGMA foreign_key_check'), []);
  sql.close();
  console.log('SQLite: chuyển dữ liệu, ảnh, nhãn, phiếu, quyền, hàng đợi và khôi phục đạt.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
