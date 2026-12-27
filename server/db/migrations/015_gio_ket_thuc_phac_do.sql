-- Lúc bác sĩ kết thúc phác đồ. Trống khi phác đồ còn mở, hết hạn, hoặc phiên bản bị thay.
ALTER TABLE treatment_plan ADD COLUMN ended_at timestamptz,
  ADD CONSTRAINT treatment_plan_ended_at_check CHECK (ended_at IS NULL OR status = 'ended');

CREATE OR REPLACE FUNCTION keep_plan_content() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE fixed text[] := '{status,patient_ack_at,superseded_by,end_date,phases,extensions,ended_at}';
BEGIN
  IF TG_OP = 'DELETE' OR (to_jsonb(NEW) - fixed) IS DISTINCT FROM (to_jsonb(OLD) - fixed) THEN
    RAISE EXCEPTION 'Phiên bản phác đồ không được sửa. Tạo phiên bản mới.' USING ERRCODE = 'check_violation';
  END IF;
  -- Ngày kết thúc và giai đoạn chỉ đổi khi gia hạn: ngày chỉ lùi về sau, mỗi lần kèm đúng một dòng gia hạn.
  IF (NEW.end_date, NEW.phases) IS DISTINCT FROM (OLD.end_date, OLD.phases)
     AND NOT (NEW.end_date > OLD.end_date AND jsonb_array_length(NEW.extensions) = jsonb_array_length(OLD.extensions) + 1) THEN
    RAISE EXCEPTION 'Chỉ đổi ngày kết thúc bằng cách gia hạn.' USING ERRCODE = 'check_violation';
  END IF;
  IF jsonb_array_length(NEW.extensions) < jsonb_array_length(OLD.extensions) THEN
    RAISE EXCEPTION 'Không xóa lịch sử gia hạn.' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.ended_at IS NOT NULL AND NEW.ended_at IS DISTINCT FROM OLD.ended_at THEN
    RAISE EXCEPTION 'Giờ kết thúc phác đồ đã ghi không sửa được.' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- Phác đồ đã kết thúc trước đây: nhật ký ghi giờ theo phiên bản được bấm, giờ đó áp dụng cho cả phác đồ.
UPDATE treatment_plan t SET ended_at = e.at
FROM (SELECT p.plan_key, max(a.at) AS at FROM audit_log a JOIN treatment_plan p ON p.id = a.target_id
      WHERE a.action = 'plan_end' AND a.target_type = 'treatment_plan' GROUP BY p.plan_key) e
WHERE t.plan_key = e.plan_key AND t.status = 'ended' AND t.superseded_by IS NULL;
