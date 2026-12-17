import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';

import { HistoryPhotoTile, photoDay } from '@/components/history';
import { Text } from '@/components/Text';
import { DataOverview, FilterBar, FilterSheet, filterDefaults, type FilterDef, type FilterValues } from '@/components/Filters';
import { Card, Empty, Header, Muted, Screen, SearchField, useLayoutTier } from '@/components/ui';
import { DATA_STATUS_LABEL, dataStatus, datasetCounts, VERIFICATION_LABEL, type DataStatus } from '@/lib/captureRecord';
import { CAUSE_GROUPS } from '@/lib/clinicalCatalog';
import { imageRow, inRange, type RangeKey } from '@/lib/imageRows';
import type { VerificationStatus } from '@/lib/types';
import { formatAreaDisplay } from '@/lib/naming';
import { photoVisits, visitTime, woundVisits } from '@/lib/visits';
import { fmtDate } from '@/lib/format';
import { matchesCode } from '@/lib/patientIdentity';
import { todayIso, useStore } from '@/lib/store';
import { C, layout, numeric, size, T } from '@/theme';

const STATUS_KEYS = Object.keys(DATA_STATUS_LABEL) as DataStatus[];

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 12.2): Hình ảnh của bác sĩ. Lọc theo hồ sơ (mã), vết thương và thời gian.
 * 02/12/2026 (album ảnh ba tầng): tầng 1 là lưới ảnh (hai cột trên điện thoại). Mỗi ô: ảnh tỉ lệ 4:3 cắt vừa khung (không kéo giãn),
 * chip trạng thái đo (số đo bác sĩ hoặc "Chưa đo"), ngày chụp, một dòng "BN · VT" để phân biệt khi album có nhiều bệnh nhân.
 * Nhận diện, AI/AR, tham chiếu, kiểm chứng không mất: chuyển sang màn Chi tiết ảnh (tầng 3). Chạm ô mở màn Xem ảnh (tầng 2).
 * Danh sách dùng FlatList (chỉ dựng ô đang thấy). Màn này ở lại dưới màn Xem ảnh trong ngăn xếp nên ô tìm, bộ lọc và vị trí cuộn giữ nguyên khi quay lại.
 * 02/12/2026 (dashboard và điều hướng bác sĩ): gộp màn Dữ liệu cũ vào đây, chỉ còn một danh sách ảnh. Thêm bộ lọc nhóm nguyên nhân,
 * kiểm chứng và trạng thái dữ liệu (captureRecord.dataStatus, không đổi tiêu chí), mục "Tổng quan dữ liệu" thu gọn có sáu số liệu
 * (chạm một số để lọc theo trạng thái đó), tiêu chí đủ điều kiện và ghi chú quyền xuất. Xuất dữ liệu vẫn chỉ ở màn Dữ liệu của quản trị.
 * 02/12/2026 (tối ưu bộ lọc): một hàng ô tìm + nút "Lọc (n)"; tiêu chí mở trong bảng FilterSheet (mỗi tiêu chí một hàng, lựa chọn mở riêng);
 * chip của tiêu chí đang áp dụng một hàng cuộn ngang. Kiểm chứng tách đủ trạng thái (Chưa kiểm chứng, Phù hợp, Không phù hợp,
 * Không có kết quả để kiểm chứng), không gộp thành "Đã kiểm chứng". Tổng quan dữ liệu thu còn một khối ba số; chi tiết mở trong bảng riêng.
 */
