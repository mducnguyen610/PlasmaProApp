// Cơ sở dữ liệu cục bộ. Bản AppData và các bảng nghiên cứu được ghi trong cùng giao dịch.
export const schemaV1 = `
CREATE TABLE app_state (
  id INTEGER PRIMARY KEY CHECK(id=1),
  payload TEXT NOT NULL
);
CREATE TABLE subjects (
  subject_id TEXT PRIMARY KEY NOT NULL,
  research_code TEXT NOT NULL UNIQUE
);
CREATE TABLE consents (
  consent_id TEXT PRIMARY KEY NOT NULL,
  subject_id TEXT NOT NULL REFERENCES subjects,
  revision INTEGER NOT NULL CHECK(revision > 0),
  decision TEXT NOT NULL CHECK(decision IN ('granted','declined','withdrawn')),
  decided_at TEXT,
  evidence_ref TEXT NOT NULL,
  UNIQUE(subject_id, revision)
);
CREATE TABLE wounds (
  wound_id TEXT PRIMARY KEY NOT NULL,
  subject_id TEXT NOT NULL REFERENCES subjects,
  wound_code TEXT NOT NULL,
  location_code TEXT,
  UNIQUE(subject_id, wound_code)
);
CREATE TABLE images (
  image_id TEXT PRIMARY KEY NOT NULL,
  wound_id TEXT NOT NULL REFERENCES wounds,
  local_code TEXT NOT NULL,
  local_uri TEXT NOT NULL,
  captured_at TEXT,
  source TEXT NOT NULL CHECK(source IN ('doctor','patient','legacy','demo')),
  frame_fit TEXT NOT NULL CHECK(frame_fit IN ('within','beyond','closed','skipped','unknown')),
  excluded INTEGER NOT NULL DEFAULT 0 CHECK(excluded IN (0,1)),
  UNIQUE(image_id, wound_id),
  UNIQUE(wound_id, local_code)
);
CREATE TABLE ai_runs (
  run_id TEXT PRIMARY KEY NOT NULL,
  image_id TEXT NOT NULL REFERENCES images,
  model_version TEXT,
  proposed_cm2 REAL CHECK(proposed_cm2 >= 0),
  ran_at TEXT,
  UNIQUE(run_id, image_id)
);
CREATE TABLE assessments (
  assessment_id TEXT PRIMARY KEY NOT NULL,
  wound_id TEXT NOT NULL REFERENCES wounds,
  image_id TEXT,
  catalog_version INTEGER NOT NULL CHECK(catalog_version > 0),
  results_json TEXT NOT NULL CHECK(json_valid(results_json) AND json_type(results_json)='array'),
  measure_version TEXT,
  tissue_version INTEGER,
  confirmed_at TEXT NOT NULL,
  FOREIGN KEY(image_id, wound_id) REFERENCES images(image_id, wound_id),
  UNIQUE(assessment_id, image_id)
);
-- Một bản chụp dữ liệu cho mỗi lần sửa. Lưu bản mới kể cả khi chỉ đổi vùng mô.
CREATE TABLE labels (
  label_id TEXT PRIMARY KEY NOT NULL,
  image_id TEXT NOT NULL REFERENCES images,
  revision INTEGER NOT NULL CHECK(revision > 0),
  run_id TEXT,
  assessment_id TEXT,
  quality TEXT CHECK(quality IN ('pass','fail')),
  snapshot TEXT NOT NULL,
  label_json TEXT NOT NULL CHECK(json_valid(label_json) AND json_type(label_json)='object'),
  reference_cm2 REAL CHECK(reference_cm2 >= 0),
  tissue_state TEXT NOT NULL CHECK(tissue_state IN ('none','draft','confirmed')),
  tissue_version INTEGER,
  edited_by TEXT NOT NULL,
  edited_at TEXT,
  confirmed_at TEXT,
  confirmed_by TEXT,
  CHECK((confirmed_at IS NULL) = (confirmed_by IS NULL)),
  CHECK(confirmed_at IS NULL OR quality IS 'pass'),
  CHECK(tissue_state='none' OR tissue_version IS NOT NULL),
  UNIQUE(image_id, revision),
  FOREIGN KEY(run_id, image_id) REFERENCES ai_runs(run_id, image_id),
  FOREIGN KEY(assessment_id, image_id) REFERENCES assessments(assessment_id, image_id)
);
CREATE TABLE regions (
  label_id TEXT NOT NULL REFERENCES labels,
  region_id TEXT NOT NULL,
  tissue_code TEXT NOT NULL,
  draw_order INTEGER NOT NULL CHECK(draw_order >= 0),
  polygon_json TEXT NOT NULL CHECK(json_valid(polygon_json) AND json_type(polygon_json)='array'
                                   AND json_array_length(polygon_json) >= 3),
  PRIMARY KEY(label_id, region_id),
  UNIQUE(label_id, draw_order)
);
CREATE TABLE uploads (
  upload_id TEXT PRIMARY KEY NOT NULL,
  label_id TEXT NOT NULL UNIQUE REFERENCES labels,
  state TEXT NOT NULL CHECK(state IN ('pending','sending','retry','complete','blocked','withdrawn')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count >= 0),
  next_retry_at TEXT,
  last_error TEXT,
  png_file_id TEXT,
  json_file_id TEXT,
  received_at TEXT,
  CHECK(state <> 'complete' OR (png_file_id IS NOT NULL AND json_file_id IS NOT NULL
         AND png_file_id <> json_file_id AND received_at IS NOT NULL))
);
CREATE INDEX uploads_due ON uploads(state, next_retry_at);
CREATE INDEX images_wound ON images(wound_id);
-- Bộ lọc sơ bộ. Ứng dụng và nơi tiếp nhận còn phải kiểm tra quyền, đủ trường,
-- tính hợp lệ của nhãn và sự đồng ý mới nhất trước khi gửi, nhận hoặc xuất.
CREATE VIEW eligible_versions AS
SELECT i.image_id, l.label_id, l.revision, c.consent_id, w.subject_id
FROM images i JOIN wounds w ON w.wound_id=i.wound_id
JOIN labels l ON l.image_id=i.image_id
JOIN consents c ON c.subject_id=w.subject_id
WHERE i.excluded=0 AND i.frame_fit <> 'beyond' AND i.source='doctor'
  AND c.decision='granted' AND l.confirmed_at IS NOT NULL AND l.quality='pass'
  AND c.revision=(SELECT max(revision) FROM consents WHERE subject_id=w.subject_id)
  AND l.revision=(SELECT max(revision) FROM labels WHERE image_id=i.image_id);
CREATE VIEW ready_dataset AS
SELECT v.*, u.upload_id, u.png_file_id, u.json_file_id
FROM eligible_versions v JOIN uploads u ON u.label_id=v.label_id
WHERE u.state='complete';
PRAGMA user_version = 1;
`;

// Giữ yêu cầu rút riêng kể cả khi mất phản hồi của lần gửi hoặc bác sĩ xác nhận lại.
export const schemaV2 = `
CREATE TABLE upload_withdrawals (
  upload_id TEXT PRIMARY KEY NOT NULL,
  actor_id TEXT NOT NULL,
  next_retry_at TEXT
);
CREATE TRIGGER withdraw_upload AFTER UPDATE OF state ON uploads
WHEN NEW.state='blocked' AND OLD.state<>'blocked' AND OLD.attempt_count>0
BEGIN
  INSERT OR IGNORE INTO upload_withdrawals(upload_id,actor_id)
  SELECT OLD.upload_id,confirmed_by FROM labels WHERE label_id=OLD.label_id;
END;
PRAGMA user_version = 2;
`;
