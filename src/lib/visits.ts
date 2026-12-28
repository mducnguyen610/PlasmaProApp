/**
 * Mỗi bộ ảnh mới tạo một mốc theo thời gian chụp ảnh đầu tiên.
 * Dùng mã bộ để nối ảnh, số đo và phiếu, kể cả khi hai bộ trùng thời gian.
 * Giữ liên kết visitId của dữ liệu cũ. Chỉ suy theo ngày khi thiếu cả hai mã.
 * Ảnh bệnh nhân gửi và phiếu nháp không tạo mốc trên biểu đồ.
 */

type VImg = {
  measureMethod?: string;
  verification?: { referenceAreaCm2?: number | null; referenceMethod: string | null };
  stampReview?: { accepted: boolean; areaCm2: number };
  stamp?: { invalidatedAt?: string };
  stampEstimate?: { areaCm2: number | null };
  id: string;
  frameFit?: string;
  replacedBy?: string;
  woundId: string;
  source: string;
  status: string;
  areaCm2: number | null;
  setRole?: 'representative' | 'supporting';
  captureDate: string;
  capturedAt?: string;
  captureSetId?: string;
  setSeq?: number;
  visitId?: string;
  capture?: { sourceDateKnown?: boolean; capturedAt?: string | null };
  independentArea?: { areaCm2: number; method: string };
};
type VEv = {
  id: string;
  woundId: string;
  date: string;
  areaCm2: number | null;
  imageId?: string;
  visitId?: string;
  criteria?: { areaMethod?: string; captureSetId?: string | null };
};
/** Lượt khám có mã (VisitRecord). Chỉ cần các trường dưới đây. */
export type VRec = { id: string; patientId?: string; code: string; startedAt: string };

export interface Visit {
  /** Mã bộ ảnh, visitId cũ hoặc "d:yyyy-mm-dd" khi thiếu mã. */
  key: string;
  woundId: string;
  /** Ngày khám thực tế (yyyy-mm-dd). */
  date: string;
  imageIds: string[];
  evaluationIds: string[];
  /** Diện tích bác sĩ đã xác nhận (cm²) hoặc null. */
  areaCm2: number | null;
  /** Nguồn số đo: ảnh toàn cảnh đã xác nhận, bản ghi đo thủ công độc lập (id là mã ảnh đi kèm), hoặc phiếu đánh giá. */
  areaMethod?: string;
  areaFrom: { kind: 'image' | 'measurement' | 'evaluation'; id: string } | null;
  /** 09/12/2026: mã lượt (LK01...) khi lượt có bản ghi; trống với bản ghi cũ. */
  code?: string;
  /** Giờ chụp đầu tiên hoặc thời điểm bắt đầu lượt cũ (ISO). */
  at?: string;
  /** Lần khám suy từ ngày (bản ghi cũ không có mã lượt). */
  inferred: boolean;
}

const day = (s: string) => s.slice(0, 10);
/** Ngày giờ Việt Nam (UTC+7) của một thời điểm ISO, cùng quy ước với localDay và fmtDateTime. */
const vn = (iso: string) => new Date(new Date(iso).getTime() + 420 * 60000).toISOString();
/** Giờ HH:MM (giờ Việt Nam) của một thời điểm ISO. */
export const visitTime = (iso: string) => vn(iso).slice(11, 16);

/** Diện tích đã xác nhận của một ảnh: chỉ ảnh bác sĩ đã gán số đo. */
export function confirmedArea(
  im: Pick<VImg, 'status' | 'verification' | 'areaCm2' | 'frameFit' | 'stampReview' | 'stamp' | 'stampEstimate'>,
): number | null {
  if (im.frameFit && im.frameFit !== 'within') return null;
  if (
    im.stampReview?.accepted &&
    im.status !== 'excluded' &&
    !im.stamp?.invalidatedAt &&
    im.stampEstimate?.areaCm2 === im.stampReview.areaCm2
  )
    return im.stampReview.areaCm2;
  if (im.status === 'excluded') return null;
  const area = im.verification ? im.verification.referenceAreaCm2 : im.status === 'labeled' ? im.areaCm2 : null;
  return area != null && Number.isFinite(area) && area >= 0 ? area : null;
}

