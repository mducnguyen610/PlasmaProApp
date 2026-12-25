export type Role = 'doctor' | 'patient' | 'admin';

/** Người gọi API, đọc lại từ cơ sở dữ liệu ở mỗi yêu cầu. */
export interface User {
  id: string;
  role: Role;
  name: string;
  username: string;
  patientId: string | null;
  sessionId: string;
}
