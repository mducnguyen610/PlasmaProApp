import { AlbumBand, ActivityHeading, useActivityDay } from '@/components/ActivityHeading';
import { byPeriod, photoTime, recordTime, type Period } from '@/lib/activityGroups';
import { localDay } from '@/lib/course';
import { DoctorSearchRow } from '@/components/DoctorSearchRow';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';

import { HistoryPhotoTile, photoDay } from '@/components/history';
import { Text } from '@/components/Text';
import { MoreMenu } from '@/components/MoreMenu';
import { Sheet } from '@/components/Sheet';
import { ActiveFilters, activeFilterCount, FilterSheet, filterDefaults, type FilterDef, type FilterValues } from '@/components/Filters';
import { Card, Empty, Header, Muted, Screen, useLayoutTier } from '@/components/ui';
import { DATA_STATUS_LABEL, dataStatus, datasetCounts, VERIFICATION_LABEL, type DataStatus } from '@/lib/captureRecord';
import { CAUSE_GROUPS } from '@/lib/clinicalCatalog';
import { imageRow, inRange, type RangeKey } from '@/lib/imageRows';
import type { VerificationStatus } from '@/lib/types';
import { formatAreaDisplay } from '@/lib/naming';
import { photoVisits, visitTime, woundVisits } from '@/lib/visits';
import { fmtDate } from '@/lib/format';
import { matchesCode } from '@/lib/patientIdentity';
import { useStore } from '@/lib/store';
import { C, layout, numeric, size, space, T } from '@/theme';

const STATUS_KEYS = Object.keys(DATA_STATUS_LABEL) as DataStatus[];

export default function DoctorImages() {
  const params = useLocalSearchParams<{ trangThai?: string; scanned?: string; scanAt?: string }>();
  return <Album key={params.scanAt} scanned={params.scanned} trangThai={params.scanned ? undefined : params.trangThai} />;
}