/** Số đo độc lập kèm ảnh (ảnh một phần), hoặc null. */
export function indepArea(im: Pick<VImg, 'independentArea'>): number | null {
  const a = im.independentArea;
  return a && Number.isFinite(a.areaCm2) && a.areaCm2 > 0 && !!a.method ? a.areaCm2 : null;
}

/** Ảnh có tạo lần khám không: ảnh bác sĩ chụp hoặc ảnh mô phỏng; ảnh bệnh nhân gửi thì không. */
export const isVisitImage = (im: Pick<VImg, 'source'>) => im.source !== 'patient';

interface Built<I> {
  visits: Visit[];
  unassigned: I[];
  patientSent: I[];
}

/**
 * Dựng lần khám kèm hai nhóm ảnh ngoài lần khám.
 * - Ảnh bệnh nhân gửi: tách riêng (patientSent).
 * - Ảnh cũ không có mã lượt: gom theo ngày. Cùng ngày với đúng một lượt có mã thì nhập vào lượt đó; cùng ngày với từ hai lượt
 *   có mã trở lên thì không đoán được thuộc lượt nào nên vào "Chưa xác định lần khám" (unassigned). Ảnh cũ không rõ ngày chụp
 *   (capture.sourceDateKnown false) cũng vào unassigned.
 */