export default function DoctorImages() {
  const { data, me } = useStore();
  const params = useLocalSearchParams<{ trangThai?: string }>();
  const [q, setQ] = useState('');
  const [f, setF] = useState<FilterValues>(() => ({ range: 'all', wound: 'all', visit: 'all', cause: 'all', verify: 'all', status: STATUS_KEYS.includes(params.trangThai as DataStatus) ? params.trangThai as string : 'all' }));
  const [sheet, setSheet] = useState(false);
  const range = f.range as RangeKey; const cause = f.cause as string; const verify = f.verify as string; const status = f.status as DataStatus | 'all';
  const { width } = useWindowDimensions();
  const tier = useLayoutTier();
  const mine = data.patients.filter((p) => p.doctorId === me?.id && !p.archivedAt);
  const matched = mine.filter((p) => matchesCode(p, q));
  const single = q.trim() && matched.length === 1 ? matched[0] : undefined;
  const woundOpts = single ? data.wounds.filter((w) => w.patientId === single.id) : [];
  // Vết thương đang lọc phải thuộc bệnh nhân đang xác định; đổi bệnh nhân thì giá trị không còn hợp lệ được coi là "Tất cả".
  const wf = woundOpts.some((w) => w.id === f.wound) ? f.wound as string : 'all';
  const today = todayIso();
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
  // Bề rộng ô: cùng lề và bề rộng tối đa với Screen; hai cột trên điện thoại, ba hoặc bốn cột khi rộng.
  const gutter = layout.gutter[tier];
  const content = Math.min(width, size.maxContent + gutter * 2) - gutter * 2;
  const cols = content >= 600 ? 4 : content >= 420 ? 3 : 2;
  const gap = 12;
  const tileW = Math.floor((content - gap * (cols - 1)) / cols);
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
  const setStatus = (v: DataStatus | 'all') => setF((x) => ({ ...x, status: v }));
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
  const listRef = useRef<FlatList>(null);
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
    router.push({ pathname: '/wound-history/[woundId]/anh/[imageId]', params: { woundId, imageId } });
  };

  const head = <View style={{ gap: 10, marginBottom: 12 }}>
    <FilterBar defs={defs} values={shown} onOpen={() => setSheet(true)} onClear={(k) => setF((x) => ({ ...x, ...(k === 'wound' ? { visit: 'all' } : {}), [k]: filterDefaults(defs)[k] }))}
      search={<SearchField label="Lọc theo mã bệnh nhân" value={q} onChangeText={value => {
        setQ(value);
        setF(x => ({ ...x, wound: 'all', visit: 'all' }));
      }} placeholder="Tìm mã bệnh nhân" />} />
    <DataOverview title="Tổng quan dữ liệu" scope="Tính trên toàn bộ ảnh của các hồ sơ đang phụ trách, không theo ô tìm và bộ lọc."
      items={[{ label: 'Tổng ảnh', value: counts.total, testID: 'tq-tong' }, { label: 'Tham chiếu', value: counts.withReference, testID: 'tq-tham-chieu' }, { label: 'Đủ điều kiện xuất', value: counts.eligible, testID: 'tq-du-dieu-kien' }]}>
      {(close) => <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }} testID="so-lieu">
          {stat('Tổng số ảnh', counts.total, 'so-tong')}
          {stat('Có diện tích tham chiếu', counts.withReference, 'so-tham-chieu')}
          {stat('Có đánh giá lâm sàng', counts.withEvaluation, 'so-danh-gia')}
        </View>
        <Text style={{ color: C.textSoft, fontSize: T.caption, fontWeight: '600' }}>Theo điều kiện xuất (chạm để lọc album)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }} testID="so-trang-thai">
          {STATUS_KEYS.map((k) => stat(DATA_STATUS_LABEL[k], byStatus[k], `so-${k}`, k, k === 'eligible' ? 'green' : k === 'excluded' ? undefined : 'amber', close))}
        </View>
        <Muted>Đủ điều kiện xuất: chất lượng Đạt, nhãn đã xác nhận, ảnh được dùng, bệnh nhân đồng ý. Trạng thái ghi lý do đầu tiên còn thiếu.</Muted>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Ionicons name="lock-closed-outline" size={16} color={C.textSoft} style={{ marginTop: 3 }} />
          <Muted style={{ flex: 1 }}>Quản trị viên được cấp quyền mới xuất được.</Muted>
        </View>
      </>}
    </DataOverview>
    <Text style={{ color: C.textSoft, fontWeight: '700', fontSize: T.small }} testID="dem-anh">{filtered ? `${rows.length} ảnh khớp tìm kiếm và bộ lọc` : 'Tất cả ảnh'}</Text>
    <FilterSheet visible={sheet} defs={defs} values={shown} onApply={(v) => setF(v)} onClose={() => setSheet(false)} />
  </View>;

  return (
    <Screen header={<Header home="/doctor" title="Hình ảnh" subtitle={`${rows.length} ảnh`} />}
      renderList={(style) => (
        <FlatList
          testID="danh-sach-anh"
          ref={listRef}
          // Chỉ ghi vị trí khi màn đang hiện: lúc màn bị ẩn, trình duyệt có thể đưa vùng cuộn về 0.
          onScroll={(e) => { if (focused.current) offset.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={32}
          data={rows}
          key={cols}
          numColumns={cols}
          keyExtractor={(r) => r.im.id}
          contentContainerStyle={style}
          columnWrapperStyle={cols > 1 ? { gap } : undefined}
          ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
          ListHeaderComponent={head}
          ListEmptyComponent={<Card><Empty icon="images-outline" text="Không có ảnh phù hợp bộ lọc." /></Card>}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          windowSize={7}
          renderItem={({ item: { im, row, st } }) => (
            <HistoryPhotoTile testID={`anh-${im.id}`} image={im} width={tileW}
              title={photoDay(im)} sub={`${row.patientCode} · ${row.woundCode}`}
              label={`Xem ảnh ${im.id}, ${row.patientCode} ${row.woundCode}, ${photoDay(im)}, ${im.areaCm2 !== null ? formatAreaDisplay(im.areaCm2) : 'chưa đo'}, ${row.verification.toLowerCase()}, ${DATA_STATUS_LABEL[st as DataStatus].toLowerCase()}`}
              onPress={() => open(im.woundId, im.id)} />
          )}
        />
      )} />
  );
}
