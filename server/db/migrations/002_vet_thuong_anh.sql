-- Vết thương, lượt khám, bộ ảnh, ảnh, kết quả AI, nhãn, số đo.
-- patient_id lặp lại ở các bảng con có chủ đích: khóa ngoại ghép buộc ảnh, bộ ảnh, lượt khám và vết thương cùng một bệnh nhân.

CREATE TABLE wound (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  client_ref text,
  patient_id uuid NOT NULL REFERENCES patient (id),
  code text NOT NULL,
  location text NOT NULL,
  -- Mã theo danh mục trong src/lib/assessment/clinicalCatalog.ts. Danh mục còn thay đổi nên máy chủ kiểm, không CHECK ở đây.
  location_code jsonb,
  start_date date NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'awaiting_closure', 'follow_up', 'closed')),
  closure_check1 date,
  follow_up_from date,
  revisit_at timestamptz,
  onset_date date,
  onset_precision text CHECK (onset_precision IN ('day', 'month')),
  onset_unknown boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_id, code),
  UNIQUE (id, patient_id),
  CHECK (status <> 'awaiting_closure' OR closure_check1 IS NOT NULL),
  CHECK ((onset_date IS NULL) = (onset_precision IS NULL)),
  CHECK (NOT (onset_unknown AND onset_date IS NOT NULL))
);

-- Nguyên nhân: mỗi lần ghi là một dòng, dòng mới nhất đang áp dụng.
CREATE TABLE wound_cause (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  wound_id uuid NOT NULL REFERENCES wound (id),
  cause_group text NOT NULL,
  subtype text,
  confirmation text CHECK (confirmation IN ('confirmed', 'suspected', 'insufficient')),
  recorded_by uuid NOT NULL REFERENCES account (id),
  recorded_at timestamptz NOT NULL
);
CREATE INDEX ON wound_cause (wound_id, seq DESC);

-- Kết thúc, mở lại theo dõi vết; lưu trữ, khôi phục hồ sơ.
CREATE TABLE tracking_event (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id uuid NOT NULL UNIQUE DEFAULT uuidv7(),
  kind text NOT NULL CHECK (kind IN ('wound_end', 'wound_reopen', 'patient_archive', 'patient_restore')),
  patient_id uuid NOT NULL REFERENCES patient (id),
  wound_id uuid,
  recorded_by uuid NOT NULL REFERENCES account (id),
  recorded_at timestamptz NOT NULL,
  reason text NOT NULL CHECK (btrim(reason) <> ''),
  note text,
  effective_date date,
  before jsonb NOT NULL,
  undo_of uuid UNIQUE REFERENCES tracking_event (id),
  FOREIGN KEY (wound_id, patient_id) REFERENCES wound (id, patient_id),
  CHECK ((kind IN ('wound_end', 'wound_reopen')) = (wound_id IS NOT NULL))
);
CREATE INDEX ON tracking_event (patient_id, seq DESC);

CREATE TABLE visit (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  client_ref text,
  patient_id uuid NOT NULL REFERENCES patient (id),
  code text NOT NULL,
  started_at timestamptz NOT NULL,
  started_by uuid NOT NULL REFERENCES account (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (patient_id, code),
  UNIQUE (id, patient_id)
);

CREATE TABLE capture_set (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  client_ref text,
  patient_id uuid NOT NULL,
  wound_id uuid NOT NULL,
  visit_id uuid,
  doctor_id uuid NOT NULL,
  doctor_role text NOT NULL GENERATED ALWAYS AS ('doctor') STORED,
  -- Ảnh đại diện: nguồn đo và gán nhãn. Bắt buộc có và phải thuộc chính bộ này (khóa ngoại ở cuối tệp).
  representative_image_id uuid NOT NULL,
  cover_image_id uuid,
  captured_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'complete' CHECK (status IN ('complete', 'replaced')),
  replaced_by uuid,
  coverage_review jsonb,
  needs_reconfirm boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, patient_id, wound_id),
  FOREIGN KEY (wound_id, patient_id) REFERENCES wound (id, patient_id),
  FOREIGN KEY (visit_id, patient_id) REFERENCES visit (id, patient_id),
  FOREIGN KEY (doctor_id, doctor_role) REFERENCES account (id, role),
  FOREIGN KEY (replaced_by, patient_id, wound_id) REFERENCES capture_set (id, patient_id, wound_id) DEFERRABLE INITIALLY DEFERRED,
  CHECK (replaced_by IS NULL OR (status = 'replaced' AND replaced_by <> id))
);
CREATE INDEX ON capture_set (wound_id, captured_at DESC);