function build<I extends VImg, E extends VEv>(
  woundId: string,
  images: I[],
  evaluations: E[],
  records: VRec[] = [],
): Built<I> {
  const mine = images.filter((i) => i.woundId === woundId);
  const patientSent = mine.filter((i) => !isVisitImage(i));
  const unassigned: I[] = [];
  const imgs = mine.filter((i) => {
    if (!isVisitImage(i)) return false;
    if (
      !i.visitId &&
      !i.captureSetId &&
      i.capture?.sourceDateKnown === false &&
      !evaluations.some((e) => e.imageId === i.id && e.visitId)
    ) {
      unassigned.push(i);
      return false;
    }
    return true;
  });
  const evs = evaluations.filter((e) => e.woundId === woundId);
  const recOf = new Map(records.map((r) => [r.id, r]));
  const groups = new Map<string, { imgs: I[]; evs: E[] }>();
  const add = (key: string) => {
    let g = groups.get(key);
    if (!g) {
      g = { imgs: [], evs: [] };
      groups.set(key, g);
    }
    return g;
  };
  // Không suy đoán bộ ảnh từ ngày. Chỉ các ảnh lịch sử thiếu khóa mới dùng nhóm theo ngày.
  const imgKey = (im: I) =>
    im.visitId ??
    im.captureSetId ??
    evs.find((e) => e.imageId === im.id && e.visitId)?.visitId ??
    `d:${day(im.captureDate)}`;
  for (const im of imgs) add(imgKey(im)).imgs.push(im);
  for (const e of evs) {
    const linked = e.imageId ? imgs.find((i) => i.id === e.imageId) : undefined;
    const ownSet = e.criteria?.captureSetId;
    add(e.visitId ?? (linked ? imgKey(linked) : (ownSet ?? `d:${day(e.date)}`))).evs.push(e);
  }
  const firstShot = (items: I[]) =>
    items
      .filter((i) => i.captureSetId && !i.replacedBy && i.status !== 'excluded')
      .map((i) => i.capture?.capturedAt ?? i.capturedAt)
      .filter((at): at is string => !!at && Number.isFinite(Date.parse(at)))
      .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  const dateOf = (key: string, g: { imgs: I[]; evs: E[] }) => {
    const r = recOf.get(key);
    const at = firstShot(g.imgs) ?? r?.startedAt;
    if (at) return day(vn(at));
    const ds = g.evs.length ? g.evs.map((e) => day(e.date)) : g.imgs.map((i) => day(i.captureDate));
    return ds.sort()[0];
  };
  const explicit = [...groups.entries()].filter(
    ([k, g]) => !k.startsWith('d:') && !g.imgs.some((i) => i.captureSetId && !i.visitId),
  );
  for (const [k, g] of [...groups.entries()]) {
    if (!k.startsWith('d:')) continue;
    const same = explicit.filter(([ek, eg]) => dateOf(ek, eg) === k.slice(2));
    if (same.length === 1) {
      same[0][1].imgs.push(...g.imgs);
      same[0][1].evs.push(...g.evs);
      groups.delete(k);
    } else if (same.length > 1) {
      unassigned.push(...g.imgs);
      groups.delete(k);
    }
  }
  const out: Visit[] = [...groups.entries()].map(([key, g]) => {
    // Lần khám có bộ ảnh lấy số đo của ảnh đại diện (không lấy theo mã nhỏ nhất, không lấy trung bình); ảnh hỗ trợ,
    // kể cả ảnh đại diện cũ đã đổi, không là nguồn số đo. Ảnh đại diện chưa đo thì lần khám chưa có số đo (không thay bằng ảnh khác).
    // Giữ lượt khám trong lịch sử nhưng chỉ đếm và đo trên ảnh đang dùng.
    const current = g.imgs.filter((i) => i.status !== 'excluded' && !i.replacedBy);
    current.sort((a, b) => (a.setSeq ?? 0) - (b.setSeq ?? 0));
    const rep = current.find((i) => i.setRole === 'representative');
    const measured = rep
      ? confirmedArea(rep) !== null
        ? rep
        : undefined
      : current
          .filter((i) => i.setRole !== 'supporting' && confirmedArea(i) !== null)
          .sort((a, b) => a.id.localeCompare(b.id))[0];
    // Không có ảnh toàn cảnh đã xác nhận thì dùng số đo độc lập (ảnh một phần chỉ là ảnh đi kèm, không suy diện tích).
    const independent = measured
      ? undefined
      : current
          .filter((i) => indepArea(i) !== null && i.setRole !== 'supporting' && (!rep || i.id === rep.id))
          .sort((a, b) => a.id.localeCompare(b.id))[0];
    // Lần khám có ảnh đại diện chỉ lấy diện tích phiếu khi phiếu gắn đúng ảnh đại diện hiện hành.
    // Phiếu cũ còn gắn ảnh đại diện trước (đã đổi) không là nguồn số đo; ảnh đại diện mới chưa đo thì lần khám chưa có số đo.
    const evArea = [...g.evs].reverse().find((e) => {
      const src = e.imageId && g.imgs.find((i) => i.id === e.imageId);
      if (
        src &&
        (src.replacedBy ||
          src.status === 'excluded' ||
          src.setRole === 'supporting' ||
          (src.frameFit && src.frameFit !== 'within'))
      )
        return false;
      return e.areaCm2 !== null && Number.isFinite(e.areaCm2) && (!rep || e.imageId === rep.id);
    });
    const areaFrom = measured
      ? { kind: 'image' as const, id: measured.id }
      : independent
        ? { kind: 'measurement' as const, id: independent.id }
        : evArea
          ? { kind: 'evaluation' as const, id: evArea.id }
          : null;
    const areaMethod = measured || independent ? methodOfArea(measured ?? independent!) : evArea?.criteria?.areaMethod;
    const r = recOf.get(key);
    return {
      key,
      woundId,
      date: dateOf(key, g),
      imageIds: current.map((i) => i.id),
      evaluationIds: g.evs.map((e) => e.id),
      areaCm2: measured
        ? confirmedArea(measured)
        : independent
          ? indepArea(independent)
          : evArea
            ? evArea.areaCm2
            : null,
      areaFrom,
      ...(areaMethod ? { areaMethod } : {}),
      ...(r ? { code: r.code } : {}),
      at: firstShot(g.imgs) ?? r?.startedAt,
      inferred: key.startsWith('d:'),
    };
  });
  return { visits: out.sort(visitOrder), unassigned, patientSent };
}

