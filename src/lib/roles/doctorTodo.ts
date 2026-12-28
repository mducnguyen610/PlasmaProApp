/**
 * Một danh sách việc cho bác sĩ, dùng chung ở "Hôm nay" (vài việc đầu) và "Việc cần làm" (đủ mọi việc).
 * Gộp thông báo, việc chưa hoàn tất và vết cần tái khám. Hàm thuần, chạy được bằng node.
 *
 * - alerts: báo cáo bất thường, bản ghi máy chủ giữ lại và máy báo lỗi, luôn đứng trước mọi việc khác ("Làm trước").
 * - rows: việc chưa hoàn tất (từng việc), rồi các nhóm còn thiếu dữ liệu, rồi vết cần tái khám.
 * - waiting: phác đồ đang chờ bệnh nhân xác nhận. Bác sĩ không phải làm gì nên không tính vào số việc.
 * Nhóm chỉ có một mục thì mở thẳng mục đó, nhiều mục thì mở danh sách của nhóm.
 */
import { doctorTasks } from './doctorTasks.ts';
import { heldTitle } from '../assessment/heldView.ts';
import { evaluationList } from '../assessment/evaluationList.ts';
import { doctorInProgress, type InProgressItem } from './inProgress.ts';
import { lastExams, woundCareStatus } from '../wound/woundStatus.ts';
import { recordLabel } from '../patient/patientMatch.ts';
import { patientTitle } from '../patient/patientIdentity.ts';
import { REPORT_HIGH_PAIN } from '../assessment/reportView.ts';
import { doctorWoundName } from '../wound/woundIdentity.ts';
import type { AppData } from '../types.ts';

export type TodoKind = 'unfinished' | 'retakes' | 'forms' | 'revisit' | 'unlabeled';
export type TodoHref = { pathname: string; params: Record<string, string> };
export type TodoRow = {
  key: string;
  kind: TodoKind;
  title: string;
  count: number;
  href: TodoHref;
  item?: InProgressItem;
};

export interface DoctorTodo {
  alerts: { reports: number; faults: number; held: number; title: string; href: TodoHref } | null;
  rows: TodoRow[];
  waiting: number;
  total: number;
}

/** Một dòng trong "Làm trước". `always`: máy báo lỗi, phác đồ sai vết và đau nhiều luôn hiện, không nằm sau "Xem thêm". */
export type AlertRow = {
  key: string;
  kind: 'fault' | 'device_report' | 'symptom' | 'held';
  always: boolean;
  title: string;
  /** Hai dòng: việc, rồi hồ sơ. */ sub: string;
  at: string;
  /** Vết để hiện ảnh ở đầu dòng. */ woundId?: string;
  href: TodoHref;
};

/** Từng việc trong "Làm trước": máy báo lỗi, đau nhiều, rồi báo cáo còn lại. Tên dòng là vị trí vết hoặc mã máy. */
export function doctorAlertRows(data: AppData, doctorId: string | undefined): AlertRow[] {
  const t = doctorTasks(data, doctorId);
  const person = (id: string) => data.patients.find((p) => p.id === id);
  // Dòng đã có vị trí vết thì chỉ cần giới và tuổi; dòng theo mã máy thì thêm vị trí vết.
  const who = (id: string, place = false) => (place ? recordLabel(data, person(id)) : patientTitle(person(id)));
  // Dòng máy chỉ kèm ảnh khi bệnh nhân có đúng một vết đang theo dõi, để ảnh không thuộc vết khác.
  const onlyWound = (id?: string) => {
    const open = data.wounds.filter((x) => x.patientId === id && x.status !== 'closed');
    return open.length === 1 ? open[0].id : undefined;
  };
  const faults: AlertRow[] = t.faults.map((d) => ({
    key: `tb-loi-may-${d.id}`,
    kind: 'fault',
    always: true,
    title: d.code,
    sub: [`Máy báo lỗi: ${d.fault!.message}`, d.patientId && who(d.patientId, true)].filter(Boolean).join('\n'),
    at: d.fault!.at,
    woundId: onlyWound(d.patientId),
    href: { pathname: '/devices/[id]', params: { id: d.id } },
  }));
  const reports: AlertRow[] = t.reports.map((r) => {
    const machine = r.kind === 'device';
    const w = machine ? undefined : data.wounds.find((x) => x.id === r.woundId && x.patientId === r.patientId);
    const code = machine ? (data.devices.find((d) => d.id === r.deviceId)?.code ?? 'Máy chưa rõ mã') : undefined;
    const wrong = r.kind === 'wrong_wound';
    const high = !machine && r.painLevel !== undefined && r.painLevel >= REPORT_HIGH_PAIN;
    const event = machine
      ? 'Báo sự cố máy'
      : wrong
        ? 'Báo phác đồ sai vết'
        : r.painLevel === undefined
          ? 'Báo triệu chứng'
          : `${high ? 'Đau nhiều' : 'Đau'} ${r.painLevel}/10`;
    const title = code ?? (w ? doctorWoundName(w, data) : 'Chưa rõ vết thương');
    return {
      key: `tb-bao-cao-${r.id}`,
      kind: machine ? 'device_report' : 'symptom',
      always: high || wrong,
      title,
      sub: `${event}\n${who(r.patientId, !w)}`,
      at: r.date,
      woundId: machine ? onlyWound(r.patientId) : w?.id,
      href: { pathname: '/reports/[id]', params: { id: r.id } },
    };
  });
  // Báo cáo bị giữ lại có thể là đau nhiều mà máy chủ không đọc được, nên luôn hiện.
  // Nội dung điện thoại gửi có thể sai, nên chỉ nhận vết thuộc đúng bệnh nhân; không rõ vết thì dòng ghi vị trí theo hồ sơ.
  const heldWound = (h: (typeof t.held)[number]) => {
    const woundId = h.data.woundId ?? data.plans.find((x) => x.id === h.data.planId)?.woundId;
    return (
      data.wounds.find((x) => x.id === woundId && x.patientId === h.patientId)?.id ??
      (woundId === undefined ? onlyWound(h.patientId) : undefined)
    );
  };
  const held: AlertRow[] = t.held.map((h) => ({
    key: `tb-ban-ghi-${h.id}`,
    kind: 'held',
    always: h.type === 'report.create',
    title: heldTitle(h),
    sub: `Chưa tính vào hồ sơ\n${who(h.patientId, true)}`,
    at: h.receivedAt,
    woundId: heldWound(h),
    href: { pathname: '/held/[id]', params: { id: h.id } },
  }));
  const rows = [...reports, ...held];
  return [...faults, ...rows.filter((r) => r.always), ...rows.filter((r) => !r.always)];
}

