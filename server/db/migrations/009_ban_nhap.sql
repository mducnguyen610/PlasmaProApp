-- Phần bác sĩ đang nhập dở: bộ ảnh, phiếu đánh giá, phác đồ. Không phải hồ sơ: không vào biểu đồ, bệnh nhân và bác sĩ khác không thấy.
-- id do ứng dụng sinh nên khóa kèm bác sĩ: mã của tài khoản này không đụng và không lộ mã của tài khoản khác.
CREATE TABLE draft (
  doctor_id uuid NOT NULL,
  doctor_role text NOT NULL GENERATED ALWAYS AS ('doctor') STORED,
  kind text NOT NULL CHECK (kind IN ('capture', 'evaluation', 'plan')),
  id text NOT NULL,
  patient_id uuid REFERENCES patient (id),
  wound_id uuid,
  -- Phạm vi công việc: mỗi bộ ảnh, mỗi phiếu, mỗi vết một nháp đang mở.
  scope text NOT NULL,
  -- Mã của lần lưu gần nhất, ứng dụng sinh. Lần lưu sau phải nêu mã nó dựa vào.
  revision uuid NOT NULL,
  content jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Đã bỏ hoặc đã lưu thành hồ sơ: xóa nội dung, giữ mã để máy khác không tạo lại nháp này.
  closed_at timestamptz,
  PRIMARY KEY (doctor_id, kind, id),
  FOREIGN KEY (doctor_id, doctor_role) REFERENCES account (id, role),
  FOREIGN KEY (wound_id, patient_id) REFERENCES wound (id, patient_id),
  CHECK (wound_id IS NULL OR patient_id IS NOT NULL),
  CHECK ((content IS NULL) = (closed_at IS NOT NULL)),
  CHECK (content IS NULL OR jsonb_typeof(content) = 'object')
);
CREATE UNIQUE INDEX ON draft (doctor_id, kind, scope) WHERE closed_at IS NULL;

-- Tệp ảnh của nháp bộ ảnh. Tệp không đổi nội dung: chụp lại thì là khóa mới.
CREATE TABLE draft_file (
  doctor_id uuid NOT NULL,
  kind text NOT NULL,
  draft_id text NOT NULL,
  key text NOT NULL,
  storage_key text NOT NULL UNIQUE,
  mime text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  purged_at timestamptz,
  PRIMARY KEY (doctor_id, kind, draft_id, key),
  FOREIGN KEY (doctor_id, kind, draft_id) REFERENCES draft (doctor_id, kind, id),
  CHECK (purged_at IS NULL OR removed_at IS NOT NULL)
);
CREATE INDEX ON draft_file (removed_at) WHERE removed_at IS NOT NULL AND purged_at IS NULL;

GRANT UPDATE ON draft, draft_file TO plasma_app;
