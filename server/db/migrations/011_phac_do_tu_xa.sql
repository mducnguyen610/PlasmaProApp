-- Gia hạn và xóa phác đồ từ ứng dụng; phiên "chưa đủ dữ liệu" được bổ sung khi máy báo kết thúc.

-- Gia hạn không tạo phiên bản mới: đổi ngày kết thúc và thêm một dòng vào extensions. Mọi nội dung khác vẫn không sửa được.
-- Xóa là đổi trạng thái thành 'deleted': phác đồ không còn hiện, dòng vẫn nằm trong cơ sở dữ liệu.
ALTER TABLE treatment_plan ADD COLUMN extensions jsonb NOT NULL DEFAULT '[]';
ALTER TABLE treatment_plan DROP CONSTRAINT treatment_plan_status_check,
  ADD CONSTRAINT treatment_plan_status_check CHECK (status IN ('scheduled', 'active', 'paused', 'expired', 'ended', 'deleted'));

CREATE OR REPLACE FUNCTION keep_plan_content() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE fixed text[] := '{status,patient_ack_at,superseded_by,end_date,phases,extensions}';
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
  RETURN NEW;
END $$;

-- Phiên chỉ được sửa một lần: từ 'unknown' sang kết quả máy báo, giữ nguyên người, máy và lúc bắt đầu.
DROP TRIGGER t_append_only ON treatment_session;
CREATE TRIGGER t_append_only BEFORE DELETE OR TRUNCATE ON treatment_session FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
CREATE FUNCTION complete_session_once() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE result text[] := '{status,ended_at,duration_sec,energy_wh,end_state,stop_cause}';
BEGIN
  IF OLD.status <> 'unknown' OR NEW.status = 'unknown' OR (to_jsonb(NEW) - result) IS DISTINCT FROM (to_jsonb(OLD) - result) THEN
    RAISE EXCEPTION 'Phiên điều trị đã ghi không sửa được.' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t_complete_once BEFORE UPDATE ON treatment_session FOR EACH ROW EXECUTE FUNCTION complete_session_once();
GRANT UPDATE ON treatment_session TO plasma_app;
DROP TRIGGER t_sync ON treatment_session;
CREATE TRIGGER t_sync AFTER INSERT OR UPDATE ON treatment_session FOR EACH ROW EXECUTE FUNCTION record_change();
