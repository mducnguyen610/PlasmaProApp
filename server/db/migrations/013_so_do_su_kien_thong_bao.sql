-- Lịch sử số đo, vùng mô, kết quả AI; sự kiện thiết bị; hàng đợi thông báo.

-- 1. Ứng dụng vẫn đọc wound_image.marks và wound_image.capture. Mỗi lần ghi hai cột đó, server gọi record_image_results
-- trong cùng giao dịch để chép phần đã đổi vào measurement, tissue_label, ai_result. Ba bảng này là lịch sử, chỉ thêm.

CREATE FUNCTION jsonb_number(v jsonb, lo numeric, hi numeric) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN jsonb_typeof(v) = 'number' THEN CASE WHEN v::numeric BETWEEN lo AND hi THEN v::numeric END END
$$;

-- Giá trị sai kiểu hoặc ngoài giới hạn bị bỏ qua: dữ liệu cũ không làm hỏng migration, dữ liệu mới đã được API kiểm.
CREATE FUNCTION record_image_results(p_image uuid, p_by uuid, p_at timestamptz) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  i wound_image;
  v jsonb; dims jsonb; review jsonb; found_wound jsonb; regions jsonb;
  area numeric; len numeric; wid numeric; confirmed_now boolean;
  last_tissue tissue_label;
BEGIN
  SELECT * INTO STRICT i FROM wound_image WHERE id = p_image;

  found_wound := i.capture->'wound';
  IF jsonb_typeof(found_wound) = 'object' THEN
    INSERT INTO ai_result (image_id, kind, model, model_version, found, confidence, area_cm2, output, computed_at)
    SELECT p_image, 'detection', n.model, n.version, true, round(jsonb_number(found_wound->'confidence', 0, 1), 4),
      round(jsonb_number(found_wound->'areaCm2', 0, 100000), 4), found_wound, coalesce(i.captured_at, i.uploaded_at)
    FROM (SELECT coalesce(nullif(btrim(found_wound->>'detector'), ''), 'không rõ') AS model, coalesce(nullif(btrim(found_wound->>'modelVersion'), ''), 'không rõ') AS version) n
    WHERE NOT EXISTS (SELECT 1 FROM ai_result a WHERE (a.image_id, a.kind, a.model, a.model_version) = (p_image, 'detection', n.model, n.version));
  END IF;

  -- Số đo và vùng mô là của bác sĩ. Ảnh bệnh nhân gửi có kèm marks cũng không tính.
  IF NOT EXISTS (SELECT 1 FROM account WHERE id = p_by AND role = 'doctor') THEN RETURN; END IF;

  v := i.marks->'verification'; dims := i.marks->'dims'; review := i.marks->'stampReview';
  area := round(jsonb_number(v->'referenceAreaCm2', 0, 100000), 4);
  len := round(jsonb_number(dims->'lengthCm', 0.005, 100), 2);
  wid := round(jsonb_number(dims->'widthCm', 0.005, 100), 2);

  INSERT INTO measurement (image_id, kind, verification, area_cm2, length_cm, width_cm, method, calibration, measured_by, measured_at)
  SELECT p_image, n.kind, n.verification, n.area, n.len, n.wid, n.method, n.calibration, p_by, p_at
  FROM (VALUES
    ('reference', CASE WHEN v->>'status' IN ('match', 'mismatch', 'no_result') THEN v->>'status' END, area, len, wid,
      CASE WHEN num_nonnulls(area, len, wid) > 0 THEN coalesce(nullif(concat_ws('; ',
        CASE WHEN area IS NOT NULL THEN nullif(btrim(v->>'referenceMethod'), '') END,
        CASE WHEN num_nonnulls(len, wid) > 0 THEN 'dài, rộng: ' || nullif(btrim(dims->>'method'), '') END), ''), 'Không ghi phương pháp') END,
      NULL::jsonb),
    ('independent', NULL, round(jsonb_number(i.marks->'independentArea'->'areaCm2', 0, 100000), 4), NULL, NULL,
      coalesce(nullif(btrim(i.marks->'independentArea'->>'method'), ''), 'Không ghi phương pháp'), NULL),
    -- Chỉ lấy số đo từ tem mà bác sĩ đã chấp nhận.
    ('stamp', NULL, CASE WHEN review->'accepted' = 'true' THEN round(jsonb_number(review->'areaCm2', 0, 100000), 4) END, NULL, NULL, 'Tem tham chiếu',
      jsonb_strip_nulls(jsonb_build_object('corners', i.marks->'stamp'->'corners', 'size', i.marks->'stamp'->'size', 'imageWidth', i.marks->'stamp'->'imageWidth',
        'imageHeight', i.marks->'stamp'->'imageHeight', 'algoVersion', coalesce(review->'version', i.marks->'stamp'->'algoVersion'))))
  ) n (kind, verification, area, len, wid, method, calibration)
  WHERE CASE WHEN n.kind = 'reference' THEN num_nonnulls(n.verification, n.area, n.len, n.wid) > 0 ELSE n.area IS NOT NULL END
    AND NOT EXISTS (
      SELECT 1 FROM (SELECT * FROM measurement WHERE image_id = p_image AND kind = n.kind ORDER BY seq DESC LIMIT 1) l
      WHERE (l.verification, l.area_cm2, l.length_cm, l.width_cm, l.method, l.calibration) IS NOT DISTINCT FROM (n.verification, n.area, n.len, n.wid, n.method, n.calibration));

  regions := i.marks->'tissue'->'regions';
  IF jsonb_typeof(regions) = 'array' THEN
    confirmed_now := coalesce(i.marks->'tissue'->'confirmedVersion' = i.marks->'tissue'->'version', false);
    SELECT * INTO last_tissue FROM tissue_label WHERE image_id = p_image ORDER BY version DESC LIMIT 1;
    -- Phiên bản do server đếm: ứng dụng xác nhận mà không đổi vùng thì không tăng số của nó.
    IF (last_tissue.version IS NOT NULL OR jsonb_array_length(regions) > 0)
      AND (last_tissue.regions, last_tissue.confirmed) IS DISTINCT FROM (regions, confirmed_now) THEN
      INSERT INTO tissue_label (image_id, version, regions, confirmed, recorded_by, recorded_at)
      VALUES (p_image, coalesce(last_tissue.version, 0) + 1, regions, confirmed_now, p_by, p_at);
    END IF;
  END IF;