/** Theo ngày, rồi giờ bắt đầu (lần suy theo ngày không có giờ nên đứng trước), rồi mã. */
export const visitOrder = (a: Pick<Visit, 'date' | 'at' | 'key'>, b: Pick<Visit, 'date' | 'at' | 'key'>) =>
  a.date.localeCompare(b.date) || (a.at ?? '').localeCompare(b.at ?? '') || a.key.localeCompare(b.key);

export function woundVisits<I extends VImg, E extends VEv>(
  woundId: string,
  images: I[],
  evaluations: E[],
  records?: VRec[],
): Visit[] {
  return build(woundId, images, evaluations, records).visits;
}

/** Ảnh của vết nằm ngoài lần khám: bệnh nhân gửi, và ảnh cũ chưa xác định lần khám. */
export function woundLooseImages<I extends VImg, E extends VEv>(
  woundId: string,
  images: I[],
  evaluations: E[],
  records?: VRec[],
): { patientSent: I[]; unassigned: I[] } {
  const b = build(woundId, images, evaluations, records);
  return { patientSent: b.patientSent, unassigned: b.unassigned };
}

/** Nhãn ngắn của lần khám: "LK02 · 08:30", hoặc ngày (dd/mm) với lần suy theo ngày. */
export function visitLabel(v: Pick<Visit, 'code' | 'at' | 'date'>, today: string): string {
  if (v.at) return `${shortVisitDate(v.date, today)} · ${visitTime(v.at)}`;
  return `${shortVisitDate(v.date, today)} · theo ngày chụp`;
}

/** Một lượt khám của bệnh nhân, gom các vết thương có ảnh hoặc đánh giá trong lượt. */
export interface PatientVisit {
  key: string;
  date: string;
  code?: string;
  at?: string;
  inferred: boolean;
  wounds: Visit[];
}

/** Lượt khám của bệnh nhân (qua các vết truyền vào), mới nhất trước. Lượt có bản ghi nhưng chưa có ảnh nào vẫn hiện. */
export function patientVisits<I extends VImg, E extends VEv>(
  woundIds: string[],
  images: I[],
  evaluations: E[],
  records: (VRec & { patientId: string })[] = [],
  patientId?: string,
): PatientVisit[] {
  const map = new Map<string, PatientVisit>();
  for (const id of woundIds) {
    for (const v of woundVisits(id, images, evaluations, records)) {
      let pv = map.get(v.key);
      if (!pv) {
        pv = { key: v.key, date: v.date, code: v.code, at: v.at, inferred: v.inferred, wounds: [] };
        map.set(v.key, pv);
      }
      pv.wounds.push(v);
    }
  }

  return [...map.values()].sort((a, b) => -visitOrder(a, b));
}

/** Nhóm lượt khám theo ngày, giữ thứ tự đã sắp (mới nhất trước). Hai lượt cùng ngày nằm chung một nhóm, mỗi lượt một dòng. */
export function visitsByDay<V extends Pick<PatientVisit, 'date'>>(visits: V[]): { date: string; visits: V[] }[] {
  const out: { date: string; visits: V[] }[] = [];
  for (const v of visits) {
    const last = out[out.length - 1];
    if (last && last.date === v.date) last.visits.push(v);
    else out.push({ date: v.date, visits: [v] });
  }
  return out;
}

/** Mã lượt kế tiếp của bệnh nhân: LK01, LK02... */
export function nextVisitCode(records: { patientId: string; code: string }[], patientId: string): string {
  const max = records
    .filter((r) => r.patientId === patientId)
    .reduce((m, r) => Math.max(m, Number(r.code.replace(/\D/g, '')) || 0), 0);
  return `LK${String(max + 1).padStart(2, '0')}`;
}

/**
 * Lượt đang mở của bệnh nhân để "Thêm ảnh vào lần khám này": lượt có mã bắt đầu gần nhất trong hôm nay (giờ Việt Nam).
 * Lượt của ngày trước không còn mở. Không có thì bác sĩ bắt đầu lượt mới.
 */
