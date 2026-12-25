-- Bộ dữ liệu nghiên cứu đã đóng băng và các lần xuất.

CREATE TABLE dataset (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  name text NOT NULL CHECK (btrim(name) <> ''),
  created_by uuid NOT NULL REFERENCES account (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Đóng băng ảnh cùng đúng phiên bản nhãn lúc tạo bộ. Nhãn sửa sau đó không làm đổi bộ đã có.
CREATE TABLE dataset_item (
  dataset_id uuid NOT NULL REFERENCES dataset (id),
  seq integer NOT NULL CHECK (seq > 0),
  image_id uuid NOT NULL REFERENCES wound_image (id),
  label_version integer NOT NULL,
  -- Mã người bệnh trong bộ này, xếp ngẫu nhiên. Tệp xuất chỉ mang mã này, không mang mã hồ sơ.
  subject text NOT NULL,
  PRIMARY KEY (dataset_id, seq),
  UNIQUE (dataset_id, image_id),
  FOREIGN KEY (image_id, label_version) REFERENCES image_label (image_id, version)
);

CREATE TABLE dataset_export (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  dataset_id uuid NOT NULL REFERENCES dataset (id),
  exported_by uuid NOT NULL REFERENCES account (id),
  exported_at timestamptz NOT NULL DEFAULT now(),
  -- Số thứ tự các ảnh thật sự có trong tệp, để truy được ảnh nào đã ra ngoài trước khi rút đồng ý.
  items integer[] NOT NULL,
  dropped integer NOT NULL CHECK (dropped >= 0)
);
CREATE INDEX ON dataset_export (dataset_id, exported_at DESC);

CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON dataset FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON dataset_item FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON dataset_export FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
