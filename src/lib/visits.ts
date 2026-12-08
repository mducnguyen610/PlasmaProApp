/**
 * 08/12/2026 (hồ sơ diễn tiến): "lần khám" của một vết thương. Hàm thuần, chạy được bằng node.
 *
 * Dữ liệu không có bảng lần khám riêng, nên lần khám được suy từ bản ghi của bác sĩ:
 * - Ảnh do bác sĩ chụp (source khác 'patient') và đánh giá chính thức (Evaluation) của vết thương.
 * - Bản ghi có visitId (từ 08/12/2026, quy trình chụp gắn ảnh và đánh giá cùng một mã) gom theo mã đó.
 * - Bản ghi cũ không có visitId gom theo ngày (ảnh theo ngày chụp, đánh giá theo ngày đánh giá); đánh giá gắn ảnh thì theo ảnh.
 *   Bản ghi cũ cùng ngày với một lần khám có mã thì nhập vào lần khám đó.
 * - Ảnh bệnh nhân tự gửi không tạo lần khám (vẫn đi qua quy trình bác sĩ xem xét). Phiếu nháp không nằm trong evaluations nên không tính.
 * Một lần khám có nhiều ảnh vẫn là một lần.
 *
 * Diện tích của lần khám là diện tích bác sĩ đã xác nhận: ảnh đã gán số đo (status 'labeled', areaCm2 khác null; ảnh mã nhỏ nhất,
 * cùng quy tắc với biểu đồ), nếu không có thì diện tích ghi trên đánh giá. Số AI/AR chưa kiểm chứng không bao giờ được dùng.
 * Mọi diện tích trong ứng dụng là cm² nên phép so sánh luôn cùng đơn vị.
 */

type VImg = { id: string; woundId: string; source: string; status: string; areaCm2: number | null; captureDate: string; visitId?: string };
type VEv = { id: string; woundId: string; date: string; areaCm2: number | null; imageId?: string; visitId?: string };

export interface Visit {
  /** Mã lần khám: visitId, hoặc "d:yyyy-mm-dd" với bản ghi cũ. */
  key: string;
  woundId: string;
  /** Ngày khám thực tế (yyyy-mm-dd). */
  date: string;
  imageIds: string[];
  evaluationIds: string[];
  /** Diện tích bác sĩ đã xác nhận (cm²) hoặc null. */
  areaCm2: number | null;
  areaFrom: { kind: 'image' | 'evaluation'; id: string } | null;
}

const day = (s: string) => s.slice(0, 10);

/** Diện tích đã xác nhận của một ảnh: chỉ ảnh bác sĩ đã gán số đo. */
export function confirmedArea(im: Pick<VImg, 'status' | 'areaCm2'>): number | null {
  return im.status === 'labeled' && im.areaCm2 !== null && Number.isFinite(im.areaCm2) ? im.areaCm2 : null;
}

/** Ảnh có tạo lần khám không: ảnh bác sĩ chụp hoặc ảnh mô phỏng; ảnh bệnh nhân gửi thì không. */
export const isVisitImage = (im: Pick<VImg, 'source'>) => im.source !== 'patient';