export function openVisit<R extends VRec & { patientId: string }>(
  records: R[],
  patientId: string,
  today: string,
): R | undefined {
  return records
    .filter((r) => r.patientId === patientId && day(vn(r.startedAt)) === today)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
}

export function methodOfArea(im: VImg): string | undefined {
  if (im.frameFit === 'beyond' && im.independentArea) return 'Đo độc lập · ' + im.independentArea.method;
  if (im.stampReview?.accepted && !im.stamp?.invalidatedAt && im.stampEstimate?.areaCm2 === im.stampReview.areaCm2)
    return 'Đo theo tem';
  if (im.independentArea && confirmedArea(im) === null) return 'Đo độc lập · ' + im.independentArea.method;
  return (im.verification ? im.verification.referenceMethod : im.measureMethod) || undefined;
}

// Dùng cùng cách đối chiếu trên phiếu và màn so sánh ảnh.
export function methodWarning(before?: string | null, current?: string | null) {
  const key = (s?: string | null) => s?.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!key(before) || !key(current)) return 'Thiếu thông tin phương pháp đo. Chưa thể đối chiếu hai số đo.';
  return key(before) === key(current) ? null : 'Hai lần dùng phương pháp đo khác nhau. Chênh lệch có thể do cách đo.';
}

export function compareVisits(current: Visit, base: Visit): CompareLine {
  if (current.areaCm2 != null && base.areaCm2 != null && methodWarning(base.areaMethod, current.areaMethod))
    return { kind: 'insufficient', methodMismatch: true };
  return compareArea(current.areaCm2, base.areaCm2);
}

export type CompareLine =
  | { kind: 'no_baseline' }
  | { kind: 'insufficient'; methodMismatch?: boolean }
  | { kind: 'same' }
  | { kind: 'down' | 'up'; pct: number; under1?: boolean };

/** (hiện tại − mốc) / mốc × 100. Thiếu số đo ở một trong hai đầu, hoặc mốc bằng 0: chưa đủ dữ liệu. */
export function compareArea(current: number | null, base: number | null): CompareLine {
  if (current === null || base === null || !Number.isFinite(current) || !Number.isFinite(base) || base <= 0)
    return { kind: 'insufficient' };
  if (current === base) return { kind: 'same' };
  const raw = ((current - base) / base) * 100;
  const pct = Math.round(Math.abs(raw));
  return { kind: raw < 0 ? 'down' : 'up', pct, ...(pct === 0 ? { under1: true } : {}) };
}

export interface VisitSummary {
  count: number;
  /** Số lần khám chưa có diện tích đã xác nhận. */
  unmeasured: number;
  previous: CompareLine;
  first: CompareLine;
  latest: Visit | null;
}

/**
 * Tóm tắt cho thẻ vết. Mốc "lần trước" là lần khám liền trước theo ngày, kể cả khi lần đó thiếu số đo (khi đó dòng này
 * "Chưa đủ dữ liệu"); không nhảy qua lần thiếu số đo để tìm lần có số đo.
 */
export function visitSummary(visits: Visit[]): VisitSummary {
  const n = visits.length;
  const latest = visits[n - 1] ?? null;
  if (n <= 1)
    return {
      count: n,
      unmeasured: visits.filter((v) => v.areaCm2 === null).length,
      previous: { kind: 'no_baseline' },
      first: { kind: 'no_baseline' },
      latest,
    };
  return {
    count: n,
    unmeasured: visits.filter((v) => v.areaCm2 === null).length,
    previous: compareVisits(latest!, visits[n - 2]),
    first: compareVisits(latest!, visits[0]),
    latest,
  };
}

/**
 * Mẫu nghiệm thu thẻ "Diễn biến diện tích": dòng tóm tắt và các phép so sánh được phép hiện.
 * - measured: số lần khám có số đo hợp lệ (mỗi lượt tính một lần dù có nhiều ảnh, vì Visit đã gộp theo lượt).
 * - lines: chỉ so sánh khi cả hai lượt đều có số đo; lần trước cũng là lần đầu thì chỉ một dòng. Không có dòng "Chưa đủ dữ liệu".
 */
