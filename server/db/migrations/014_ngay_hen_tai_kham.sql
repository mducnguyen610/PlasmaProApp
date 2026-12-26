-- Ngày hẹn tái khám, không bắt buộc, chỉ có khi vết đang mang dấu "Cần tái khám" (revisit_at).
ALTER TABLE wound ADD COLUMN revisit_date date,
  ADD CONSTRAINT wound_revisit_date_check CHECK (revisit_date IS NULL OR revisit_at IS NOT NULL);