function Album({ scanned, trangThai }: { scanned?: string; trangThai?: string }) {
  const { data, me } = useStore();
  const mine = data.patients.filter(p => p.doctorId === me?.id && !p.archivedAt);
  const [q, setQ] = useState(() => mine.find(p => p.id === scanned)?.code ?? '');
  const [f, setF] = useState<FilterValues>(() => ({ range: 'all', wound: 'all', visit: 'all', cause: 'all', verify: 'all', status: STATUS_KEYS.includes(trangThai as DataStatus) ? trangThai as string : 'all' }));
  const [individual, setIndividual] = useState(!!trangThai);
  const [overview, setOverview] = useState(false);
  const [exact, setExact] = useState(scanned ?? '');
  const [sheet, setSheet] = useState(false);
  const range = f.range as RangeKey; const cause = f.cause as string; const verify = f.verify as string; const status = f.status as DataStatus | 'all';
  const { width, fontScale } = useWindowDimensions();
  const tier = useLayoutTier();
  const matched = mine.filter(p => exact ? p.id === exact : matchesCode(p, q));
  const single = q.trim() && matched.length === 1 ? matched[0] : undefined;
  const woundOpts = single ? data.wounds.filter((w) => w.patientId === single.id) : [];
  // Vết thương đang lọc phải thuộc bệnh nhân đang xác định; đổi bệnh nhân thì giá trị không còn hợp lệ được coi là "Tất cả".
  const wf = woundOpts.some((w) => w.id === f.wound) ? f.wound as string : 'all';
  const today = useActivityDay();
  const all = data.images.filter((im) => mine.some((p) => p.id === im.patientId));
  const visitsFor = (id: FilterValues[string]) => {
    if (!single || !woundOpts.some(w => w.id === id)) return [];
    const photos = all.filter(im => im.patientId === single.id && im.woundId === id);
    return photoVisits(woundVisits(String(id), photos, data.evaluations, data.visits ?? []), photos);
  };
  const visits = visitsFor(wf);
  const current = visits.find(c => c.visit.key === f.visit);
  const visitOptions = (draft: FilterValues) => {
    const list = draft.wound === wf ? visits : visitsFor(draft.wound);
    return list.length ? [{ value: 'all', label: 'Tất cả' }, ...list.map(({ visit: v }) => ({
      value: v.key, short: v.code ?? fmtDate(v.date),
      label: [v.code, fmtDate(v.date), v.at && !v.inferred ? visitTime(v.at) : null].filter(Boolean).join(' · '),
    }))] : [];
  };
  const counts = datasetCounts(data, all);
  const statusOf = new Map<string, DataStatus>(all.map((im) => [im.id, dataStatus(data, im)]));
  const byStatus = Object.fromEntries(STATUS_KEYS.map((k) => [k, all.filter((im) => statusOf.get(im.id) === k).length])) as Record<DataStatus, number>;
  const rows = all
    .filter((im) => matched.some((p) => p.id === im.patientId))
    .filter((im) => wf === 'all' || im.woundId === wf)
    .filter(im => !current || current.ids.has(im.id))
    .filter((im) => {
      if (cause === 'all') return true;
      const w = data.wounds.find((x) => x.id === im.woundId);
      return cause === 'none' ? !w?.cause : w?.cause?.group === cause;
    })
    .filter((im) => verify === 'all' || (verify === 'unverified' ? !im.verification : im.verification?.status === verify))
    .map((im) => ({ im, row: imageRow(im, data.patients, data.wounds, formatAreaDisplay), st: statusOf.get(im.id)! }))
    .filter(({ st }) => status === 'all' || st === status)
    .filter(({ row }) => inRange(row, range, today))
    .sort((a, b) => b.row.capturedAt.localeCompare(a.row.capturedAt) || b.im.id.localeCompare(a.im.id));
  // Chỉ gộp theo bộ đã lưu. Ảnh lẻ và ảnh cũ không suy đoán theo ngày.
  const sets = new Map(data.captureSets?.map(set => [set.id, set]));
  const visitsById = new Map(data.visits?.map(v => [v.id, v]));
  const byId = new Map(all.map(im => [im.id, im]));
  const matching = new Set(rows.map(r => r.im.id));
  const seen = new Set<string>();
  const tiles = rows.flatMap(r => {
    const im = r.im;
    const set = im.captureSetId ? sets.get(im.captureSetId) : undefined;
    if (!set || set.patientId !== im.patientId || set.woundId !== im.woundId || set.visitId !== im.visitId || !set.imageIds.includes(im.id))
      return [{ ...r, count: 0 }];
    if (individual) return [{ ...r, count: 0 }];
    if (set.status === 'replaced' || seen.has(set.id)) return [];
    seen.add(set.id);
    const members = set.imageIds.map(id => byId.get(id)).filter(x => x && x.captureSetId === set.id &&
      x.patientId === set.patientId && x.woundId === set.woundId && x.visitId === set.visitId);
    // Khi lọc từng ảnh (kiểm chứng, điều kiện xuất), ảnh mở đầu cũng phải khớp.
    const eligible = members.filter(x => x && matching.has(x.id) && x.status !== 'excluded');
    const cover = eligible.find(x => x?.id === set.representativeImageId) ?? eligible[0] ?? im;
    return [{ ...r, im: cover, count: members.length }];
  });
  // Phân biệt nhiều bộ cùng vết, kể cả khi tiêu đề nhóm đã thay ngày hôm nay.
  const setCounts = new Map<string, number>();
  for (const { im, count } of tiles) {
    if (count) setCounts.set(im.woundId, (setCounts.get(im.woundId) ?? 0) + 1);
  }
  const grouped = !q.trim() && !exact;
  const gutter = layout.gutter[tier];
  const content = Math.min(width - 2 * gutter, tier === 'desktop' ? layout.maxContentWide : size.maxContent);
  const available = content - (grouped ? 2 * space.m : 0);
  const gap = space.s;
  // Ba cột trên điện thoại. Khi tăng chữ, ưu tiên đủ chỗ cho mã và ngày.
  const maxColumns = tier === 'phone' ? 3 : 6;
  const cols = Math.max(2, Math.min(maxColumns, Math.floor((available + gap) / (size.albumMin * fontScale + gap))));
  const tileW = Math.floor((available - gap * (cols - 1)) / cols);
  // Một phần tử FlatList là một hàng ảnh, không chia cùng hàng cho hai nhóm.
  type Tile = typeof tiles[number];
  type AlbumRow = { key: string; cells: Tile[]; label?: Period; end: boolean; count: number };
  const album: AlbumRow[] = [];
  const append = (items: Tile[], label?: Period) => {
    for (let i = 0; i < items.length; i += cols) {
      album.push({ key: items[i].im.id, cells: items.slice(i, i + cols), label: i === 0 ? label : undefined, end: i + cols >= items.length, count: items.length });
    }
  };
  if (!grouped) append(tiles);
  else {
    const at = (t: Tile) => photoTime(t.im);
    for (const group of byPeriod(tiles.sort((a, b) => at(b) - at(a)), at, today)) append(group.items, group.label);
  }
  const filtered = !!q.trim() || range !== 'all' || wf !== 'all' || cause !== 'all' || verify !== 'all' || status !== 'all';
  // Cấu hình tiêu chí của Hình ảnh; giá trị lấy từ danh mục dùng chung (CAUSE_GROUPS, VERIFICATION_LABEL, DATA_STATUS_LABEL).
  const defs: FilterDef[] = [
    { key: 'range', label: 'Ngày chụp', options: [{ value: 'all', label: 'Mọi thời điểm' }, { value: '7', label: '7 ngày gần nhất', short: '7 ngày' }, { value: '30', label: '30 ngày gần nhất', short: '30 ngày' }, { value: '90', label: '90 ngày gần nhất', short: '90 ngày' }] },
    { key: 'wound', resetOnChange: ['visit'], label: 'Vết thương', options: single ? [{ value: 'all', label: 'Tất cả' }, ...woundOpts.map((w) => ({ value: w.id, label: `${w.code}${w.location ? ` · ${w.location}` : ''}`, short: w.code }))] : [], emptyHint: 'Chọn bệnh nhân trước' },
    { key: 'visit', label: 'Lần khám', options: visitOptions({ wound: wf }), optionsFor: visitOptions, emptyHint: 'Chọn vết có ảnh khám' },
    { key: 'cause', label: 'Nguyên nhân', options: [{ value: 'all', label: 'Tất cả' }, ...CAUSE_GROUPS.map((g) => ({ value: g.code, label: g.label })), { value: 'none', label: 'Chưa ghi nguyên nhân' }] },
    { key: 'verify', label: 'Kiểm chứng', options: [{ value: 'all', label: 'Tất cả' }, { value: 'unverified', label: 'Chưa kiểm chứng' }, ...(Object.keys(VERIFICATION_LABEL) as VerificationStatus[]).map((k) => ({ value: k, label: VERIFICATION_LABEL[k] }))] },
    { key: 'status', label: 'Điều kiện xuất', options: [{ value: 'all', label: 'Tất cả' }, ...STATUS_KEYS.map((k) => ({ value: k, label: DATA_STATUS_LABEL[k] }))] },
  ];
  const shown: FilterValues = { ...f, wound: wf, visit: current?.visit.key ?? 'all' };
  const setStatus = (v: DataStatus | 'all') => { setIndividual(true); setF(x => ({ ...x, status: v })); };
  // Một số liệu của Tổng quan dữ liệu; chạm để lọc album theo trạng thái tương ứng (chạm lại để bỏ lọc).
  const stat = (label: string, n: number, testID: string, st?: DataStatus, tone?: 'amber' | 'green', close?: () => void) => {
    const on = !!st && status === st;
    const color = tone === 'amber' && n > 0 ? C.amber : tone === 'green' && n > 0 ? C.green : C.text;
    return <Pressable key={testID} testID={testID} disabled={!st} onPress={() => { if (!st) return; setStatus(on ? 'all' : st); close?.(); }}
      accessibilityRole={st ? 'button' : undefined} accessibilityState={st ? { selected: on } : undefined}
      accessibilityLabel={`${label}: ${n}${st ? (on ? ', đang lọc, chạm để bỏ lọc' : ', chạm để lọc') : ''}`}
      style={({ pressed }) => ({ flexGrow: 1, flexBasis: '30%', minWidth: 96, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 10, gap: 2,
        backgroundColor: on ? C.primarySoft : pressed ? C.bg : 'transparent', borderWidth: on ? 1.5 : 0, borderColor: C.primary })}>
      <Text style={[{ color, fontSize: 22, lineHeight: 28, fontWeight: '700' }, numeric]}>{String(n)}</Text>
      <Text style={{ color: C.textSoft, fontSize: T.small, lineHeight: 19 }}>{label}</Text>
    </Pressable>;
  };
  // Vị trí cuộn: màn album ở lại dưới màn Xem ảnh nên ô tìm và bộ lọc còn nguyên; trên web vùng cuộn bị ẩn có thể mất vị trí,
  // nên lưu vị trí khi cuộn và đặt lại khi màn được mở lại. Chạm hai lần liền vào một ô chỉ mở Xem ảnh một lần.
  const listRef = useRef<FlatList<AlbumRow>>(null);
  const offset = useRef(0);
  const saved = useRef(0);
  const navAt = useRef(false);
  const focused = useRef(true);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    const y = saved.current;
    saved.current = 0;
    if (y <= 0) return () => { focused.current = false; };
    // Đặt lại vài lần trong lúc màn hiện ra (trên web vùng cuộn chỉ nhận vị trí khi đã hiển thị).
    const go = () => listRef.current?.scrollToOffset({ offset: y, animated: false });
    const timers = [0, 120, 350].map((t) => setTimeout(go, t));
    return () => { focused.current = false; timers.forEach(clearTimeout); };
  }, []));
  const open = (woundId: string, imageId: string) => {
    if (navAt.current) return;
    navAt.current = true;
    // Ghi vị trí ngay lúc mở ảnh; sự kiện cuộn phát sinh khi màn bị ẩn không ghi đè giá trị này.
    saved.current = offset.current;
    setTimeout(() => { navAt.current = false; }, 1000);
    router.push({ pathname: '/wound-history/[woundId]/anh/[imageId]', params: { woundId, imageId, album: '1' } });
  };

  const countActive = activeFilterCount(defs, shown);
  const close = () => setOverview(false);
  const head = <View style={{ gap: space.s, marginBottom: space.m }}>
    <DoctorSearchRow label="Lọc theo mã bệnh nhân" value={q} onChangeText={value => {
          setExact('');
          setQ(value);
          setF(x => ({ ...x, wound: 'all', visit: 'all' }));
        }}
      scanLabel="Quét mã tìm ảnh" onScan={() => router.push({ pathname: '/patients/new', params: { from: 'album' } })}
      filterLabel={countActive ? `Lọc ảnh, ${countActive} tiêu chí` : 'Lọc ảnh'} filtered={countActive > 0} onFilter={() => setSheet(true)} />
    <ActiveFilters defs={defs} values={shown} onClear={k => setF(x => ({ ...x, ...(k === 'wound' ? { visit: 'all' } : {}), [k]: filterDefaults(defs)[k] }))} />
    <Sheet visible={overview} title="Tổng quan dữ liệu" onClose={close} testID="tong-quan-du-lieu-chi-tiet">
        <Muted>Thống kê gồm tất cả ảnh thuộc hồ sơ đang phụ trách. Tìm kiếm và bộ lọc không làm thay đổi số liệu này.</Muted>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }} testID="so-lieu">
          {stat('Tổng số ảnh', counts.total, 'so-tong')}
          {stat('Có diện tích tham chiếu', counts.withReference, 'so-tham-chieu')}
          {stat('Có đánh giá lâm sàng', counts.withEvaluation, 'so-danh-gia')}
        </View>
        <Text style={{ color: C.textSoft, fontSize: T.caption, fontWeight: '600' }}>Theo điều kiện xuất (chạm để lọc album)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }} testID="so-trang-thai">
          {STATUS_KEYS.map((k) => stat(DATA_STATUS_LABEL[k], byStatus[k], `so-${k}`, k, k === 'eligible' ? 'green' : k === 'excluded' ? undefined : 'amber', close))}
        </View>
        <Muted>Ảnh đủ điều kiện xuất khi đạt yêu cầu chất lượng, có nhãn đã xác nhận, được phép sử dụng và có sự đồng ý của bệnh nhân.</Muted>
        <Muted>Nếu ảnh chưa đủ điều kiện, ứng dụng hiển thị lý do đầu tiên.</Muted>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Ionicons name="lock-closed-outline" size={16} color={C.textSoft} style={{ marginTop: 3 }} />
          <Muted style={{ flex: 1 }}>Chỉ quản trị viên được cấp quyền mới có thể xuất dữ liệu.</Muted>
        </View>
    </Sheet>
    {(filtered || individual) && <Text style={{ color: C.textSoft, fontWeight: '700', fontSize: T.small }} testID="dem-anh">
      {individual ? (filtered ? rows.length + ' ảnh phù hợp' : 'Tất cả ảnh') : tiles.length + ' kết quả'}
    </Text>}
    <FilterSheet visible={sheet} defs={defs} values={shown} onApply={(v) => setF(v)} onClose={() => setSheet(false)} />
  </View>;

  return (
    <Screen header={<Header help="album" title="Hình ảnh" rightInline right={
      <MoreMenu title="Hình ảnh" items={[
        { label: individual ? 'Xem theo bộ ảnh' : 'Xem tất cả ảnh', icon: 'images-outline', testID: 'doi-kieu-album', onPress: () => setIndividual(!individual) },
        { label: 'Tổng quan dữ liệu', icon: 'stats-chart-outline', testID: 'tong-quan-du-lieu', onPress: () => setOverview(true) },
      ]} renderTrigger={show => <Pressable testID="menu-album" onPress={show} accessibilityRole="button" accessibilityLabel="Menu hình ảnh"
        style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="ellipsis-vertical" size={24} color={C.text} />
      </Pressable>} />
    } />}
      renderList={(style, reportOffset) => (
        <FlatList<AlbumRow>
          testID="danh-sach-anh"
          ref={listRef}
          // Chỉ ghi vị trí khi màn đang hiện: lúc màn bị ẩn, trình duyệt có thể đưa vùng cuộn về 0.
          onScroll={(e) => { reportOffset(e.nativeEvent.contentOffset.y); if (focused.current) offset.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={32}
          data={album}
          key={cols}
          keyExtractor={r => r.key}
          contentContainerStyle={style}
          ListHeaderComponent={head}
          ListEmptyComponent={<Card><Empty icon="images-outline" text={filtered ? 'Không có ảnh phù hợp với bộ lọc.' : 'Chưa có ảnh để hiển thị.'} /></Card>}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          windowSize={7}
          renderItem={({ item, index }) => {
            const rowView = <View style={{ flexDirection: 'row', gap }}>
              {item.cells.map(({ im, row, count }) => {
                const visit = im.visitId ? visitsById.get(im.visitId) : undefined;
                const compact = tileW < size.albumCaption * fontScale;
                const title = [row.patientCode, row.woundCode].join(compact ? '\n' : ' · ');
                const code = visit?.patientId === im.patientId ? visit.code : undefined;
                const at = photoTime(im);
                const day = grouped && at && im.capture?.sourceDateKnown !== false ? localDay(at) : undefined;
                const date = day ? (day === today ? '' : fmtDate(day).slice(0, 5)) : photoDay(im);
                const repeated = count > 0 && (setCounts.get(im.woundId) ?? 0) > 1;
                const visitTime = repeated && code ? recordTime(visit?.startedAt) : '';
                const caption = repeated ? [code, visitTime].filter(Boolean).join(' · ') : code;
                const sub = [date, caption].filter(Boolean).join(compact || visitTime || date.length > 5 ? '\n' : ' ');
                const detail = [row.patientCode, row.woundCode, day ? fmtDate(day) : photoDay(im), caption, count ? count + ' ảnh' : im.id].filter(Boolean).join(', ');
                return <HistoryPhotoTile key={im.id} testID={`anh-${im.id}`} image={im} width={tileW} albumCount={count}
                  title={title} sub={sub} label={detail}
                  onPress={() => open(im.woundId, im.id)} />;
              })}
            </View>;
            if (!grouped) return <View style={{ marginTop: index ? space.m : 0 }}>{rowView}</View>;
            return <View>
              {item.label && <ActivityHeading label={item.label} first={index === 0} count={item.count} />}
              <AlbumBand start={!!item.label} end={item.end}>{rowView}</AlbumBand>
            </View>;
          }}
        />
      )} />
  );
}
