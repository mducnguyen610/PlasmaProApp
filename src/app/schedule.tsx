import { Redirect, useLocalSearchParams } from 'expo-router';

/** 30/11/2026: Lịch điều trị đã thành một mục trên thanh dưới của bệnh nhân (/patient/schedule). Liên kết cũ chuyển hướng, giữ tham số. */
export default function ScheduleRedirect() {
  const params = useLocalSearchParams<{ sessionId?: string; woundId?: string }>();
  const q: Record<string, string> = {};
  if (params.sessionId) q.sessionId = params.sessionId;
  if (params.woundId) q.woundId = params.woundId;
  return <Redirect href={{ pathname: '/patient/schedule', params: q }} />;
}
