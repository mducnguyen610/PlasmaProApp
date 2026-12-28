import { patientTitle } from '@/lib/patient/patientIdentity';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { AlbumBand, ActivityHeading, useActivityDay } from '@/components/base/ActivityHeading';
import { activityTime, byPeriod, photoTime, recordTime, type Period } from '@/lib/roles/activityGroups';
import { localDay } from '@/lib/plan/course';
import { PatientScanRow } from '@/components/base/SearchRow';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';

import { HistoryPhotoTile, photoDay } from '@/components/base/history';
import { Text } from '@/components/base/Text';
import { TabActions } from '@/components/base/TabActions';
import { Sheet } from '@/components/base/Sheet';
import { useDoctorListFilters } from '@/components/roles/useDoctorListFilters';
import {
  ActiveFilters,
  activeFilterCount,
  FilterSheet,
  filterDefaults,
  NoFilterResults,
  type FilterDef,
  type FilterValues,
} from '@/components/base/Filters';
import { Card, Empty, Header, Muted, Screen, TextLink, useLayoutTier } from '@/components/base/ui';
import {
  DATA_STATUS_LABEL,
  dataStatus,
  datasetCounts,
  VERIFICATION_LABEL,
  type DataStatus,
} from '@/lib/capture/captureRecord';
import { CAUSE_GROUPS } from '@/lib/assessment/clinicalCatalog';
import { imageRow, inRange, type RangeKey } from '@/lib/images/imageRows';
import type { VerificationStatus } from '@/lib/types';
import { formatAreaDisplay } from '@/lib/naming';
import { photoVisits, visitTime, woundVisits } from '@/lib/wound/visits';
import { fmtDate } from '@/lib/format';
import { useStore } from '@/lib/store';
import { evaluationList } from '@/lib/assessment/evaluationList';
import { EvaluationLegend } from '@/components/assessment/EvaluationMark';
import { EVALUATION_TODO } from '@/theme.status';
import { features } from '@/lib/variant';
import { C, layout, navigation, numeric, size, space, T, radius } from '@/theme';

const STATUS_KEYS = (Object.keys(DATA_STATUS_LABEL) as DataStatus[]).filter(
  (k) => features.consent || k !== 'no_consent',
);

export default function DoctorImages() {
  const params = useLocalSearchParams<{ trangThai?: string; scanned?: string; scanAt?: string }>();
  const [individual, setIndividual] = useState(!!params.trangThai && !params.scanned);
  // Lần quét mới tạo lại album. Khi bỏ chọn, chỉ chuyển tiếp các tiêu chí độc lập với hồ sơ.
  const [retained, setRetained] = useState<FilterValues>();
  return (
    <Album
      key={JSON.stringify([params.scanned, params.scanAt])}
      scanned={params.scanned}
      trangThai={params.scanned ? undefined : params.trangThai}
      individual={individual}
      setIndividual={setIndividual}
      retained={params.scanned ? undefined : retained}
      onRetain={setRetained}
    />
  );
}

