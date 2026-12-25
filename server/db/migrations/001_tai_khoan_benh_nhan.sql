-- Tài khoản, phiên đăng nhập, bệnh nhân, đồng ý nghiên cứu, nhật ký.
-- Khóa chính là UUID. Ứng dụng có thể tự sinh UUID khi mất mạng rồi gửi lên. client_ref giữ mã cũ trên máy (ví dụ IMG0001),
-- mã đó có thể trùng giữa hai điện thoại nên không dùng làm khóa.

-- Tăng version và updated_at ở mỗi lần sửa. API so version để phát hiện hai người cùng sửa.
CREATE FUNCTION bump_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.version := OLD.version + 1;
  NEW.created_at := OLD.created_at;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- Bảng lịch sử: chỉ thêm.
CREATE FUNCTION reject_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Bảng % chỉ được thêm, không được sửa hoặc xóa', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END $$;

CREATE TABLE department (
  code text PRIMARY KEY,
  name text NOT NULL
);

CREATE SEQUENCE patient_code_seq;
CREATE FUNCTION next_patient_code() RETURNS text LANGUAGE sql VOLATILE AS $$
  SELECT 'BN' || lpad(n::text, greatest(3, length(n::text)), '0') FROM (SELECT nextval('patient_code_seq') AS n) s
$$;

CREATE TABLE account (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  role text NOT NULL CHECK (role IN ('doctor', 'patient', 'admin')),
  name text NOT NULL CHECK (btrim(name) <> ''),
  username text NOT NULL CHECK (username = lower(btrim(username)) AND username <> ''),
  title text,
  email text,
  -- NULL là chưa đặt mật khẩu, chưa đăng nhập được. Chỉ nhận chuỗi băm Argon2id.
  password_hash text CHECK (password_hash LIKE '$argon2id$%'),
  pending_approval boolean NOT NULL DEFAULT false,
  locked boolean NOT NULL DEFAULT false,
  -- Tăng khi khóa tài khoản hoặc đổi mật khẩu để các phiên cũ mất hiệu lực.
  token_version integer NOT NULL DEFAULT 0,
  terms_version text,
  terms_accepted_at timestamptz,
  onboarding_done_at timestamptz,
  research_access boolean NOT NULL DEFAULT false,
  department_code text REFERENCES department (code),
  template_editor boolean NOT NULL DEFAULT false,
  patient_id uuid UNIQUE,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (username),
  UNIQUE (id, role),
  CHECK ((role = 'patient') = (patient_id IS NOT NULL))
);

-- Mã kích hoạt dùng một lần do bác sĩ cấp cho bệnh nhân.
CREATE TABLE account_activation (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  account_id uuid NOT NULL REFERENCES account (id),
  code_hash text NOT NULL,
  issued_by uuid NOT NULL REFERENCES account (id),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON account_activation (account_id);

-- Mỗi thiết bị đăng nhập là một phiên. Chỉ lưu bản băm của refresh token.
CREATE TABLE auth_session (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  account_id uuid NOT NULL REFERENCES account (id),
  refresh_hash bytea NOT NULL UNIQUE CHECK (octet_length(refresh_hash) = 32),
  device_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoke_reason text,
  CHECK (expires_at > created_at),
  CHECK (revoke_reason IS NULL OR revoked_at IS NOT NULL)
);
CREATE INDEX ON auth_session (account_id) WHERE revoked_at IS NULL;

CREATE TABLE patient (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  client_ref text,
  code text NOT NULL UNIQUE DEFAULT next_patient_code(),
  research_code text NOT NULL UNIQUE DEFAULT 'RS-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 12)),
  -- code_only: hồ sơ của bản thu thập ảnh, không lưu thông tin nhận dạng.
  identity_mode text NOT NULL DEFAULT 'full' CHECK (identity_mode IN ('full', 'code_only')),
  name text,
  birth_date date CHECK (birth_date >= DATE '1900-01-01'),
  -- Chỉ dùng cho hồ sơ cũ thiếu ngày sinh đầy đủ.
  birth_year smallint CHECK (birth_year >= 1900),
  sex text CHECK (sex IN ('male', 'female')),
  phone text,
  doctor_id uuid NOT NULL,
  -- Cột cố định để khóa ngoại bên dưới chỉ nhận tài khoản bác sĩ.
  doctor_role text NOT NULL GENERATED ALWAYS AS ('doctor') STORED,
  archived_at timestamptz,
  archived_by uuid REFERENCES account (id),
  archive_reason text,
  archive_effective_date date,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (doctor_id, doctor_role) REFERENCES account (id, role),
  CHECK (identity_mode = 'full' OR num_nonnulls(name, birth_date, birth_year, sex, phone) = 0),
  CHECK (identity_mode = 'code_only' OR btrim(coalesce(name, '')) <> ''),
  CHECK (archived_at IS NULL OR (archived_by IS NOT NULL AND btrim(coalesce(archive_reason, '')) <> ''))
);
CREATE INDEX ON patient (doctor_id);
ALTER TABLE account ADD FOREIGN KEY (patient_id) REFERENCES patient (id);

-- Tuổi và giới tại thời điểm ghi, dùng cho hồ sơ code_only.
CREATE TABLE patient_demographic (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  patient_id uuid NOT NULL REFERENCES patient (id),
  age smallint NOT NULL CHECK (age BETWEEN 0 AND 130),
  sex text NOT NULL CHECK (sex IN ('male', 'female', 'unknown')),
  recorded_on date NOT NULL,
  recorded_by uuid NOT NULL REFERENCES account (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON patient_demographic (patient_id);

-- Mỗi lần đồng ý hoặc rút lại là một dòng. Trạng thái hiện tại là dòng có seq lớn nhất.
CREATE TABLE research_consent (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id uuid NOT NULL REFERENCES patient (id),
  granted boolean NOT NULL,
  method text NOT NULL CHECK (method IN ('in_app', 'paper')),
  form_code text,
  recorded_by uuid NOT NULL REFERENCES account (id),
  effective_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (method <> 'paper' OR NOT granted OR btrim(coalesce(form_code, '')) <> '')
);
CREATE INDEX ON research_consent (patient_id, seq DESC);

CREATE VIEW patient_consent_current AS
SELECT p.id AS patient_id, coalesce(c.granted, false) AS granted, c.effective_at
FROM patient p
LEFT JOIN LATERAL (
  SELECT granted, effective_at FROM research_consent r WHERE r.patient_id = p.id ORDER BY seq DESC LIMIT 1
) c ON true;

CREATE TABLE audit_log (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid REFERENCES account (id),
  action text NOT NULL,
  patient_id uuid REFERENCES patient (id),
  target_type text,
  target_id uuid,
  before jsonb,
  after jsonb,
  detail text
);
CREATE INDEX ON audit_log (patient_id, seq DESC);

CREATE TRIGGER t_version BEFORE UPDATE ON account FOR EACH ROW EXECUTE FUNCTION bump_version();
CREATE TRIGGER t_version BEFORE UPDATE ON patient FOR EACH ROW EXECUTE FUNCTION bump_version();
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON research_consent FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON patient_demographic FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_log FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
