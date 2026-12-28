import type { AppData } from '../types';
import type { CauseGroupCode, CauseSubtypeCode, WoundCause } from '../assessment/clinicalCatalog';
import { CAUSE_GROUPS, locationText } from '../assessment/clinicalCatalog.ts';
import { areaOf, draftSummary, isOtherSite, locationToDraft, naturalLocation, searchText } from './woundSites.ts';

type Entry<T> = { key: string; value: T; at: string };
function topFour<T>(items: Entry<T>[]) {
  const counts = new Map<string, Entry<T> & { count: number }>();
  for (const item of items) {
    const prev = counts.get(item.key);
    counts.set(item.key, { ...item, count: (prev?.count ?? 0) + 1, at: prev && prev.at > item.at ? prev.at : item.at });
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || b.at.localeCompare(a.at) || a.key.localeCompare(b.key))
    .slice(0, 4)
    .map((x) => x.value);
}

export function managedWounds(data: Pick<AppData, 'patients' | 'wounds'>, doctor?: string) {
  if (!doctor) return [];
  const active = new Set(data.patients.filter((p) => p.doctorId === doctor && !p.archivedAt).map((p) => p.id));
  return data.wounds.filter((w) => active.has(w.patientId));
}

export function frequentSites(data: Pick<AppData, 'patients' | 'wounds'>, doctor?: string) {
  return topFour(
    managedWounds(data, doctor).flatMap((w) => {
      // Hồ sơ cũ chưa có locationBy dùng cùng phạm vi với danh sách vị trí gần đây.
      if (
        (w.locationBy && w.locationBy !== doctor) ||
        !w.locationCode ||
        isOtherSite(w.locationCode.site) ||
        w.locationCode.site === 'unknown_site'
      )
        return [];
      const value = locationToDraft(w.locationCode);
      // Vết cũ chưa ghi mặt, số ngón vẫn là vị trí thường dùng; bác sĩ chọn thêm sau khi chạm.
      const key = draftSummary(value) ?? naturalLocation(w.locationCode);
      return key ? [{ key, value, at: w.updatedAt ?? w.startDate }] : [];
    }),
  );
}

/** Tên "Vị trí khác" bác sĩ này đã nhập trong cùng vùng cơ thể, hay dùng nhất trước. */
export function otherSiteNames(data: Pick<AppData, 'patients' | 'wounds'>, doctor: string | undefined, area: string) {
  return topFour(
    managedWounds(data, doctor).flatMap((w) => {
      const loc = w.locationCode;
      if ((w.locationBy && w.locationBy !== doctor) || !loc || !isOtherSite(loc.site) || areaOf(loc)?.code !== area)
        return [];
      const full = locationText(loc);
      const name = w.location.startsWith(full)
        ? w.location
            .slice(full.length)
            .replace(/^\s*·\s*/, '')
            .trim()
        : '';
      return name ? [{ key: searchText(name), value: name, at: w.updatedAt ?? w.startDate }] : [];
    }),
  );
}

const aliases: Partial<Record<CauseGroupCode | CauseSubtypeCode, string>> = {
  diabetic: 'đtđ tiểu đường',
  diabetic_foot_ulcer: 'loét chân đái tháo đường',
  venous: 'tm suy tm tĩnh mạch',
  arterial: 'đm động mạch',
  surgical: 'mổ sau mổ phẫu thuật',
  pressure: 'tỳ đè loét ép áp lực',
  trauma: 'tai nạn chấn thương',
  abrasion: 'xây xát',
  laceration: 'đứt rách',
  burn: 'phỏng',
  unknown_cause: 'chưa rõ không rõ',
};

const options = CAUSE_GROUPS.flatMap((g) => {
  const details: { code: CauseSubtypeCode | null; label: string }[] = g.subtypes.length
    ? [...g.subtypes]
    : [{ code: null, label: g.label }];
  return details.map((s) => ({
    group: g.code,
    subtype: s.code,
    label: s.label,
    groupLabel: g.label,
    tokens: searchText([g.label, s.label, aliases[g.code], s.code && aliases[s.code]].join(' ')).split(' '),
  }));
});
export type CauseOption = (typeof options)[number];

export function searchCauses(text: string) {
  const q = searchText(text);
  if (!q) return text.trim() ? [] : options;
  const terms = q.split(' ');
  if (q === 'ti' || q === 'ty') return options.filter((o) => o.group === 'pressure');
  return options
    .filter((o) => terms.every((term) => o.tokens.some((t) => t.startsWith(term))))
    .sort((a, b) => Number(searchText(b.label).startsWith(q)) - Number(searchText(a.label).startsWith(q)));
}

// Chỉ nhận các nguyên nhân đã lưu. Không dùng đặc điểm bệnh nhân hay vị trí vết.
export function frequentCauses(causes: (WoundCause | undefined)[], doctor?: string) {
  return topFour(
    causes.flatMap((c) => {
      if (!doctor || !c || c.by !== doctor) return [];
      const value = options.find((o) => o.group === c.group && o.subtype === c.subtype);
      return value ? [{ key: value.subtype ?? value.group, value, at: c.at }] : [];
    }),
  );
}
