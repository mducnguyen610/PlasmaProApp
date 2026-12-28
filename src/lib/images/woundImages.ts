/**
 * Ảnh của một vết thương cho tab Ảnh và ảnh bìa (danh sách vết, ảnh mặc định của tab Ảnh). Hàm thuần, chạy được bằng node.
 *
 * - Thời điểm của ảnh: thời điểm chụp nếu biết (capture.capturedAt khi nguồn ngày chụp đáng tin, WoundImage.capturedAt,
 *   hoặc giờ bắt đầu lượt khám của ảnh lượt khám). Không biết thời điểm chụp thì dùng thời điểm gửi và ghi "Gửi lúc…".
 * - Ảnh bìa: ảnh mới nhất BIẾT thời điểm chụp của vết (kể cả ảnh bệnh nhân tự chụp); ảnh "Không sử dụng" (đã loại, đã chụp lại) không làm bìa.
 *   Không có ảnh nào biết thời điểm chụp thì lấy ảnh gửi mới nhất. Vuốt xem ảnh khác không đổi ảnh bìa.
 * - Dải ảnh: mới nhất trước.
 */
import { visitTime } from '../wound/visits.ts';

type WImg = {
  id: string;
  woundId: string;
  demoAsset?: number;
  source: string;
  status: string;
  visitId?: string;
  captureDate: string;
  uploadDate: string;
  capturedAt?: string;
  captureSetId?: string;
  displayCover?: boolean;
  setRole?: 'representative' | 'supporting';
  capture?: { capturedAt: string | null; sourceDateKnown?: boolean };
  send?: { lastTryAt?: string; sentAt?: string };
};
type WVisit = { id: string; code: string; startedAt: string };

export interface ImageWhen {
  kind: 'captured' | 'sent' | 'date';
  iso: string | null;
  date: string;
}

const vnDate = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 420 * 60000).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
};
const ymdText = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;

export function imageWhen(im: WImg, visits: WVisit[] = []): ImageWhen {
  const cap = im.capture?.capturedAt && im.capture.sourceDateKnown !== false ? im.capture.capturedAt : null;
  const at = cap ?? im.capturedAt ?? null;
  if (at) return { kind: 'captured', iso: at, date: im.captureDate };
  const v = im.visitId ? visits.find((x) => x.id === im.visitId) : undefined;
  if (v && im.source !== 'patient') return { kind: 'captured', iso: v.startedAt, date: im.captureDate };
  const sent = im.send?.sentAt ?? im.send?.lastTryAt ?? null;
  if (im.source === 'patient') return { kind: 'sent', iso: sent, date: im.uploadDate || im.captureDate };
  return { kind: 'date', iso: null, date: im.captureDate };
}

const sortKey = (im: WImg, visits: WVisit[]) => {
  const w = imageWhen(im, visits);
  return w.iso ?? `${w.date}T00:00:00.000Z`;
};

/** Ảnh của vết, mới nhất trước. Mặc định bỏ ảnh "Không sử dụng". */
export function woundImagesNewest<I extends WImg>(
  images: I[],
  woundId: string,
  visits: WVisit[] = [],
  opts: { includeExcluded?: boolean } = {},
): I[] {
  return images
    .filter((i) => i.woundId === woundId && (opts.includeExcluded || i.status !== 'excluded'))
    .sort((a, b) => sortKey(b, visits).localeCompare(sortKey(a, visits)) || b.id.localeCompare(a.id));
}

/** Ảnh bìa của vết. */
export function coverImage<I extends WImg>(images: I[], woundId: string, visits: WVisit[] = []): I | undefined {
  // Ảnh hỗ trợ của bộ ảnh không làm bìa; bìa của lần khám có bộ ảnh là ảnh đại diện.
  const list = woundImagesNewest(images, woundId, visits).filter((i) => i.setRole !== 'supporting');
  const source = list.find((i) => imageWhen(i, visits).kind === 'captured') ?? list[0];
  if (!source?.captureSetId) return source;
  return (
    images.find(
      (i) =>
        i.woundId === woundId && i.captureSetId === source.captureSetId && i.displayCover && i.status !== 'excluded',
    ) ?? source
  );
}

/** Dòng nguồn và thời gian dưới ảnh: "Ảnh lần khám · 08/12/2026 · 15:00 · LK03", "Bệnh nhân tự chụp · 09/12/2026 · 08:00". */
export function imageSourceLine(im: WImg, visits: WVisit[] = []): string {
  if (im.source === 'demo') return im.demoAsset && im.demoAsset > 6 ? 'Md Masudul Islam · CC BY 4.0' : 'Ảnh mẫu cũ';
  const w = imageWhen(im, visits);
  const when = w.iso ? `${vnDate(w.iso)} · ${visitTime(w.iso)}` : ymdText(w.date);
  if (im.source === 'patient')
    return w.kind === 'captured'
      ? `Bệnh nhân tự chụp · ${when}`
      : `Bệnh nhân gửi · Gửi lúc ${w.iso ? `${vnDate(w.iso)} ${visitTime(w.iso)}` : ymdText(w.date)}`;

  return `Ảnh bác sĩ chụp · ${when}`;
}