CREATE TABLE wound_image (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  client_ref text,
  patient_id uuid NOT NULL,
  wound_id uuid NOT NULL,
  visit_id uuid,
  -- Trống với ảnh bệnh nhân gửi và ảnh cũ trước khi có bộ ảnh.
  capture_set_id uuid,
  set_seq smallint CHECK (set_seq BETWEEN 1 AND 5),
  source text NOT NULL CHECK (source IN ('doctor', 'patient')),
  -- Tệp ảnh nằm ngoài cơ sở dữ liệu. storage_key không chứa họ tên.
  storage_key text NOT NULL UNIQUE,
  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),
  byte_size integer NOT NULL CHECK (byte_size > 0),
  mime text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/heic', 'image/webp')),
  width integer NOT NULL CHECK (width > 0),
  height integer NOT NULL CHECK (height > 0),
  captured_at timestamptz,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  uploaded_by uuid NOT NULL REFERENCES account (id),
  -- Metadata lúc chụp (CaptureMetadata trong src/lib/capture/types.ts).
  capture jsonb,
  frame_fit text CHECK (frame_fit IN ('within', 'beyond', 'closed', 'skipped')),
  -- Điểm chỉ vết, hướng đầu, đường đo dài rộng do bác sĩ đánh dấu.
  marks jsonb,
  excluded_at timestamptz,
  exclude_reason text,
  retake_requested text,
  replaces uuid,
  -- Bác sĩ duyệt cho bệnh nhân xem. Trống là bệnh nhân không thấy.
  shared_at timestamptz,
  shared_by uuid REFERENCES account (id),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, patient_id, wound_id),
  UNIQUE (id, capture_set_id),
  UNIQUE (capture_set_id, set_seq),
  FOREIGN KEY (wound_id, patient_id) REFERENCES wound (id, patient_id),
  FOREIGN KEY (visit_id, patient_id) REFERENCES visit (id, patient_id),
  FOREIGN KEY (capture_set_id, patient_id, wound_id) REFERENCES capture_set (id, patient_id, wound_id) DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY (replaces, patient_id, wound_id) REFERENCES wound_image (id, patient_id, wound_id),
  CHECK ((capture_set_id IS NULL) = (set_seq IS NULL)),
  CHECK (capture_set_id IS NULL OR source = 'doctor'),
  CHECK ((shared_at IS NULL) = (shared_by IS NULL)),
  CHECK (excluded_at IS NULL OR btrim(coalesce(exclude_reason, '')) <> '')
);
CREATE INDEX ON wound_image (wound_id, captured_at DESC);

ALTER TABLE capture_set
  ADD FOREIGN KEY (representative_image_id, id) REFERENCES wound_image (id, capture_set_id) DEFERRABLE INITIALLY DEFERRED,
  ADD FOREIGN KEY (cover_image_id, id) REFERENCES wound_image (id, capture_set_id) DEFERRABLE INITIALLY DEFERRED;

-- Kết quả AI giữ nguyên như mô hình trả về, tách khỏi số đo và nhãn của bác sĩ.
CREATE TABLE ai_result (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  image_id uuid NOT NULL REFERENCES wound_image (id),
  kind text NOT NULL CHECK (kind IN ('detection', 'pwat')),
  model text NOT NULL,
  model_version text NOT NULL,
  found boolean NOT NULL,
  confidence numeric(5, 4) CHECK (confidence BETWEEN 0 AND 1),
  area_cm2 numeric(10, 4) CHECK (area_cm2 >= 0),
  -- detection: box, hull, areaFraction. pwat: điểm từng mục.
  output jsonb NOT NULL,
  computed_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (area_cm2 IS NULL OR (kind = 'detection' AND found))
);
CREATE INDEX ON ai_result (image_id, computed_at DESC);

