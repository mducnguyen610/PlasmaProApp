-- Chặn xóa dữ liệu lâm sàng, giữ nguồn gốc ảnh, giữ lịch sử ghi chú phiên và tách quyền của server.

CREATE FUNCTION reject_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Bảng % không được xóa', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['account', 'patient', 'wound', 'visit', 'capture_set', 'wound_image', 'evaluation',
                           'device_assignment', 'treatment_plan', 'session_note', 'symptom_report'] LOOP
    EXECUTE format('CREATE TRIGGER t_no_delete BEFORE DELETE OR TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_delete()', t);
  END LOOP;
END $$;

-- Không chỉ tệp: ảnh thuộc ai, chụp lúc nào, ai tải lên cũng không đổi sau khi lưu.
CREATE OR REPLACE FUNCTION keep_original_image() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.storage_key, NEW.sha256, NEW.byte_size, NEW.mime, NEW.width, NEW.height,
      NEW.patient_id, NEW.wound_id, NEW.capture_set_id, NEW.set_seq, NEW.source, NEW.captured_at, NEW.uploaded_at, NEW.uploaded_by)
     IS DISTINCT FROM
     (OLD.storage_key, OLD.sha256, OLD.byte_size, OLD.mime, OLD.width, OLD.height,
      OLD.patient_id, OLD.wound_id, OLD.capture_set_id, OLD.set_seq, OLD.source, OLD.captured_at, OLD.uploaded_at, OLD.uploaded_by) THEN
    RAISE EXCEPTION 'Không được thay tệp hoặc nguồn gốc của ảnh đã lưu' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;

-- Ghi chú sau phiên được sửa, bản trước đó được giữ lại.
CREATE TABLE session_note_revision (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES treatment_session (id),
  superseded_at timestamptz NOT NULL DEFAULT now(),
  data jsonb NOT NULL
);
CREATE INDEX ON session_note_revision (session_id, seq);
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON session_note_revision FOR EACH STATEMENT EXECUTE FUNCTION reject_change();

CREATE FUNCTION archive_session_note() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO session_note_revision (session_id, data) VALUES (OLD.session_id, to_jsonb(OLD));
  RETURN NEW;
END $$;
-- Gửi lại cùng nội dung không tạo bản cũ.
CREATE TRIGGER t_archive BEFORE UPDATE ON session_note FOR EACH ROW
  WHEN ((to_jsonb(OLD) - 'updated_at') IS DISTINCT FROM (to_jsonb(NEW) - 'updated_at'))
  EXECUTE FUNCTION archive_session_note();

-- Tên tài khoản bệnh nhân đã lệch với hồ sơ từ trước.
UPDATE account a SET name = p.name FROM patient p WHERE a.patient_id = p.id AND p.name IS NOT NULL AND a.name <> p.name;

-- Vai trò dùng chung cho cả cụm PostgreSQL nên có thể đã được tạo. Mật khẩu do db/migrate.mjs đặt.
DO $$
BEGIN
  CREATE ROLE plasma_app NOLOGIN;
EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
END $$;

GRANT USAGE ON SCHEMA public TO plasma_app;
GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO plasma_app;
REVOKE ALL ON schema_migration FROM plasma_app;
-- Chỉ những bảng server thật sự sửa hoặc khóa dòng. Không bảng nào được xóa.
GRANT UPDATE ON account, account_activation, auth_session, patient, wound, capture_set, wound_image, evaluation,
  device, device_assignment, treatment_plan, session_note, symptom_report TO plasma_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO plasma_app;
-- Bảng thêm sau này: đọc và thêm được ngay, muốn sửa thì migration đó phải cấp UPDATE.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT ON TABLES TO plasma_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO plasma_app;
