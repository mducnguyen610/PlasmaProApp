-- Câu hỏi lâm sàng ngoài phiếu đánh giá (src/lib/assessment/clinicalQuestions.ts) và các giới hạn đơn giản cho ảnh, phiếu.

-- Mỗi lần lưu là một dòng mới, dòng có seq lớn nhất đang có hiệu lực. Câu hỏi trước khi kê nằm trong treatment_plan.extra.checks.
CREATE TABLE clinical_form (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  patient_id uuid NOT NULL REFERENCES patient (id),
  kind text NOT NULL CHECK (kind IN ('patient', 'wound', 'session', 'outcome')),
  wound_id uuid,
  session_id uuid,
  -- Phiên bản bộ câu hỏi lúc trả lời (QUESTION_VERSION). Mã câu và mã lựa chọn giải nghĩa theo phiên bản này.
  question_version integer NOT NULL CHECK (question_version > 0),
  answers jsonb NOT NULL CHECK (jsonb_typeof(answers) = 'object'),
  recorded_by uuid NOT NULL,
  recorder_role text NOT NULL GENERATED ALWAYS AS ('doctor') STORED,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (wound_id, patient_id) REFERENCES wound (id, patient_id),
  FOREIGN KEY (session_id, patient_id) REFERENCES treatment_session (id, patient_id),
  FOREIGN KEY (recorded_by, recorder_role) REFERENCES account (id, role),
  CHECK (kind <> 'patient' OR wound_id IS NULL),
  CHECK (kind NOT IN ('wound', 'outcome') OR wound_id IS NOT NULL),
  CHECK ((kind = 'session') = (session_id IS NOT NULL))
);
CREATE INDEX ON clinical_form (patient_id, seq);
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON clinical_form FOR EACH STATEMENT EXECUTE FUNCTION reject_change();

-- NOT VALID: dòng cũ được giữ, dòng mới và lần sửa sau phải đúng. Quy tắc phụ thuộc danh mục nằm ở API (src/lib/assessment/recordRules.ts).
ALTER TABLE wound_image
  ADD CONSTRAINT wound_image_size_limit CHECK (width <= 20000 AND height <= 20000) NOT VALID,
  ADD CONSTRAINT wound_image_captured_range CHECK (captured_at >= '2020-01-01T00:00:00Z' AND captured_at <= uploaded_at + interval '10 minutes') NOT VALID;
ALTER TABLE capture_set
  ADD CONSTRAINT capture_set_captured_range CHECK (captured_at >= '2020-01-01T00:00:00Z' AND captured_at <= created_at + interval '10 minutes') NOT VALID;
ALTER TABLE evaluation
  ADD CONSTRAINT evaluation_evaluated_range CHECK (evaluated_at >= '2020-01-01T00:00:00Z' AND evaluated_at <= created_at + interval '10 minutes') NOT VALID,
  ADD CONSTRAINT evaluation_area_limit CHECK (area_cm2 <= 100000) NOT VALID;

-- Không có dòng cũ nào sai thì coi ràng buộc là đã kiểm.
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conrelid::regclass AS tbl, conname FROM pg_constraint
    WHERE contype = 'c' AND NOT convalidated AND connamespace = 'public'::regnamespace LOOP
    BEGIN
      EXECUTE format('ALTER TABLE %s VALIDATE CONSTRAINT %I', c.tbl, c.conname);
    EXCEPTION WHEN check_violation THEN
      RAISE NOTICE 'Bảng % còn dòng cũ không đạt %', c.tbl, c.conname;
    END;
  END LOOP;
END $$;
