-- Phiếu đánh giá. Phiếu giữ nguyên mã khi sửa, bản cũ tự chuyển vào evaluation_revision.

CREATE TABLE evaluation (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  client_ref text,
  patient_id uuid NOT NULL,
  wound_id uuid NOT NULL,
  visit_id uuid,
  capture_set_id uuid,
  image_id uuid,
  doctor_id uuid NOT NULL,
  doctor_role text NOT NULL GENERATED ALWAYS AS ('doctor') STORED,
  evaluated_at timestamptz NOT NULL,
  -- Ba kiểu phiếu của ứng dụng: criteria (danh mục dùng chung), labels (nhãn cố định), dept_template (mẫu của khoa).
  form_kind text NOT NULL CHECK (form_kind IN ('criteria', 'labels', 'dept_template')),
  catalog_version text NOT NULL,
  -- Nội dung từng tiêu chí, kèm tên và phiên bản lúc lưu. Bộ tiêu chí chưa chốt nên chưa tách cột.
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  -- Vị trí, nguyên nhân, kết quả AI và số đo tại thời điểm đánh giá.
  snapshot jsonb,
  area_cm2 numeric(10, 4) CHECK (area_cm2 >= 0),
  trend text NOT NULL DEFAULT 'insufficient' CHECK (trend IN ('improving', 'stable', 'worsening', 'insufficient')),
  severity text CHECK (severity IN ('mild', 'moderate', 'severe')),
  next_review date,
  visible_to_patient boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1,
  updated_by uuid NOT NULL REFERENCES account (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Mỗi bộ ảnh có tối đa một phiếu đang hiệu lực.
  UNIQUE (capture_set_id),
  FOREIGN KEY (wound_id, patient_id) REFERENCES wound (id, patient_id),
  FOREIGN KEY (visit_id, patient_id) REFERENCES visit (id, patient_id),
  FOREIGN KEY (capture_set_id, patient_id, wound_id) REFERENCES capture_set (id, patient_id, wound_id),
  FOREIGN KEY (image_id, patient_id, wound_id) REFERENCES wound_image (id, patient_id, wound_id),
  FOREIGN KEY (image_id, capture_set_id) REFERENCES wound_image (id, capture_set_id),
  FOREIGN KEY (doctor_id, doctor_role) REFERENCES account (id, role),
  CHECK (capture_set_id IS NULL OR image_id IS NOT NULL)
);
CREATE INDEX ON evaluation (wound_id, evaluated_at DESC);

CREATE TABLE evaluation_revision (
  evaluation_id uuid NOT NULL REFERENCES evaluation (id),
  revision integer NOT NULL,
  superseded_at timestamptz NOT NULL DEFAULT now(),
  superseded_by uuid NOT NULL REFERENCES account (id),
  -- Toàn bộ dòng phiếu trước khi sửa.
  data jsonb NOT NULL,
  PRIMARY KEY (evaluation_id, revision)
);

-- Phiếu chỉ gắn ảnh đại diện hiện hành của bộ đang dùng (cùng quy tắc với assessmentSourceProblem trong src/lib/capture/captureSet.ts).
CREATE FUNCTION check_evaluation_source() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s capture_set; im wound_image;
BEGIN
  IF NEW.image_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO im FROM wound_image WHERE id = NEW.image_id FOR SHARE;
  IF im.excluded_at IS NOT NULL THEN
    RAISE EXCEPTION 'Ảnh đã bị loại, không dùng để đánh giá' USING ERRCODE = 'check_violation';
  END IF;
  IF im.capture_set_id IS DISTINCT FROM NEW.capture_set_id THEN
    RAISE EXCEPTION 'Phiếu phải ghi đúng bộ ảnh của ảnh' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.capture_set_id IS NOT NULL THEN
    SELECT * INTO s FROM capture_set WHERE id = NEW.capture_set_id FOR SHARE;
    IF s.status <> 'complete' THEN
      RAISE EXCEPTION 'Bộ ảnh đã được thay bằng bộ chụp lại' USING ERRCODE = 'check_violation';
    END IF;
    IF s.representative_image_id <> NEW.image_id THEN
      RAISE EXCEPTION 'Phiếu phải gắn ảnh đại diện của bộ ảnh' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t_source_insert BEFORE INSERT ON evaluation FOR EACH ROW EXECUTE FUNCTION check_evaluation_source();
CREATE TRIGGER t_source_update BEFORE UPDATE ON evaluation FOR EACH ROW
  WHEN (OLD.image_id IS DISTINCT FROM NEW.image_id OR OLD.capture_set_id IS DISTINCT FROM NEW.capture_set_id)
  EXECUTE FUNCTION check_evaluation_source();

CREATE FUNCTION archive_evaluation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO evaluation_revision (evaluation_id, revision, superseded_by, data)
  VALUES (OLD.id, OLD.revision, NEW.updated_by, to_jsonb(OLD));
  NEW.revision := OLD.revision + 1;
  NEW.created_at := OLD.created_at;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER t_archive BEFORE UPDATE ON evaluation FOR EACH ROW EXECUTE FUNCTION archive_evaluation();
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON evaluation_revision FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
