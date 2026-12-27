-- Bản ghi máy chủ không nhận được giữ lại chờ bác sĩ; giờ xảy ra của báo cáo; chặn giá trị không bao giờ đúng.

-- 1. Nội dung gốc điện thoại gửi lên mà máy chủ không ghi được vào hồ sơ. Không tính vào tiến độ, không vào gói nghiên cứu,
-- cho tới khi bác sĩ phụ trách nhận. Dòng đã xử lý vẫn giữ để đối chiếu.
CREATE TABLE held_change (
  -- Mã thay đổi do điện thoại sinh: gửi lại không tạo dòng thứ hai.
  change_id uuid PRIMARY KEY,
  patient_id uuid NOT NULL REFERENCES patient (id),
  account_id uuid NOT NULL REFERENCES account (id),
  type text NOT NULL CHECK (type <> ''),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  -- Mã lý do cho máy đọc, câu lý do cho người đọc.
  reason text NOT NULL CHECK (reason <> ''),
  message text NOT NULL,
  -- Giờ điện thoại trừ giờ máy chủ lúc gửi, tính bằng giây. Trống khi ứng dụng không gửi giờ.
  clock_skew_sec integer,
  received_at timestamptz NOT NULL DEFAULT now(),
  resolution text CHECK (resolution IN ('accepted', 'dismissed')),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES account (id),
  note text CHECK (btrim(note) <> ''),
  CHECK (num_nonnulls(resolution, resolved_at, resolved_by) IN (0, 3)),
  CHECK (resolution <> 'dismissed' OR note IS NOT NULL)
);
CREATE INDEX ON held_change (patient_id, received_at) WHERE resolution IS NULL;
CREATE TRIGGER t_no_delete BEFORE DELETE OR TRUNCATE ON held_change FOR EACH STATEMENT EXECUTE FUNCTION reject_delete();
-- Chỉ phần xử lý sửa được, nội dung gốc thì không.
GRANT UPDATE (resolution, resolved_at, resolved_by, note) ON held_change TO plasma_app;

ALTER TABLE notification DROP CONSTRAINT notification_kind_check,
  ADD CONSTRAINT notification_kind_check CHECK (kind IN ('plan_new', 'plan_changed', 'report_new', 'device_error', 'change_held'));

-- 2. created_at là giờ máy chủ nhận. Hai giờ dưới đây theo điện thoại, giữ nguyên dù đáng ngờ; báo cáo cũ để trống.
ALTER TABLE symptom_report
  ADD COLUMN occurred_at timestamptz,
  ADD COLUMN recorded_at timestamptz,
  ADD COLUMN clock_skew_sec integer;

-- 3. NOT VALID: dòng cũ giữ nguyên, dòng mới phải đúng.
ALTER TABLE treatment_session
  ADD CONSTRAINT treatment_session_has_run CHECK (status <> 'completed' OR duration_sec > 0) NOT VALID,
  ADD CONSTRAINT treatment_session_started_after_2020 CHECK (started_at >= '2020-01-01T00:00:00Z') NOT VALID;
ALTER TABLE device_link_log
  ADD CONSTRAINT device_link_log_has_device CHECK (device_id IS NOT NULL) NOT VALID,
  ADD CONSTRAINT device_link_log_after_2020 CHECK (at >= '2020-01-01T00:00:00Z') NOT VALID;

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

-- Chỉ kiểm lúc tạo: phác đồ cũ thiếu liều vẫn phải tạm dừng và kết thúc được, nên không dùng CHECK.
CREATE FUNCTION require_plan_dose() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF num_nonnulls(NEW.dose_level, NEW.treatment_mode, NEW.duration_sec) < 3 OR btrim(NEW.treatment_mode) = '' THEN
    RAISE EXCEPTION 'Phác đồ phải có mức năng lượng, chế độ và thời gian mỗi lần điều trị.' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t_dose BEFORE INSERT ON treatment_plan FOR EACH ROW EXECUTE FUNCTION require_plan_dose();