export function areaTrend(visits: Visit[]): {
  measured: number;
  count: number;
  headline: string;
  lines: { label: string; text: string }[];
} {
  const n = visits.length;
  const ok = (v: Visit | undefined) => !!v && v.areaCm2 !== null && Number.isFinite(v.areaCm2) && v.areaCm2 > 0;
  const measured = visits.filter((v) => v.areaCm2 !== null).length;
  const lines: { label: string; text: string }[] = [];
  const last = visits[n - 1];
  if (n >= 2 && ok(last)) {
    const prev = visits[n - 2];
    if (ok(prev)) lines.push({ label: 'So với lần trước', text: compareText(compareVisits(last, prev)) });
    if (n >= 3 && ok(visits[0]))
      lines.push({ label: 'So với lần đầu', text: compareText(compareVisits(last, visits[0])) });
  }
  return { measured, count: n, headline: `Đã đo ${measured} trong ${n} lần khám`, lines };
}

export function compareText(c: CompareLine): string {
  switch (c.kind) {
    case 'no_baseline':
      return 'Chưa có lần đối chiếu';
    case 'insufficient':
      return c.methodMismatch ? 'Phương pháp đo khác hoặc chưa rõ' : 'Chưa đủ dữ liệu';
    case 'same':
      return 'Không đổi';
    case 'down':
      return c.under1 ? 'Giảm dưới 1%' : `Giảm ${c.pct}%`;
    case 'up':
      return c.under1 ? 'Tăng dưới 1%' : `Tăng ${c.pct}%`;
  }
}

/** Lần khám mà ảnh thuộc về (để dải ảnh hiện diện tích của đúng lần đó). */
export function visitOfImage(visits: Visit[], imageId: string): Visit | undefined {
  return visits.find((v) => v.imageIds.includes(imageId));
}

/** Ngày khám gần nhất của bệnh nhân, xét các vết thương truyền vào (người gọi lọc theo quyền xem). null là chưa có lần khám. */
export function lastVisitDate<I extends VImg, E extends VEv>(
  woundIds: string[],
  images: I[],
  evaluations: E[],
  records?: VRec[],
): string | null {
  let best: string | null = null;
  for (const id of woundIds) {
    const v = woundVisits(id, images, evaluations, records).at(-1);
    if (v && (best === null || v.date > best)) best = v.date;
  }
  return best;
}

/** Lần khám gần nhất của bệnh nhân (ngày và giờ nếu có), cho dòng "Khám gần nhất". */
export function lastVisit<I extends VImg, E extends VEv>(
  woundIds: string[],
  images: I[],
  evaluations: E[],
  records?: VRec[],
): Visit | null {
  let best: Visit | null = null;
  for (const id of woundIds) {
    const v = woundVisits(id, images, evaluations, records).at(-1);
    if (v && (best === null || visitOrder(v, best) > 0)) best = v;
  }
  return best;
}