export function woundVisits<I extends VImg, E extends VEv>(woundId: string, images: I[], evaluations: E[]): Visit[] {
  const imgs = images.filter((i) => i.woundId === woundId && isVisitImage(i));
  const evs = evaluations.filter((e) => e.woundId === woundId);
  const groups = new Map<string, { imgs: I[]; evs: E[] }>();
  const add = (key: string) => { let g = groups.get(key); if (!g) { g = { imgs: [], evs: [] }; groups.set(key, g); } return g; };
  const imgKey = (im: I) => im.visitId ?? evs.find((e) => e.imageId === im.id && e.visitId)?.visitId ?? `d:${day(im.captureDate)}`;
  for (const im of imgs) add(imgKey(im)).imgs.push(im);
  for (const e of evs) {
    const linked = e.imageId ? imgs.find((i) => i.id === e.imageId) : undefined;
    add(e.visitId ?? (linked ? imgKey(linked) : `d:${day(e.date)}`)).evs.push(e);
  }
  const dateOf = (g: { imgs: I[]; evs: E[] }) => {
    const ds = g.evs.length ? g.evs.map((e) => day(e.date)) : g.imgs.map((i) => day(i.captureDate));
    return ds.sort()[0];
  };
  // Bản ghi cũ (gom theo ngày) cùng ngày với một lần khám có mã: nhập vào lần khám đó (lần có mã đầu tiên theo thứ tự mã).
  const explicit = [...groups.entries()].filter(([k]) => !k.startsWith('d:')).sort(([a], [b]) => a.localeCompare(b));
  for (const [k, g] of [...groups.entries()]) {
    if (!k.startsWith('d:')) continue;
    const target = explicit.find(([, eg]) => dateOf(eg) === k.slice(2));
    if (target) { target[1].imgs.push(...g.imgs); target[1].evs.push(...g.evs); groups.delete(k); }
  }
  const out: Visit[] = [...groups.entries()].map(([key, g]) => {
    const measured = g.imgs.filter((i) => confirmedArea(i) !== null).sort((a, b) => a.id.localeCompare(b.id))[0];
    const evArea = [...g.evs].reverse().find((e) => e.areaCm2 !== null && Number.isFinite(e.areaCm2));
    const areaFrom = measured ? { kind: 'image' as const, id: measured.id } : evArea ? { kind: 'evaluation' as const, id: evArea.id } : null;
    return {
      key, woundId, date: dateOf(g),
      imageIds: g.imgs.map((i) => i.id), evaluationIds: g.evs.map((e) => e.id),
      areaCm2: measured ? confirmedArea(measured) : evArea ? evArea.areaCm2 : null,
      areaFrom,
    };
  });
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

export type CompareLine =
  | { kind: 'no_baseline' }
  | { kind: 'insufficient' }
  | { kind: 'same' }
  | { kind: 'down' | 'up'; pct: number; under1?: boolean };

/** (hiện tại − mốc) / mốc × 100. Thiếu số đo ở một trong hai đầu, hoặc mốc bằng 0: chưa đủ dữ liệu. */
export function compareArea(current: number | null, base: number | null): CompareLine {
  if (current === null || base === null || !Number.isFinite(current) || !Number.isFinite(base) || base <= 0) return { kind: 'insufficient' };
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
  if (n <= 1) return { count: n, unmeasured: visits.filter((v) => v.areaCm2 === null).length, previous: { kind: 'no_baseline' }, first: { kind: 'no_baseline' }, latest };
  return {
    count: n,
    unmeasured: visits.filter((v) => v.areaCm2 === null).length,
    previous: compareArea(latest!.areaCm2, visits[n - 2].areaCm2),
    first: compareArea(latest!.areaCm2, visits[0].areaCm2),
    latest,
  };
}

export function compareText(c: CompareLine): string {
  switch (c.kind) {
    case 'no_baseline': return 'Chưa có lần đối chiếu';
    case 'insufficient': return 'Chưa đủ dữ liệu';
    case 'same': return 'Không đổi';
    case 'down': return c.under1 ? 'Giảm dưới 1%' : `Giảm ${c.pct}%`;
    case 'up': return c.under1 ? 'Tăng dưới 1%' : `Tăng ${c.pct}%`;
  }
}

/** Lần khám mà ảnh thuộc về (để dải ảnh hiện diện tích của đúng lần đó). */
export function visitOfImage(visits: Visit[], imageId: string): Visit | undefined {
  return visits.find((v) => v.imageIds.includes(imageId));
}

/** Ngày khám gần nhất của bệnh nhân, xét các vết thương truyền vào (người gọi lọc theo quyền xem). null là chưa có lần khám. */
export function lastVisitDate<I extends VImg, E extends VEv>(woundIds: string[], images: I[], evaluations: E[]): string | null {
  let best: string | null = null;
  for (const id of woundIds) {
    const v = woundVisits(id, images, evaluations).at(-1);
    if (v && (best === null || v.date > best)) best = v.date;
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
  recent: 'Khám gần đây nhất',
  oldest: 'Lâu chưa khám',
  code: 'Theo mã hồ sơ',
};

/**
 * Sắp xếp danh sách bệnh nhân (đã tìm và lọc) trước khi phân trang. 'default' giữ thứ tự người gọi đưa vào.
 * Hai cách theo ngày: chưa có lần khám luôn nằm cuối; trùng ngày thì theo mã hồ sơ rồi id (thứ tự phụ ổn định).
 * 'code': tên hiển thị trên giao diện bác sĩ là mã hồ sơ (quyết định 05/12/2026), nên xếp theo mã.
 */
export function sortPatients<P extends { id: string; code: string }>(list: P[], sort: PatientSort, lastOf: (p: P) => string | null): P[] {
  if (sort === 'default') return list;
  const tie = (a: P, b: P) => a.code.localeCompare(b.code, 'vi', { numeric: true }) || a.id.localeCompare(b.id);
  if (sort === 'code') return [...list].sort(tie);
  const withDate = list.map((p) => ({ p, d: lastOf(p) }));
  return withDate.sort((a, b) => {
    if (a.d === null || b.d === null) return a.d === b.d ? tie(a.p, b.p) : a.d === null ? 1 : -1;
    const c = sort === 'recent' ? b.d.localeCompare(a.d) : a.d.localeCompare(b.d);
    return c || tie(a.p, b.p);
  }).map((x) => x.p);
}
