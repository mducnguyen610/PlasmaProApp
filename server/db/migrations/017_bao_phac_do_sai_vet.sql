-- Bệnh nhân báo phác đồ không phải cho vết thương của mình: báo cáo gắn đúng phác đồ, chờ bác sĩ trả lời đúng hay sai vết.
-- Khi chưa trả lời, bệnh nhân không xác nhận đã đọc và không nạp máy được. Phác đồ không tự đổi trạng thái.
ALTER TABLE symptom_report
  ADD COLUMN plan_id uuid,
  ADD COLUMN outcome text CHECK (outcome IN ('plan_wrong', 'plan_correct')),
  ADD FOREIGN KEY (plan_id, patient_id) REFERENCES treatment_plan (id, patient_id),
  DROP CONSTRAINT symptom_report_kind_check,
  ADD CONSTRAINT symptom_report_kind_check CHECK (kind IN ('symptom', 'device', 'wrong_wound')),
  ADD CONSTRAINT symptom_report_has_plan CHECK ((kind = 'wrong_wound') = (plan_id IS NOT NULL)),
  -- Báo sai vết chỉ coi là đã xử lý khi bác sĩ đã trả lời.
  ADD CONSTRAINT symptom_report_has_outcome CHECK ((kind = 'wrong_wound' AND handled_at IS NOT NULL) = (outcome IS NOT NULL));
CREATE INDEX ON symptom_report (plan_id) WHERE handled_at IS NULL AND plan_id IS NOT NULL;

ALTER TABLE notification DROP CONSTRAINT notification_kind_check,
  ADD CONSTRAINT notification_kind_check CHECK (kind IN ('plan_new', 'plan_changed', 'report_new', 'report_answered', 'device_error', 'change_held'));