function Album({
  scanned,
  trangThai,
  individual,
  setIndividual,
  retained,
  onRetain,
}: {
  scanned?: string;
  trangThai?: string;
  individual: boolean;
  setIndividual: (value: boolean) => void;
  retained?: FilterValues;
  onRetain: (values: FilterValues | undefined) => void;
}) {
  const { data, me } = useStore();
  const mine = data.patients.filter((p) => p.doctorId === me?.id && !p.archivedAt);
  const scope = useLocalSearchParams<{ vet?: string; lan?: string }>();
  const [f, setF] = useState<FilterValues>(
    () =>
      retained ?? {
        range: 'all',
        wound: (scanned && scope.vet) || 'all',
        visit: (scanned && scope.lan) || 'all',
        cause: 'all',
        verify: 'all',
        status: STATUS_KEYS.includes(trangThai as DataStatus) ? (trangThai as string) : 'all',
      },
  );
  const [overview, setOverview] = useState(false);
  const exact = scanned;
  const [sheet, setSheet] = useState(false);
  const range = f.range as RangeKey;
  const cause = f.cause as string;
  const verify = f.verify as string;
  const status = f.status as DataStatus | 'all';
  const { width, fontScale } = useWindowDimensions();
  const tier = useLayoutTier();
  const matched = exact ? mine.filter((p) => p.id === exact) : mine;
  const single = exact && matched.length === 1 ? matched[0] : undefined;
  const recordTitles = new Map(mine.map((p) => [p.id, patientTitle(p)]));
  const woundNames = new Map(data.wounds.map((w) => [w.id, doctorWoundName(w, data)]));
  const woundOpts = single ? data.wounds.filter((w) => w.patientId === single.id) : [];
  // Vết thương đang lọc phải thuộc bệnh nhân đang xác định; đổi bệnh nhân thì giá trị không còn hợp lệ được coi là "Tất cả".
  const wf = woundOpts.some((w) => w.id === f.wound) ? (f.wound as string) : 'all';
  const today = useActivityDay();
  const all = data.images.filter((im) => mine.some((p) => p.id === im.patientId));
  const visitsFor = (id: FilterValues[string]) => {
    if (!single || !woundOpts.some((w) => w.id === id)) return [];
    const photos = all.filter((im) => im.patientId === single.id && im.woundId === id);
    return photoVisits(woundVisits(String(id), photos, data.evaluations, data.visits ?? []), photos);
  };
  const visits = visitsFor(wf);
  const current = visits.find((c) => c.visit.key === f.visit);
  const visitOptions = (draft: FilterValues) => {
    const list = draft.wound === wf ? visits : visitsFor(draft.wound);
    return list.length
      ? [
          { value: 'all', label: 'Tất cả' },
          ...list.map(({ visit: v }) => ({
            value: v.key,
            short: v.code ?? fmtDate(v.date),
            label: [fmtDate(v.date), v.at && !v.inferred ? visitTime(v.at) : null].filter(Boolean).join(' · '),
          })),
        ]
      : [];
  };
  const todo = new Map(
    evaluationList(data, me?.id)
      .filter((r) => r.key.startsWith('bo-'))
      .map((r) => [r.key.slice(3), r.state === 'done' ? undefined : r.state]),
  );
  const counts = datasetCounts(data, all);
  const statusOf = new Map<string, DataStatus>(all.map((im) => [im.id, dataStatus(data, im)]));
  const byStatus = Object.fromEntries(
    STATUS_KEYS.map((k) => [k, all.filter((im) => statusOf.get(im.id) === k).length]),
  ) as Record<DataStatus, number>;
  const rows = all
    .filter((im) => matched.some((p) => p.id === im.patientId))
    .filter((im) => wf === 'all' || im.woundId === wf)
    .filter((im) => !current || current.ids.has(im.id))
    .filter((im) => {
      if (cause === 'all') return true;
      const w = data.wounds.find((x) => x.id === im.woundId);
      return cause === 'none' ? !w?.cause : w?.cause?.group === cause;
    })
    .filter(
      (im) => verify === 'all' || (verify === 'unverified' ? !im.verification : im.verification?.status === verify),
    )
    .map((im) => ({ im, row: imageRow(im, data.patients, data.wounds, formatAreaDisplay), st: statusOf.get(im.id)! }))
    .filter(({ st }) => status === 'all' || st === status)
    .filter(({ row }) => inRange(row, range, today))
    .sort((a, b) => b.row.capturedAt.localeCompare(a.row.capturedAt) || b.im.id.localeCompare(a.im.id));
  // Chỉ gộp theo bộ đã lưu. Ảnh lẻ và ảnh cũ không suy đoán theo ngày.
  const sets = new Map(data.captureSets?.map((set) => [set.id, set]));
  const byId = new Map(all.map((im) => [im.id, im]));
  const matching = new Set(rows.map((r) => r.im.id));
  const seen = new Set<string>();
  const tiles = rows.flatMap((r) => {
    const im = r.im;
    const set = im.captureSetId ? sets.get(im.captureSetId) : undefined;
    if (
      !set ||
      set.patientId !== im.patientId ||
      set.woundId !== im.woundId ||
      set.visitId !== im.visitId ||
      !set.imageIds.includes(im.id)
    )
      return [{ ...r, count: 0 }];
    if (individual) return [{ ...r, count: 0 }];
    if (set.status === 'replaced' || seen.has(set.id)) return [];
    seen.add(set.id);
    const members = set.imageIds
      .map((id) => byId.get(id))
      .filter(
        (x) =>
          x &&
          x.captureSetId === set.id &&
          x.patientId === set.patientId &&
          x.woundId === set.woundId &&
          x.visitId === set.visitId,
      );
    // Khi lọc từng ảnh (kiểm chứng, điều kiện xuất), ảnh mở đầu cũng phải khớp.
    const eligible = members.filter((x) => x && matching.has(x.id) && x.status !== 'excluded');
    const cover = eligible.find((x) => x?.id === set.representativeImageId) ?? eligible[0] ?? im;
    return [{ ...r, im: cover, count: members.length }];
  });
  const todoOf = (im: (typeof all)[number], count: number) =>
    count && im.captureSetId ? todo.get(im.captureSetId) : undefined;
  const todoCounts = { none: 0, draft: 0, reconfirm: 0 };
  for (const t of tiles) {
    const state = todoOf(t.im, t.count);
    if (state) todoCounts[state]++;
  }
  const tileAt = (im: (typeof all)[number], count: number) =>
    (count && im.captureSetId ? sets.get(im.captureSetId)?.capturedAt : undefined) ??
    im.capture?.capturedAt ??
    im.capturedAt;
  const tileTime = (im: (typeof all)[number], count: number) => activityTime(tileAt(im, count)) || photoTime(im);
  const grouped = !exact;
  const gutter = layout.gutter[tier];
  const content = Math.min(width - 2 * gutter, tier === 'desktop' ? layout.maxContentWide : size.maxContent);
  const available = content;
  const gap = space.s;
  // Điện thoại tối đa ba cột, máy hẹp hai cột; chữ lớn thì giảm cột để chú thích đủ chỗ xuống dòng.
  const maxColumns = tier === 'phone' ? (width / fontScale < 360 ? 2 : 3) : 6;
  const cols = Math.max(2, Math.min(maxColumns, Math.floor((available + gap) / (size.albumMin * fontScale + gap))));
  const tileW = Math.floor((available - gap * (cols - 1)) / cols);
  // Một phần tử FlatList là một hàng ảnh, không chia cùng hàng cho hai nhóm.
  type Tile = (typeof tiles)[number];
  type AlbumRow = { key: string; cells: Tile[]; label?: Period; count: number };
  const album: AlbumRow[] = [];
  const append = (items: Tile[], label?: Period) => {
    for (let i = 0; i < items.length; i += cols) {
      album.push({
        key: items[i].im.id,
        cells: items.slice(i, i + cols),
        label: i === 0 ? label : undefined,
        count: items.length,
      });
    }
  };
  if (!grouped) append(tiles);
  else {
    const at = (t: Tile) => tileTime(t.im, t.count);
    for (const group of byPeriod(
      tiles.sort((a, b) => at(b) - at(a)),
      at,
      today,
    ))
      append(group.items, group.label);
  }
  const filtered =
    !!exact || range !== 'all' || wf !== 'all' || cause !== 'all' || verify !== 'all' || status !== 'all';
  // Cấu hình tiêu chí của Hình ảnh; giá trị lấy từ danh mục dùng chung (CAUSE_GROUPS, VERIFICATION_LABEL, DATA_STATUS_LABEL).
  const defs: FilterDef[] = [
    {
      key: 'range',
      label: 'Ngày chụp',
      options: [
        { value: 'all', label: 'Mọi thời điểm' },
        { value: '7', label: '7 ngày gần nhất', short: '7 ngày' },
        { value: '30', label: '30 ngày gần nhất', short: '30 ngày' },
        { value: '90', label: '90 ngày gần nhất', short: '90 ngày' },
      ],
    },
    {
      key: 'wound',
      resetOnChange: ['visit'],
      label: 'Vết thương',
      options: single
        ? [
            { value: 'all', label: 'Tất cả' },
            ...woundOpts.map((w) => ({ value: w.id, label: doctorWoundName(w, data) })),
          ]
        : [],
      emptyHint: 'Chọn bệnh nhân trước',
    },
    {
      key: 'visit',
      label: 'Thời điểm chụp',
      options: visitOptions({ wound: wf }),
      optionsFor: visitOptions,
      emptyHint: 'Chọn vết thương đã có ảnh',
    },
    {
      key: 'cause',
      label: 'Nguyên nhân',
      options: [
        { value: 'all', label: 'Tất cả' },
        ...CAUSE_GROUPS.map((g) => ({ value: g.code, label: g.label })),
        { value: 'none', label: 'Chưa ghi nguyên nhân' },
      ],
    },
    ...(individual
      ? [
          {
            key: 'verify',
            label: 'Kiểm chứng',
            options: [
              { value: 'all', label: 'Tất cả' },
              { value: 'unverified', label: 'Chưa kiểm chứng' },
              ...(Object.keys(VERIFICATION_LABEL) as VerificationStatus[]).map((k) => ({
                value: k,
                label: VERIFICATION_LABEL[k],
              })),
            ],
          },
          {
            key: 'status',
            label: 'Điều kiện xuất',
            options: [
              { value: 'all', label: 'Tất cả' },
              ...STATUS_KEYS.map((k) => ({ value: k, label: DATA_STATUS_LABEL[k] })),
            ],
          },
        ]
      : []),
  ];
  const shown: FilterValues = { ...f, wound: wf, visit: current?.visit.key ?? 'all' };
  const applyFilters = (next: FilterValues) => {
    const values = { ...f, ...next };
    setF(values);
    if (exact)
      router.setParams({
        vet: values.wound === 'all' ? undefined : values.wound,
        lan: values.wound === 'all' || values.visit === 'all' ? undefined : values.visit,
      });
  };
  const clearPatient = (keepCriteria: boolean) => {
    const values = keepCriteria
      ? { ...f, wound: 'all', visit: 'all' }
      : { ...filterDefaults(defs), verify: 'all', status: 'all' };
    onRetain(keepCriteria ? values : undefined);
    setF(values);
    router.setParams({ scanned: undefined, scanAt: undefined, vet: undefined, lan: undefined, trangThai: undefined });
  };
  const setStatus = (v: DataStatus | 'all') => {
    setIndividual(true);
    setF((x) => ({ ...x, status: v }));
  };
  // Một số liệu của Tổng quan dữ liệu; chạm để lọc album theo trạng thái tương ứng (chạm lại để bỏ lọc).
  const stat = (
    label: string,
    n: number,
    testID: string,
    st?: DataStatus,
    tone?: 'amber' | 'green',
    close?: () => void,
  ) => {
    const on = !!st && status === st;
    const color = tone === 'amber' && n > 0 ? C.amber : tone === 'green' && n > 0 ? C.green : C.text;
    return (
      <Pressable
        key={testID}
        testID={testID}
        disabled={!st}
        onPress={() => {
          if (!st) return;
          setStatus(on ? 'all' : st);
          close?.();
        }}
        accessibilityRole={st ? 'button' : undefined}
        accessibilityState={st ? { selected: on } : undefined}
        accessibilityLabel={`${label}: ${n}${st ? (on ? ', đang lọc, chạm để bỏ lọc' : ', chạm để lọc') : ''}`}
        style={({ pressed }) => ({
          flexGrow: 1,
          flexBasis: '30%',
          minWidth: 96,
          paddingVertical: space.s,
          paddingHorizontal: space.s,
          borderRadius: radius.m,
          gap: space.xxs,
          backgroundColor: on ? C.primarySoft : pressed ? C.bg : 'transparent',
          borderWidth: on ? 1.5 : 0,
          borderColor: C.primary,
        })}
      >
        <Text style={[{ color, fontSize: T.screenTitle, lineHeight: 28, fontWeight: '700' }, numeric]}>
          {String(n)}
        </Text>
        <Text style={{ color: C.textSoft, fontSize: T.small, lineHeight: 19 }}>{label}</Text>
      </Pressable>
    );
  };
  // Vị trí cuộn: màn album ở lại dưới màn Xem ảnh nên bệnh nhân và bộ lọc còn nguyên; trên web vùng cuộn bị ẩn có thể mất vị trí,
  // nên lưu vị trí khi cuộn và đặt lại khi màn được mở lại. Chạm hai lần liền vào một ô chỉ mở Xem ảnh một lần.
  const listRef = useRef<FlatList<AlbumRow>>(null);
  const offset = useRef(0);
  const saved = useRef(0);
  const navAt = useRef(false);
  const focused = useRef(true);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      const y = saved.current;
      saved.current = 0;
      if (y <= 0)
        return () => {
          focused.current = false;
        };
      // Đặt lại vài lần trong lúc màn hiện ra (trên web vùng cuộn chỉ nhận vị trí khi đã hiển thị).
      const go = () => listRef.current?.scrollToOffset({ offset: y, animated: false });
      const timers = [0, 120, 350].map((t) => setTimeout(go, t));
      return () => {
        focused.current = false;
        timers.forEach(clearTimeout);
      };
    }, []),
  );
  const open = (woundId: string, imageId: string) => {
    if (navAt.current) return;
    navAt.current = true;
    // Ghi vị trí ngay lúc mở ảnh; sự kiện cuộn phát sinh khi màn bị ẩn không ghi đè giá trị này.
    saved.current = offset.current;
    setTimeout(() => {
      navAt.current = false;
    }, 1000);
    router.push({ pathname: '/images/[id]', params: { id: imageId } });
  };

  const countActive = activeFilterCount(defs, shown);
  const close = () => setOverview(false);
  const filterLabel = countActive ? `Lọc ảnh, ${countActive} tiêu chí` : 'Lọc ảnh';
  const bar = useDoctorListFilters(null, filterLabel, !!exact || countActive > 0, () => setSheet(true));
  // Kiểm chứng, điều kiện xuất là tiêu chí của từng ảnh: về album theo bộ thì bỏ chọn.
  const showSets = () => {
    setIndividual(false);
    setF((x) => ({ ...x, verify: 'all', status: 'all' }));
  };
  // Khi số cột đổi, FlatList được tạo lại ở đầu trang mà có thể không phát onScroll.
  // Đồng bộ cả thanh lọc và vị trí lưu, kể cả khi đổi nhóm ảnh hay tiêu chí từ giữa danh sách.
  const resetBar = bar.reset;
  useLayoutEffect(() => {
    offset.current = 0;
    saved.current = 0;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    resetBar();
  }, [cols, individual, range, wf, current?.visit.key, cause, verify, status, resetBar]);
  const head = (
    <View style={{ gap: space.s, marginBottom: space.m }}>
      <PatientScanRow
        selected={exact ? patientTitle(single) : undefined}
        onClear={() => clearPatient(true)}
        scanLabel="Quét mã bệnh nhân để tìm ảnh"
        onScan={() => router.push({ pathname: '/patients/new', params: { from: 'album' } })}
        filterLabel={filterLabel}
        filtered={countActive > 0}
        onFilter={() => setSheet(true)}
      />
      {single && f.wound !== 'all' && wf === 'all' ? (
        <Muted>Vết thương đang lọc không còn trong hồ sơ. Đang hiện mọi vết của bệnh nhân này.</Muted>
      ) : single && f.visit !== 'all' && !current ? (
        <Muted>Lần khám đang lọc không còn. Đang hiện mọi lần khám của vết này.</Muted>
      ) : null}
      {individual && (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            columnGap: space.m,
          }}
        >
          <Text accessibilityRole="header" style={{ color: C.navy, fontWeight: '700', fontSize: T.titleM }}>
            Từng ảnh
          </Text>
          <TextLink label="Theo bộ ảnh" onPress={showSets} />
        </View>
      )}
      <ActiveFilters
        defs={defs}
        values={shown}
        onClear={(k) =>
          applyFilters({ ...shown, ...(k === 'wound' ? { visit: 'all' } : {}), [k]: filterDefaults(defs)[k] })
        }
      />
      <Sheet visible={overview} title="Tổng quan dữ liệu" onClose={close} testID="tong-quan-du-lieu-chi-tiet">
        <Muted>
          Số liệu bao gồm tất cả ảnh của các bệnh nhân do bác sĩ phụ trách, kể cả ảnh ngoài bộ lọc đang chọn.
        </Muted>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }} testID="so-lieu">
          {stat('Tổng số ảnh', counts.total, 'so-tong')}
          {stat('Có diện tích tham chiếu', counts.withReference, 'so-tham-chieu')}
          {stat('Có đánh giá lâm sàng', counts.withEvaluation, 'so-danh-gia')}
        </View>
        <Text style={{ color: C.textSoft, fontSize: T.caption, fontWeight: '600' }}>
          Điều kiện xuất ảnh. Chạm để lọc
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }} testID="so-trang-thai">
          {STATUS_KEYS.map((k) =>
            stat(
              DATA_STATUS_LABEL[k],
              byStatus[k],
              `so-${k}`,
              k,
              k === 'eligible' ? 'green' : k === 'excluded' ? undefined : 'amber',
              close,
            ),
          )}
        </View>
        <Muted>
          {features.consent
            ? 'Ảnh đủ điều kiện xuất khi đạt yêu cầu chất lượng, có nhãn đã xác nhận, được phép sử dụng và có sự đồng ý của bệnh nhân.'
            : 'Ảnh đủ điều kiện xuất khi đạt yêu cầu chất lượng, có nhãn đã xác nhận và được phép sử dụng.'}
        </Muted>
        <Muted>Nếu ảnh chưa đủ điều kiện, ứng dụng hiển thị lý do đầu tiên.</Muted>
        <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-start' }}>
          <Ionicons name="lock-closed-outline" size={16} color={C.textSoft} style={{ marginTop: space.xs }} />
          <Muted style={{ flex: 1 }}>
            {features.doctorExport
              ? 'Xuất dữ liệu ở mục Dữ liệu.'
              : 'Chỉ quản trị viên được cấp quyền mới có thể xuất dữ liệu.'}
          </Muted>
        </View>
      </Sheet>
      {tiles.length > 0 && (filtered || individual) && (
        <Text style={{ color: C.textSoft, fontWeight: '700', fontSize: T.small }} testID="dem-anh">
          {individual ? (filtered ? rows.length + ' ảnh phù hợp' : 'Tất cả ảnh') : tiles.length + ' kết quả'}
        </Text>
      )}
      <EvaluationLegend counts={todoCounts} />
      <FilterSheet visible={sheet} defs={defs} values={shown} onApply={applyFilters} onClose={() => setSheet(false)} />
    </View>
  );

  return (
    <Screen
      scrollTools={bar.tools}
      header={
        <Header
          title="Hình ảnh"
          back
          rightInline
          rightWidth={3 * navigation.touch}
          right={
            <TabActions
              filter={bar.compact}
              topic="album"
              testID="menu-album"
              label="Thao tác khác trong mục Hình ảnh"
              title="Hình ảnh"
              items={[
                {
                  label: individual ? 'Theo bộ ảnh' : 'Từng ảnh',
                  icon: individual ? 'layers-outline' : 'images-outline',
                  testID: 'che-do-album',
                  onPress: individual ? showSets : () => setIndividual(true),
                },
                {
                  label: 'Tổng quan dữ liệu',
                  icon: 'stats-chart-outline',
                  testID: 'tong-quan-du-lieu',
                  onPress: () => setOverview(true),
                },
              ]}
            />
          }
        />
      }
      renderList={(style) => (
        <FlatList<AlbumRow>
          testID="danh-sach-anh"
          ref={listRef}
          // Chỉ ghi vị trí khi màn đang hiện: lúc màn bị ẩn, trình duyệt có thể đưa vùng cuộn về 0.
          onScroll={(e) => {
            if (!focused.current) return;
            offset.current = Math.max(0, e.nativeEvent.contentOffset.y);
            bar.tools.onScroll(offset.current);
          }}
          scrollEventThrottle={32}
          data={album}
          key={cols}
          keyExtractor={(r) => r.key}
          contentContainerStyle={style}
          ListHeaderComponent={head}
          ListEmptyComponent={
            filtered ? (
              <NoFilterResults text="Không có ảnh phù hợp với bộ lọc." onClear={() => clearPatient(false)} />
            ) : (
              <Card flat>
                <Empty icon="images-outline" text="Chưa có ảnh nào." />
              </Card>
            )
          }
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          windowSize={7}
          renderItem={({ item, index }) => {
            const rowView = (
              <View style={{ flexDirection: 'row', gap }}>
                {item.cells.map(({ im, count }) => {
                  const record = recordTitles.get(im.patientId);
                  const compact = tileW < size.albumCaption * fontScale;
                  const name = woundNames.get(im.woundId) || 'Chưa rõ vị trí';
                  const at = tileTime(im, count);
                  const day = grouped && at && im.capture?.sourceDateKnown !== false ? localDay(at) : undefined;
                  const date = day ? (day === today ? '' : fmtDate(day).slice(0, 5)) : photoDay(im);
                  const caption = recordTime(tileAt(im, count));
                  // Bộ đủ 5 ảnh là mặc định, chỉ ghi số ảnh khi thiếu.
                  const sub = [date, caption, count > 0 && count < 5 ? `${count} ảnh` : '']
                    .filter(Boolean)
                    .join(compact || date.length > 5 ? '\n' : ' · ');
                  const status = todoOf(im, count);
                  const detail = [
                    record,
                    name,
                    day ? fmtDate(day) : photoDay(im),
                    caption,
                    count ? count + ' ảnh' : im.id,
                    status && EVALUATION_TODO[status].label,
                  ]
                    .filter(Boolean)
                    .join(', ');
                  return (
                    <HistoryPhotoTile
                      key={im.id}
                      testID={`anh-${im.id}`}
                      image={im}
                      width={tileW}
                      albumCount={count}
                      title={name}
                      sub={sub}
                      status={status}
                      label={detail}
                      onPress={() => open(im.woundId, im.id)}
                    />
                  );
                })}
              </View>
            );
            if (!grouped) return <View style={{ marginTop: index ? space.m : 0 }}>{rowView}</View>;
            return (
              <View>
                {item.label && <ActivityHeading label={item.label} first={index === 0} count={item.count} />}
                <AlbumBand>{rowView}</AlbumBand>
              </View>
            );
          }}
        />
      )}
    />
  );
}
