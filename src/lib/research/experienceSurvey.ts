import type { Account, AppData } from '../types';

export const questions = [
  'Tôi muốn sử dụng ứng dụng này thường xuyên.',
  'Tôi thấy ứng dụng này phức tạp một cách không cần thiết.',
  'Tôi thấy ứng dụng này dễ sử dụng.',
  'Tôi nghĩ mình cần sự hỗ trợ của nhân viên kỹ thuật để có thể sử dụng ứng dụng này.',
  'Tôi thấy các chức năng trong ứng dụng được tích hợp tốt với nhau.',
  'Tôi thấy ứng dụng có quá nhiều điểm thiếu nhất quán.',
  'Tôi nghĩ hầu hết mọi người sẽ học cách sử dụng ứng dụng này rất nhanh.',
  'Tôi thấy việc sử dụng ứng dụng này rất rườm rà.',
  'Tôi cảm thấy rất tự tin khi sử dụng ứng dụng này.',
  'Tôi phải học nhiều thứ trước khi có thể bắt đầu sử dụng ứng dụng này.',
  'Tôi có thể đọc rõ thông tin hiển thị trên màn hình.',
  'Tôi dễ dàng nhận biết chức năng của các biểu tượng và nút thao tác.',
  'Tôi dễ dàng tìm được chức năng cần sử dụng từ trang chủ và thanh điều hướng.',
  'Tôi dễ dàng xác định đúng hồ sơ bệnh nhân sau khi quét mã.',
  'Tôi dễ dàng hoàn thành việc chụp bộ ảnh vết thương theo hướng dẫn.',
  'Tôi dễ dàng thực hiện hiệu chuẩn kích thước bằng tem chuẩn.',
  'Tôi dễ dàng thực hiện các bước đánh dấu trên ảnh vết thương.',
  'Trình tự thao tác trên ứng dụng phù hợp với quy trình khám thực tế của tôi.',
];
const legacyDifficulties = [
  'Không gặp khó khăn',
  'Tìm kiếm chức năng',
  'Quét mã bệnh nhân',
  'Tìm hồ sơ hoặc vết thương',
  'Căn khung và chụp ảnh',
  'Chọn ảnh đại diện',
  'Xác định tem chuẩn',
  'Xác định điểm và hướng đầu',
  'Vẽ đường viền',
  'Đo chiều dài, chiều rộng',
  'Gán nhãn vùng mô',
  'Nhập đánh giá',
  'Xem và so sánh ảnh',
  'Lưu hoặc đồng bộ dữ liệu',
  'Khác',
];
// Giữ nguyên nghĩa của các chỉ số đã lưu cho khảo sát trước khi thay luồng chụp.
export const difficulties = legacyDifficulties.map((label, i) =>
  i === 6
    ? 'Kiểm tra và hiệu chuẩn tem'
    : i === 7
      ? 'Chọn vết thương trên ảnh'
      : i === 9
        ? 'Xác nhận diện tích hoặc đo lại'
        : label,
);
export const issuesFor = (version: Experience['version']) => (version === 'UX-2' ? difficulties : legacyDifficulties);
export type Experience = {
  id: string;
  accountId: string;
  appVersion: string;
  version: 'UX-1' | 'UX-2';
  createdAt: string;
  updatedAt: string;
  page: number;
  answers: Record<number, number | 'NA'>;
  issues: number[];
  other: string;
  comment: string;
  submittedAt?: string;
  sus?: number;
};
export function toggleIssue(list: number[], i: number) {
  if (list.includes(i)) return list.filter((x) => x !== i);
  return i === 0 ? [0] : [...list.filter((x) => x !== 0), i];
}
// Brooke (1996). Only the ten alternating SUS items contribute.
export function scoreSUS(a: Experience['answers']) {
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const n = a[i];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 5) return null;
    sum += i % 2 ? 5 - n : n - 1;
  }
  return sum * 2.5;
}
export function saveExperience(
  data: AppData,
  actor: Account | null,
  form: Experience,
  submit: boolean,
  now: string,
): AppData {
  if (!actor || actor.role !== 'doctor' || actor.id !== form.accountId || actor.locked || actor.pendingApproval)
    throw Error('Cần đăng nhập bằng tài khoản bác sĩ.');
  const list = data.experienceResponses ?? [];
  const old = list.find((x) => x.id === form.id);
  if (old && (old.accountId !== actor.id || old.submittedAt)) throw Error('Lượt khảo sát đã đóng.');
  const row = { ...form, updatedAt: now, createdAt: old?.createdAt ?? form.createdAt };
  delete row.submittedAt;
  delete row.sus;
  if (!row.issues.includes(difficulties.length - 1)) row.other = '';
  if (submit) {
    const score = scoreSUS(row.answers);
    const valid = questions.slice(10).every((_, i) => ['NA', 1, 2, 3, 4, 5].includes(row.answers[i + 10]));
    if (
      score === null ||
      !valid ||
      !row.issues.length ||
      row.issues.some((i) => !difficulties[i]) ||
      (row.issues.includes(0) && row.issues.length > 1) ||
      (row.issues.includes(difficulties.length - 1) && !row.other.trim())
    )
      throw Error('Hãy trả lời hết các câu bắt buộc.');
    row.sus = score;
    row.submittedAt = now;
  }
  return { ...data, experienceResponses: [...list.filter((x) => x.id !== row.id), row] };
}

export function experienceCsv(rows: Experience[]) {
  const cell = (value: unknown) => {
    const raw = String(value ?? '');
    const safe = /^\s*[=+@-]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const header = [
    'response_id',
    'app_version',
    'survey_version',
    'submitted_at',
    'SUS',
    ...questions.map((_, i) => (i < 10 ? 'A' + (i + 1) : i < 13 ? 'B' + (i - 9) : 'C' + (i - 12))),
    'D1',
    'other',
    'D2',
  ];
  const data = rows
    .filter((x) => x.submittedAt)
    .map((x) => [
      x.id,
      x.appVersion,
      x.version,
      x.submittedAt,
      x.sus,
      ...questions.map((_, i) => x.answers[i]),
      x.issues.map((i) => issuesFor(x.version)[i]).join(' | '),
      x.other,
      x.comment,
    ]);
  return '\uFEFF' + [header, ...data].map((line) => line.map(cell).join(',')).join('\r\n');
}