const group = (name: string): TodoHref => ({ pathname: '/notifications', params: { group: name } });

export function doctorTodo(data: AppData, doctorId: string | undefined, today: string, plan = true): DoctorTodo {
  const t = doctorTasks(data, doctorId);
  const [reports, faults, held] = [t.reports.length, t.faults.length, t.held.length];
  const alertHref: TodoHref =
    reports + faults + held > 1
      ? group('reports')
      : reports
        ? { pathname: '/reports/[id]', params: { id: t.reports[0].id } }
        : held
          ? { pathname: '/held/[id]', params: { id: t.held[0].id } }
          : { pathname: '/devices/[id]', params: { id: t.faults[0]?.id ?? '' } };
  const alerts =
    reports + faults + held
      ? {
          reports,
          faults,
          held,
          href: alertHref,
          title: [
            reports ? `${reports} báo cáo bất thường` : '',
            held ? `${held} bản ghi chờ xem` : '',
            faults ? `${faults} máy báo lỗi` : '',
          ]
            .filter(Boolean)
            .join(', '),
        }
      : null;

  const rows: TodoRow[] = doctorInProgress(data, doctorId, today).map((item) => ({
    key: item.key,
    kind: 'unfinished',
    title: item.title,
    count: 1,
    href: item.href,
    item,
  }));
  const image = (id: string): TodoHref => ({ pathname: '/images/[id]', params: { id } });
  if (t.retakes.length)
    rows.push({
      key: 'chup-lai',
      kind: 'retakes',
      title: 'Ảnh cần chụp lại',
      count: t.retakes.length,
      href: t.retakes.length === 1 ? image(t.retakes[0].id) : group('retakes'),
    });
  // Nháp đã có dòng riêng ở trên; ở đây chỉ đếm lần khám chưa có phiếu hoặc phải xác nhận lại.
  const forms = evaluationList(data, doctorId).filter((r) => r.state === 'none' || r.state === 'reconfirm').length;
  if (forms)
    rows.push({
      key: 'thieu-phieu',
      kind: 'forms',
      title: 'Lần khám còn thiếu phiếu',
      count: forms,
      href: { pathname: '/doctor/evaluations', params: {} },
    });
  if (t.unlabeled.length)
    rows.push({
      key: 'chua-nhan',
      kind: 'unlabeled',
      title: 'Ảnh chưa đủ nhãn',
      count: t.unlabeled.length,
      href: t.unlabeled.length === 1 ? image(t.unlabeled[0].id) : group('unlabeled'),
    });
  if (plan) {
    const mine = new Set(data.patients.filter((p) => p.doctorId === doctorId && !p.archivedAt).map((p) => p.id));
    const exams = lastExams(data);
    const due = data.wounds.filter((w) => mine.has(w.patientId) && woundCareStatus(w, data.plans, exams) === 'revisit');
    if (due.length)
      rows.push({
        key: 'tai-kham',
        kind: 'revisit',
        title: 'Vết thương cần tái khám',
        count: due.length,
        href:
          due.length === 1
            ? { pathname: '/wounds/[id]', params: { id: due[0].id } }
            : { pathname: '/doctor/patients', params: { loc: 'revisit' } },
      });
  }
  return {
    alerts,
    rows,
    waiting: t.awaitingAck.length,
    total: reports + faults + held + rows.reduce((n, r) => n + r.count, 0),
  };
}