-- Nhãn vùng vết. Mỗi lần lưu là một phiên bản mới, bản có version lớn nhất đang áp dụng.
CREATE TABLE image_label (
  image_id uuid NOT NULL REFERENCES wound_image (id),
  version integer NOT NULL CHECK (version >= 1),
  image_type text CHECK (image_type IN ('baseline', 'follow_up', 'post_session', 'data_collection')),
  outline jsonb,
  outline_source text CHECK (outline_source IN ('ai', 'ai_edited', 'seeded', 'manual')),
  traits jsonb NOT NULL DEFAULT '{}',
  note text,
  confidence text CHECK (confidence IN ('certain', 'uncertain')),
  quality text CHECK (quality IN ('pass', 'fail')),
  quality_reason text,
  confirmed boolean NOT NULL DEFAULT false,
  recorded_by uuid NOT NULL REFERENCES account (id),
  recorded_at timestamptz NOT NULL,
  PRIMARY KEY (image_id, version),
  CHECK (outline IS NULL OR jsonb_typeof(outline) = 'array'),
  -- Cùng điều kiện với missingForConfirm trong src/lib/images/imageLabel.ts, trừ đủ 5 tính chất do máy chủ kiểm.
  -- coalesce để giá trị trống không lọt qua CHECK.
  CHECK (NOT confirmed OR coalesce(
    image_type IS NOT NULL AND confidence IS NOT NULL AND quality = 'pass'
    AND CASE WHEN jsonb_typeof(outline) = 'array' THEN jsonb_array_length(outline) >= 3 END, false))
);

-- Vùng mô (mô hạt, biểu mô, giả mạc, hoại tử), phiên bản riêng với nhãn vùng vết.
CREATE TABLE tissue_label (
  image_id uuid NOT NULL REFERENCES wound_image (id),
  version integer NOT NULL CHECK (version >= 1),
  regions jsonb NOT NULL CHECK (jsonb_typeof(regions) = 'array'),
  confirmed boolean NOT NULL DEFAULT false,
  recorded_by uuid NOT NULL REFERENCES account (id),
  recorded_at timestamptz NOT NULL,
  PRIMARY KEY (image_id, version)
);

-- Số đo của bác sĩ. Bản ghi mới nhất của ảnh đang áp dụng.
CREATE TABLE measurement (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id uuid NOT NULL UNIQUE DEFAULT uuidv7(),
  image_id uuid NOT NULL REFERENCES wound_image (id),
  -- reference: đối chiếu với ảnh này. independent: đo trực tiếp trên vết, kèm ảnh chụp một phần. stamp: tính từ tem đã được bác sĩ chấp nhận.
  kind text NOT NULL CHECK (kind IN ('reference', 'independent', 'stamp')),
  -- Kết quả bác sĩ kiểm chứng AI.
  verification text CHECK (verification IN ('match', 'mismatch', 'no_result')),
  area_cm2 numeric(10, 4) CHECK (area_cm2 >= 0),
  length_cm numeric(6, 2) CHECK (length_cm > 0 AND length_cm <= 100),
  width_cm numeric(6, 2) CHECK (width_cm > 0 AND width_cm <= 100),
  method text,
  -- stamp: góc tem, kích thước tem, phiên bản thuật toán.
  calibration jsonb,
  measured_by uuid NOT NULL REFERENCES account (id),
  measured_at timestamptz NOT NULL,
  CHECK (num_nonnulls(area_cm2, length_cm, width_cm) = 0 OR btrim(coalesce(method, '')) <> ''),
  CHECK (num_nonnulls(area_cm2, length_cm, width_cm, verification) > 0),
  CHECK (kind = 'reference' OR area_cm2 IS NOT NULL),
  CHECK (kind <> 'stamp' OR calibration IS NOT NULL)
);
CREATE INDEX ON measurement (image_id, seq DESC);

CREATE TRIGGER t_version BEFORE UPDATE ON wound FOR EACH ROW EXECUTE FUNCTION bump_version();
CREATE TRIGGER t_version BEFORE UPDATE ON capture_set FOR EACH ROW EXECUTE FUNCTION bump_version();
CREATE TRIGGER t_version BEFORE UPDATE ON wound_image FOR EACH ROW EXECUTE FUNCTION bump_version();

-- Tệp ảnh gốc không đổi sau khi lưu. Chụp lại thì tạo ảnh mới.
CREATE FUNCTION keep_original_image() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.storage_key, NEW.sha256, NEW.byte_size, NEW.mime, NEW.width, NEW.height)
     IS DISTINCT FROM (OLD.storage_key, OLD.sha256, OLD.byte_size, OLD.mime, OLD.width, OLD.height) THEN
    RAISE EXCEPTION 'Không được thay tệp của ảnh đã lưu' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t_original BEFORE UPDATE ON wound_image FOR EACH ROW EXECUTE FUNCTION keep_original_image();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['wound_cause', 'tracking_event', 'ai_result', 'image_label', 'tissue_label', 'measurement'] LOOP
    EXECUTE format('CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()', t);
  END LOOP;
END $$;
