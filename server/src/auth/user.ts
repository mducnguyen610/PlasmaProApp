export type Role = 'doctor' | 'patient' | 'admin';

/** Người gọi API, đọc lại từ cơ sở dữ liệu ở mỗi yêu cầu. */
export interface User {
  id: string;
  role: Role;
  name: string;
  username: string;
  patientId: string | null;
  sessionId: string;
  /** Hồ sơ vừa được đọc trong yêu cầu này, để ghi nhật ký xem (views.ts). */
  viewed?: string;
}
