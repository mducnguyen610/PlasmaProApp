-- changeId gắn với tài khoản đã gửi: tài khoản khác dùng lại cùng mã không bị coi là gửi lại.
ALTER TABLE sync_change ADD COLUMN account_id uuid REFERENCES account (id);

CREATE OR REPLACE FUNCTION record_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := to_jsonb(NEW);
  cid uuid := nullif(current_setting('app.change_id', true), '')::uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('plasma-sync'));
  INSERT INTO sync_change (change_id, entity, entity_id, patient_id, account_id)
  VALUES (coalesce(cid, uuidv7()), TG_TABLE_NAME, coalesce(r->>'id', r->>'session_id')::uuid,
          CASE WHEN TG_TABLE_NAME = 'patient' THEN (r->>'id')::uuid ELSE (r->>'patient_id')::uuid END,
          CASE WHEN cid IS NOT NULL THEN nullif(current_setting('app.account_id', true), '')::uuid END);
  PERFORM set_config('app.change_id', '', true);
  RETURN NULL;
END $$;

-- Đổi bác sĩ phụ trách: phát lại toàn bộ dữ liệu của hồ sơ, để bác sĩ mới kéo tiếp từ seq đang có vẫn nhận đủ.
CREATE FUNCTION replay_patient() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('plasma-sync'));
  INSERT INTO sync_change (entity, entity_id, patient_id)
  SELECT entity, id, NEW.id FROM (
    SELECT 1 AS o, 'wound' AS entity, id FROM wound WHERE patient_id = NEW.id
    UNION ALL SELECT 2, 'treatment_plan', id FROM treatment_plan WHERE patient_id = NEW.id
    UNION ALL SELECT 3, 'treatment_session', id FROM treatment_session WHERE patient_id = NEW.id
    UNION ALL SELECT 4, 'session_note', session_id FROM session_note WHERE patient_id = NEW.id
    UNION ALL SELECT 5, 'symptom_report', id FROM symptom_report WHERE patient_id = NEW.id
    UNION ALL SELECT 6, 'device_link_log', id FROM device_link_log WHERE patient_id = NEW.id
  ) t ORDER BY o;
  RETURN NULL;
END $$;
CREATE TRIGGER t_replay AFTER UPDATE OF doctor_id ON patient FOR EACH ROW WHEN (OLD.doctor_id IS DISTINCT FROM NEW.doctor_id) EXECUTE FUNCTION replay_patient();