END $$;

-- Ảnh đã lưu: chép bản đang có. Các lần sửa trước đó đã bị ghi đè nên không dựng lại được. Thời điểm lấy lúc tải ảnh lên.
SELECT count(record_image_results(i.id, coalesce(a.id, i.uploaded_by), i.uploaded_at))
FROM wound_image i LEFT JOIN account a ON a.id::text = coalesce(i.marks->'verification'->>'by', i.marks->'tissue'->>'updatedBy')
WHERE i.marks IS NOT NULL OR i.capture IS NOT NULL;

-- 2. Sự kiện thiết bị, do điện thoại đang nối máy ghi lại. Giao thức hiện chỉ báo trạng thái và lỗi chung (docs/thiet-ke/icd-usb-uart.md);
-- warning và reading để sẵn cho lúc firmware gửi được cảnh báo và thông số.
CREATE TABLE device_event (
  id uuid PRIMARY KEY,
  device_id uuid NOT NULL REFERENCES device (id),
  patient_id uuid NOT NULL REFERENCES patient (id),
  -- Mã phiên của máy, không phải khóa ngoại: sự kiện có thể tới trước bản ghi phiên.
  device_session_id text CHECK (device_session_id <> ''),
  kind text NOT NULL CHECK (kind IN ('connected', 'disconnected', 'signal_lost', 'device_error', 'warning', 'reading')),
  code text CHECK (btrim(code) <> ''),
  data jsonb CHECK (jsonb_typeof(data) = 'object'),
  source text NOT NULL CHECK (source IN ('device', 'simulated')),
  -- Giờ điện thoại. received_at là giờ máy chủ, muộn hơn nhiều khi mất mạng.
  at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid NOT NULL REFERENCES account (id),
  CHECK (kind <> 'reading' OR data IS NOT NULL)
);
CREATE INDEX ON device_event (patient_id, at DESC);
CREATE INDEX ON device_event (device_id, at DESC);
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON device_event FOR EACH STATEMENT EXECUTE FUNCTION reject_change();

-- 3. Thông báo. Ghi cùng giao dịch với việc gây ra nó, gửi sau. Không lưu nội dung lâm sàng: câu chữ suy từ kind.
CREATE TABLE notification (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  account_id uuid NOT NULL REFERENCES account (id),
  patient_id uuid NOT NULL REFERENCES patient (id),
  kind text NOT NULL CHECK (kind IN ('plan_new', 'plan_changed', 'report_new', 'device_error')),
  -- Phác đồ, báo cáo hoặc sự kiện liên quan, tùy kind.
  ref_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  -- none: không gửi đẩy. sent: dịch vụ gửi đã nhận, chưa chắc điện thoại đã hiện.
  push_state text NOT NULL DEFAULT 'none' CHECK (push_state IN ('none', 'pending', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  last_error text,
  CHECK ((push_state = 'sent') = (sent_at IS NOT NULL))
);
CREATE INDEX ON notification (account_id, created_at DESC);
CREATE INDEX ON notification (next_attempt_at) WHERE push_state = 'pending';
CREATE TRIGGER t_no_delete BEFORE DELETE OR TRUNCATE ON notification FOR EACH STATEMENT EXECUTE FUNCTION reject_delete();
GRANT UPDATE (read_at, push_state, attempts, next_attempt_at, sent_at, last_error) ON notification TO plasma_app;

-- Địa chỉ gửi đẩy của một điện thoại, gắn với phiên đăng nhập: đăng xuất hoặc bị khóa thì tự thôi nhận.
CREATE TABLE push_token (
  token text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES account (id),
  session_id uuid NOT NULL REFERENCES auth_session (id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Dịch vụ gửi báo địa chỉ không còn dùng.
  revoked_at timestamptz
);
CREATE INDEX ON push_token (account_id);
GRANT UPDATE ON push_token TO plasma_app;
