-- Thiết bị, phác đồ, phiên điều trị, báo cáo, nhật ký gửi máy và dòng thay đổi để đồng bộ.

CREATE TABLE device (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  code text NOT NULL UNIQUE,
  serial text NOT NULL UNIQUE,
  model text NOT NULL,
  lifecycle text NOT NULL DEFAULT 'ready' CHECK (lifecycle IN ('ready', 'in_use', 'returned', 'disinfected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE device_assignment (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  device_id uuid NOT NULL REFERENCES device (id),
  patient_id uuid NOT NULL REFERENCES patient (id),
  assigned_by uuid NOT NULL REFERENCES account (id),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  returned_at timestamptz,
  returned_by uuid REFERENCES account (id),
  CHECK ((returned_at IS NULL) = (returned_by IS NULL))
);
-- Mỗi máy tối đa một lần giao chưa thu hồi; mỗi bệnh nhân giữ tối đa một máy.
CREATE UNIQUE INDEX ON device_assignment (device_id) WHERE returned_at IS NULL;
CREATE UNIQUE INDEX ON device_assignment (patient_id) WHERE returned_at IS NULL;

CREATE TABLE treatment_plan (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  plan_key uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  patient_id uuid NOT NULL REFERENCES patient (id),
  wound_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('scheduled', 'active', 'paused', 'expired', 'ended')),
  title text,
  start_date date NOT NULL,
  end_date date NOT NULL CHECK (end_date >= start_date),
  effective_from date NOT NULL,
  sessions_per_day integer CHECK (sessions_per_day BETWEEN 1 AND 24),
  min_interval_min integer CHECK (min_interval_min BETWEEN 0 AND 1440),
  duration_sec integer CHECK (duration_sec BETWEEN 1 AND 36000),
  dose_level numeric,
  treatment_mode text,
  phases jsonb,
  notes text NOT NULL DEFAULT '',
  reason text NOT NULL CHECK (btrim(reason) <> ''),
  created_by uuid NOT NULL REFERENCES account (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  patient_ack_at timestamptz,
  superseded_by uuid REFERENCES treatment_plan (id) DEFERRABLE INITIALLY DEFERRED,
  UNIQUE (plan_key, version),
  UNIQUE (id, patient_id),
  FOREIGN KEY (wound_id, patient_id) REFERENCES wound (id, patient_id)
);
-- Mỗi vết thương tối đa một phiên bản đang áp dụng.
CREATE UNIQUE INDEX ON treatment_plan (wound_id) WHERE status IN ('active', 'paused');
CREATE INDEX ON treatment_plan (patient_id);

-- Phiên bản đã ban hành không sửa nội dung: chỉ đổi trạng thái, thời điểm bệnh nhân đọc và bản thay thế.
CREATE FUNCTION keep_plan_content() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR (to_jsonb(NEW) - '{status,patient_ack_at,superseded_by}'::text[]) IS DISTINCT FROM (to_jsonb(OLD) - '{status,patient_ack_at,superseded_by}'::text[]) THEN
    RAISE EXCEPTION 'Phiên bản phác đồ không được sửa. Tạo phiên bản mới.' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t_keep_content BEFORE UPDATE OR DELETE ON treatment_plan FOR EACH ROW EXECUTE FUNCTION keep_plan_content();

CREATE TABLE treatment_session (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  device_id uuid NOT NULL REFERENCES device (id),
  device_session_id text NOT NULL CHECK (device_session_id <> ''),
  patient_id uuid NOT NULL REFERENCES patient (id),
  wound_id uuid,
  plan_id uuid,
  started_at timestamptz NOT NULL,
  ended_at timestamptz CHECK (ended_at >= started_at),
  duration_sec integer NOT NULL CHECK (duration_sec >= 0),
  energy_wh numeric CHECK (energy_wh >= 0),
  status text NOT NULL CHECK (status IN ('completed', 'interrupted', 'over_limit', 'unknown')),
  source text NOT NULL CHECK (source IN ('device', 'manual', 'simulated')),
  end_state text CHECK (end_state IN ('done', 'stopped', 'error')),
  stop_cause text CHECK (stop_cause = 'patient_stop'),
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (device_id, device_session_id),
  UNIQUE (id, patient_id),
  FOREIGN KEY (wound_id, patient_id) REFERENCES wound (id, patient_id),
  FOREIGN KEY (plan_id, patient_id) REFERENCES treatment_plan (id, patient_id)
);
CREATE INDEX ON treatment_session (patient_id, started_at DESC);
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON treatment_session FOR EACH STATEMENT EXECUTE FUNCTION reject_change();

CREATE TABLE session_note (
  session_id uuid PRIMARY KEY,
  patient_id uuid NOT NULL,
  pain_before integer CHECK (pain_before BETWEEN 0 AND 10),
  pain_after integer CHECK (pain_after BETWEEN 0 AND 10),
  burning boolean,
  stinging boolean,
  redness_next_day boolean,
  swelling_next_day boolean,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (session_id, patient_id) REFERENCES treatment_session (id, patient_id)
);

CREATE TABLE symptom_report (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  patient_id uuid NOT NULL REFERENCES patient (id),
  kind text NOT NULL CHECK (kind IN ('symptom', 'device')),
  content text NOT NULL CHECK (btrim(content) <> ''),
  pain_level integer CHECK (pain_level BETWEEN 0 AND 10),
  wound_id uuid,
  device_id uuid REFERENCES device (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz,
  handled_by uuid REFERENCES account (id),
  FOREIGN KEY (wound_id, patient_id) REFERENCES wound (id, patient_id)
);
CREATE INDEX ON symptom_report (patient_id, created_at DESC);

CREATE TABLE device_link_log (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  patient_id uuid NOT NULL REFERENCES patient (id),
  plan_id uuid NOT NULL,
  device_id uuid REFERENCES device (id),
  account_id uuid NOT NULL REFERENCES account (id),
  at timestamptz NOT NULL DEFAULT now(),
  transport text NOT NULL,
  result text NOT NULL,
  attempts integer NOT NULL CHECK (attempts > 0),
  code text,
  FOREIGN KEY (plan_id, patient_id) REFERENCES treatment_plan (id, patient_id)
);
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON device_link_log FOR EACH STATEMENT EXECUTE FUNCTION reject_change();

-- Dòng thay đổi: điện thoại kéo các dòng có seq lớn hơn lần kéo trước. change_id là mã điện thoại gửi lên (nếu có).
CREATE TABLE sync_change (
  change_id uuid PRIMARY KEY DEFAULT uuidv7(),
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  entity text NOT NULL,
  entity_id uuid NOT NULL,
  patient_id uuid NOT NULL REFERENCES patient (id),
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON sync_change (patient_id, seq);

CREATE FUNCTION record_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  r jsonb := to_jsonb(NEW);
  cid uuid := nullif(current_setting('app.change_id', true), '')::uuid;
BEGIN
  -- Các giao dịch ghi lần lượt: seq nhỏ hơn không bao giờ xuất hiện sau seq lớn hơn, nên lần kéo sau không sót dòng.
  PERFORM pg_advisory_xact_lock(hashtext('plasma-sync'));
  INSERT INTO sync_change (change_id, entity, entity_id, patient_id)
  VALUES (coalesce(cid, uuidv7()), TG_TABLE_NAME, coalesce(r->>'id', r->>'session_id')::uuid,
          CASE WHEN TG_TABLE_NAME = 'patient' THEN (r->>'id')::uuid ELSE (r->>'patient_id')::uuid END);
  PERFORM set_config('app.change_id', '', true);
  RETURN NULL;
END $$;

CREATE TRIGGER t_sync AFTER INSERT OR UPDATE ON patient FOR EACH ROW EXECUTE FUNCTION record_change();
CREATE TRIGGER t_sync AFTER INSERT OR UPDATE ON wound FOR EACH ROW EXECUTE FUNCTION record_change();
CREATE TRIGGER t_sync AFTER INSERT OR UPDATE ON treatment_plan FOR EACH ROW EXECUTE FUNCTION record_change();
CREATE TRIGGER t_sync AFTER INSERT ON treatment_session FOR EACH ROW EXECUTE FUNCTION record_change();
CREATE TRIGGER t_sync AFTER INSERT OR UPDATE ON session_note FOR EACH ROW EXECUTE FUNCTION record_change();
CREATE TRIGGER t_sync AFTER INSERT OR UPDATE ON symptom_report FOR EACH ROW EXECUTE FUNCTION record_change();
CREATE TRIGGER t_sync AFTER INSERT ON device_link_log FOR EACH ROW EXECUTE FUNCTION record_change();

INSERT INTO sync_change (entity, entity_id, patient_id) SELECT 'patient', id, id FROM patient;
INSERT INTO sync_change (entity, entity_id, patient_id) SELECT 'wound', id, patient_id FROM wound;