/** dd/mm, thêm năm khi khác năm hiện tại (để phân biệt). */
export function shortVisitDate(iso: string, today: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return y === today.slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${y}`;
}

export type PatientSort = 'default' | 'recent' | 'oldest' | 'code';
export const PATIENT_SORT_LABEL: Record<PatientSort, string> = {
  default: 'Mặc định (hồ sơ của mình, mới cập nhật trước)',
  recent: 'Mới khám nhất',
  oldest: 'Lâu chưa cập nhật',
  code: 'Theo mã hồ sơ',
};

/**
 * Sắp xếp danh sách bệnh nhân (đã tìm và lọc) trước khi phân trang. 'default' giữ thứ tự người gọi đưa vào.
 * Hai cách theo ngày: chưa có lần khám luôn nằm cuối; trùng ngày thì theo mã hồ sơ rồi id (thứ tự phụ ổn định).
 * 'code': tên hiển thị trên giao diện bác sĩ là mã hồ sơ (quyết định 05/12/2026), nên xếp theo mã.
 */
export function sortPatients<P extends { id: string; code: string }>(
  list: P[],
  sort: PatientSort,
  lastOf: (p: P) => string | null,
): P[] {
  if (sort === 'default') return list;
  const tie = (a: P, b: P) => a.code.localeCompare(b.code, 'vi', { numeric: true }) || a.id.localeCompare(b.id);
  if (sort === 'code') return [...list].sort(tie);
  const withDate = list.map((p) => ({ p, d: lastOf(p) }));
  return withDate
    .sort((a, b) => {
      if (a.d === null || b.d === null) return a.d === b.d ? tie(a.p, b.p) : a.d === null ? 1 : -1;
      const c = sort === 'recent' ? b.d.localeCompare(a.d) : a.d.localeCompare(b.d);
      return c || tie(a.p, b.p);
    })
    .map((x) => x.p);
}

export interface CardArea {
  /** Lần khám đo gần nhất (diện tích đã xác nhận) hoặc null khi chưa lần nào có số đo. */
  latest: Visit | null;
  /** Lần đo hợp lệ liền trước lần đo gần nhất (khác lần khám) hoặc null. */
  previous: Visit | null;
  /** Thay đổi (%) giữa hai số đo; null khi thiếu một trong hai. */
  change: CompareLine | null;
  /** true: lần đo trước cũng là lần khám liền trước (không bỏ qua lần khám thiếu số đo). */
  adjacent: boolean;
}

/**
 * Thẻ vết ở hồ sơ bệnh nhân: diện tích gần nhất và thay đổi so với lần đo trước.
 * - Chỉ dùng diện tích bác sĩ đã xác nhận (Visit.areaCm2, đã lọc trong build); thiếu số đo không bao giờ coi là 0.
 * - Phần trăm chỉ tính khi có hai số đo hợp lệ (> 0) của cùng vết, ở hai lần khám khác nhau.
 * - Lần khám gần nhất chưa đo thì vẫn hiện số đo gần nhất kèm ngày của chính lần đo đó (màn gọi ghi ngày), không gán cho lần khám mới.
 */
export function cardArea(visits: Visit[]): CardArea {
  const ok = (v: Visit) => v.areaCm2 !== null && Number.isFinite(v.areaCm2) && v.areaCm2 > 0;
  const measured = visits.filter(ok);
  const latest = measured[measured.length - 1] ?? null;
  const previous = measured.length >= 2 ? measured[measured.length - 2] : null;
  const change = latest && previous && latest.key !== previous.key ? compareVisits(latest, previous) : null;
  const adjacent = !!latest && !!previous && visits.indexOf(latest) - visits.indexOf(previous) === 1;
  return { latest, previous, change, adjacent };
}

/**
 * Tab Đánh giá của hồ sơ vết: ba chỉ số. current là lần đo gần nhất; previous so với lần đo hợp lệ liền trước (cardArea);
 * first so với lần đo hợp lệ đầu tiên, chỉ khi lần đầu khác lần gần nhất. Thiếu số đo: null (màn ghi "—").
 */
export function areaStats(visits: Visit[]): {
  current: Visit | null;
  previous: CompareLine | null;
  first: CompareLine | null;
  unmeasuredLatest: Visit | null;
} {
  const c = cardArea(visits);
  const firstMeasured = visits.find((v) => v.areaCm2 !== null && Number.isFinite(v.areaCm2) && v.areaCm2 > 0) ?? null;
  const first =
    c.latest && firstMeasured && firstMeasured.key !== c.latest.key ? compareVisits(c.latest, firstMeasured) : null;
  // Lần khám mới nhất chưa có số đo (khác lần đo gần nhất): giao diện phải tách số đo cũ khỏi lần khám hiện tại.
  const last = visits.length ? visits[visits.length - 1] : null;
  const unmeasuredLatest = last && (!c.latest || last.key !== c.latest.key) && last.areaCm2 === null ? last : null;
  return { current: c.latest, previous: c.change, first, unmeasuredLatest };
}

/** Mỗi lượt so sánh dùng đúng một ảnh, ưu tiên đại diện rồi nguồn số đo của lượt cũ. */
export function visitPhoto<T extends { id: string; setRole?: string; status: string }>(
  visit: Visit,
  images: T[],
): T | undefined {
  const usable = images.filter(
    (i) => visit.imageIds.includes(i.id) && i.status !== 'excluded' && i.setRole !== 'supporting',
  );
  return (
    usable.find((i) => i.setRole === 'representative') ??
    usable.find((i) => visit.areaFrom?.kind !== 'evaluation' && i.id === visit.areaFrom?.id) ??
    usable[0]
  );
}

/** Lượt có ảnh xem được, mới nhất trước. Giữ ảnh phụ, bỏ ảnh bị loại hoặc đã thay. */
export function photoVisits<I extends VImg & { replacedBy?: string }>(visits: Visit[], images: I[]) {
  const byId = new Map(images.map((i) => [i.id, i]));
  return [...visits].reverse().flatMap((visit) => {
    const photos = visit.imageIds.flatMap((id) => {
      const im = byId.get(id);
      return im && im.status !== 'excluded' && !im.replacedBy ? [im] : [];
    });
    const primary = visitPhoto(visit, photos);
    return primary ? [{ visit, primary, ids: new Set(photos.map((i) => i.id)) }] : [];
  });
}

/** Danh sách bộ ảnh xếp mới trước. Luôn giữ bộ đang xem trong cặp. */
export function adjacentPair(choices: { visit: { key: string }; primary: { id: string } }[], key?: string) {
  const at = choices.findIndex((item) => item.visit.key === key);
  if (at < 0 || choices.length < 2) return null;
  const newer = Math.min(at, choices.length - 2);
  return { truoc: choices[newer + 1].primary.id, sau: choices[newer].primary.id };
}

/** Thang diện tích xuất phát từ 0, gồm 3–5 khoảng với một ít chỗ trống trên đỉnh. */
export function areaTicks(max: number) {
  const target = max > 0 && Number.isFinite(max) ? max * 1.1 : 1;
  const unit = 10 ** Math.floor(Math.log10(target / 5));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * unit).find((n) => n >= target / 5) ?? unit * 10;
  const count = Math.min(5, Math.max(3, Math.ceil(target / step - 1e-9)));
  return Array.from({ length: count + 1 }, (_, i) => Number((i * step).toPrecision(10)));
}

/** Giữ tọa độ thời gian tuyến tính. Gom nhãn và vùng chạm, không dịch điểm đo. */
export function visitAxis(visits: Visit[], time: boolean, viewport: number, cell: number) {
  const timed = visits.map((v) => (v.at && /[T ]\d{2}:\d{2}/.test(v.at) ? Date.parse(v.at) : NaN));
  const daysOnly = time && !timed.some(Number.isFinite);
  const times = daysOnly ? visits.map((v) => Date.parse(v.date)) : timed;
  const entries = visits.map((v, i) => ({ v, i, t: times[i] }));
  const rows = time ? entries.filter((r) => Number.isFinite(r.t)).sort((a, b) => a.t - b.t) : entries;
  const omitted = time ? entries.filter((r) => !Number.isFinite(r.t)) : [];
  const first = rows[0]?.t,
    span = (rows.at(-1)?.t ?? 0) - first;
  const visible = Math.max(1, Math.min(rows.length, Math.floor(viewport / cell)));
  const column = Math.max(cell, viewport / visible);
  const width = time ? Math.max(viewport, cell, rows.length * cell * 0.7) : rows.length * column;
  const points = rows.map((r) => ({
    ...r,
    x: time ? (span ? cell / 2 + ((r.t - first) / span) * (width - cell) : width / 2) : (r.i + 0.5) * column,
  }));
  const groups: (typeof points)[] = [];
  for (const point of points) {
    const last = groups.at(-1);
    if (time && last && point.x - last[0].x < cell - 0.01) last.push(point);
    else groups.push([point]);
  }
  return { points, groups, width, column, omitted, daysOnly };
}
