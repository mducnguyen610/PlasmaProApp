-- Trường của biểu mẫu phác đồ mà ứng dụng cần giữ nhưng máy chủ không dùng để tính lịch (khung giờ, lịch xem lại, ảnh căn cứ...).
ALTER TABLE treatment_plan ADD COLUMN extra jsonb CHECK (jsonb_typeof(extra) = 'object');
