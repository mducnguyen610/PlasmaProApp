/**
 * 26/12/2026: một danh sách việc cho bác sĩ, dùng chung ở "Hôm nay" (vài việc đầu) và "Việc cần làm" (đủ mọi việc).
 * Gộp thông báo, việc chưa hoàn tất và vết cần tái khám. Hàm thuần, chạy được bằng node.
 *
 * - alerts: báo cáo bất thường và máy báo lỗi, luôn đứng trước mọi việc khác ("Làm trước").
 * - rows: việc chưa hoàn tất (từng việc), rồi các nhóm còn thiếu dữ liệu, rồi vết cần tái khám.
 * - waiting: phác đồ đang chờ bệnh nhân xác nhận. Bác sĩ không phải làm gì nên không tính vào số việc.
 * Nhóm chỉ có một mục thì mở thẳng mục đó, nhiều mục thì mở danh sách của nhóm.
 */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { doctorTasks } from './doctorTasks.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { evaluationList } from './evaluationList.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { doctorInProgress, type InProgressItem } from './inProgress.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { lastExams, woundCareStatus } from './woundStatus.ts';
import type { AppData } from './types.ts';

export type TodoKind = 'unfinished' | 'retakes' | 'forms' | 'revisit' | 'unlabeled';
export type TodoHref = { pathname: string; params: Record<string, string> };
export type TodoRow = { key: string; kind: TodoKind; title: string; count: number; href: TodoHref; item?: InProgressItem };

export interface DoctorTodo {
  alerts: { reports: number; faults: number; title: string; href: TodoHref } | null;
  rows: TodoRow[];
  waiting: number;
  total: number;
}

const group = (name: string): TodoHref => ({ pathname: '/notifications', params: { group: name } });

export function doctorTodo(data: AppData, doctorId: string | undefined, today: string, plan = true): DoctorTodo {
  const t = doctorTasks(data, doctorId);
  const [reports, faults] = [t.reports.length, t.faults.length];
  const alertHref: TodoHref = reports + faults > 1 ? group('reports')
    : reports ? { pathname: '/reports/[id]', params: { id: t.reports[0].id } }
    : { pathname: '/devices/[id]', params: { id: t.faults[0]?.id ?? '' } };
  const alerts = reports + faults ? {
    reports, faults, href: alertHref,
    title: [reports ? `${reports} báo cáo bất thường` : '', faults ? `${faults} máy báo lỗi` : ''].filter(Boolean).join(', '),
  } : null;

  const rows: TodoRow[] = doctorInProgress(data, doctorId, today)
    .map((item) => ({ key: item.key, kind: 'unfinished', title: item.title, count: 1, href: item.href, item }));
  const image = (id: string): TodoHref => ({ pathname: '/images/[id]', params: { id } });
  if (t.retakes.length) rows.push({ key: 'chup-lai', kind: 'retakes', title: 'Ảnh cần chụp lại', count: t.retakes.length,
    href: t.retakes.length === 1 ? image(t.retakes[0].id) : group('retakes') });
  // Nháp đã có dòng riêng ở trên; ở đây chỉ đếm lần khám chưa có phiếu hoặc phải xác nhận lại.
  const forms = evaluationList(data, doctorId).filter((r) => r.state === 'none' || r.state === 'reconfirm').length;
  if (forms) rows.push({ key: 'thieu-phieu', kind: 'forms', title: 'Lần khám còn thiếu phiếu', count: forms,
    href: { pathname: '/doctor/evaluations', params: {} } });
  if (t.unlabeled.length) rows.push({ key: 'chua-nhan', kind: 'unlabeled', title: 'Ảnh chưa đủ nhãn', count: t.unlabeled.length,
    href: t.unlabeled.length === 1 ? image(t.unlabeled[0].id) : group('unlabeled') });
  if (plan) {
    const mine = new Set(data.patients.filter((p) => p.doctorId === doctorId && !p.archivedAt).map((p) => p.id));
    const exams = lastExams(data);
    const due = data.wounds.filter((w) => mine.has(w.patientId) && woundCareStatus(w, data.plans, exams) === 'revisit');
    if (due.length) rows.push({ key: 'tai-kham', kind: 'revisit', title: 'Vết thương cần tái khám', count: due.length,
      href: due.length === 1 ? { pathname: '/wounds/[id]', params: { id: due[0].id } } : { pathname: '/doctor/patients', params: { loc: 'revisit' } } });
  }
  return { alerts, rows, waiting: t.awaitingAck.length, total: reports + faults + rows.reduce((n, r) => n + r.count, 0) };
}
