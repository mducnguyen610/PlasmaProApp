import { canScanPatient } from '@/lib/patient/barcodeVault';
import { ActivityCard, ActivityHeading, useActivityDay } from '@/components/base/ActivityHeading';
import { byPeriod, patientActivity, periods } from '@/lib/roles/activityGroups';
import { PatientScanRow } from '@/components/base/SearchRow';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, View, type ScrollViewInstance } from 'react-native';

import { DoctorPatientCard } from '@/components/base/items';
import { Text } from '@/components/base/Text';
import { useDoctorListFilters } from '@/components/roles/useDoctorListFilters';
import { DoctorQuickTabs } from '@/components/roles/DoctorQuickTabs';
import {
  ActiveFilters,
  activeFilterCount,
  FilterSheet,
  filterDefaults,
  NoFilterResults,
  type FilterDef,
  type FilterValues,
} from '@/components/base/Filters';
import { doctorInProgress } from '@/lib/roles/inProgress';
import { doctorTasks } from '@/lib/roles/doctorTasks';
import { Button, Empty, Header, Muted, Screen } from '@/components/base/ui';
import { useStore } from '@/lib/store';
import { paginate } from '@/lib/patient/patientIdentity';
import { features } from '@/lib/variant';
import { lastExams, woundCareStatus, CARE_STATUS, patientCareStatus, type CareStatus } from '@/lib/wound/woundStatus';
import { lastVisitDate, PATIENT_SORT_LABEL, sortPatients, type PatientSort } from '@/lib/wound/visits';
import { TabActions } from '@/components/base/TabActions';
import type { Patient } from '@/lib/types';
import { C, space, T } from '@/theme';

type PlanFilter = 'all' | 'has' | 'none';

const initialFilters: FilterValues = { care: 'all', plan: 'all', sort: 'default' };

export default function PatientList() {
  const { data, me, server, refreshServer } = useStore();
  useFocusEffect(
    useCallback(() => {
      void refreshServer();
    }, [refreshServer]),
  );
  const [f, setF] = useState<FilterValues>(initialFilters);
  const care = f.care as CareStatus | 'all';
  const planF = f.plan as PlanFilter;
  const [page, setPage] = useState(1);
  const scroll = useRef<ScrollViewInstance>(null);
  const changePage = (next: number) => {
    setPage(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const [showArchived, setShowArchived] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!showArchived) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        setShowArchived(false);
        return true;
      });
      return () => back.remove();
    }, [showArchived]),
  );
  const [sheet, setSheet] = useState(false);
  // Xếp toàn bộ kết quả trước khi chia trang để mỗi hồ sơ xuất hiện đúng một lần.
  const sort = f.sort as PatientSort;
  const all = data.patients.filter((p) => p.doctorId === me?.id);
  const mine = all.filter((p) => !p.archivedAt);
  const archivedList = all
    .filter((p) => !!p.archivedAt)
    .sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));
  const archivedReports = data.reports.filter(
    (r) => !r.handled && archivedList.some((p) => p.id === r.patientId),
  ).length;
  const woundsOf = (id: string) => data.wounds.filter((w) => w.patientId === id);
  const careOf = (id: string) => patientCareStatus(woundsOf(id), data.plans, lastExams(data));
  const hasActive = (id: string) =>
    data.plans.some((p) => p.patientId === id && (p.status === 'active' || p.status === 'paused'));
  const today = useActivityDay();
  const activity = useMemo(() => patientActivity(data, me?.id ?? ''), [data, me?.id]);
  const at = (p: { id: string }) => activity.get(p.id)?.time ?? 0;
  const { loc } = useLocalSearchParams<{ loc?: string }>();
  const [quick, setQuick] = useState('all');
  const [asked, setAsked] = useState<string>();
  if (loc !== asked) {
    setAsked(loc);
    if (loc === 'revisit') setQuick('revisit');
  }
  // Mở từ dòng "Vết thương cần tái khám" ở Hôm nay: chọn sẵn bộ lọc, rồi bỏ tham số để lần sau mở tab không lọc lại.
  useEffect(() => {
    if (loc) router.setParams({ loc: undefined });
  }, [loc]);
  const tasks = doctorTasks(data, me?.id);
  // Giữ từng lý do theo vết để thẻ không gán việc của vết khác cho ảnh chính.
  const pending = new Map<string, Map<string, Set<string>>>();
  const addReason = (id: string, woundId: string, reason: string) => {
    const byWound = pending.get(id) ?? new Map<string, Set<string>>();
    const reasons = byWound.get(woundId) ?? new Set<string>();
    reasons.add(reason);
    byWound.set(woundId, reasons);
    pending.set(id, byWound);
  };
  for (const im of tasks.retakes) addReason(im.patientId, im.woundId, 'Cần chụp lại');
  for (const im of tasks.unlabeled) addReason(im.patientId, im.woundId, 'Ảnh chưa đủ nhãn');
  for (const {
    title,
    href: { params },
  } of doctorInProgress(data, me?.id, today)) {
    const wid = params.woundId || params.vet;
    const id = wid ? data.wounds.find((w) => w.id === wid)?.patientId : params.bn;
    if (id) addReason(id, wid || '', title);
  }
  const filtered = mine
    .filter(
      (p) =>
        quick === 'all' ||
        (quick === 'report'
          ? tasks.reports.some((x) => x.patientId === p.id)
          : quick === 'unfinished'
            ? pending.has(p.id)
            : woundsOf(p.id).some((w) => woundCareStatus(w, data.plans, lastExams(data)) === 'revisit')),
    )
    .filter((p) => care === 'all' || careOf(p.id) === care)
    .filter((p) => planF === 'all' || (planF === 'has') === hasActive(p.id))
    // Hồ sơ mới cập nhật trước.
    .sort((a, b) => at(b) - at(a) || a.code.localeCompare(b.code));
  const lastOf = (p: { id: string }) =>
    lastVisitDate(
      woundsOf(p.id).map((w) => w.id),
      data.images,
      data.evaluations,
      data.visits ?? [],
    );
  const sorted = sortPatients(filtered, sort, lastOf);
  const paged = paginate(sorted, page);
  const list = paged.items;
  const grouped = sort === 'default';
  const groups = grouped ? byPeriod(list, at, today) : [];
  const totals =
    paged.pages > 1 && grouped ? new Map(byPeriod(sorted, at, today).map((g) => [g.label, g.items.length])) : null;
  const count = (f: (id: string) => boolean) => mine.filter((p) => f(p.id)).length;
  const defs: FilterDef[] = [
    {
      key: 'sort',
      label: 'Sắp xếp',
      defaultValue: 'default',
      options: (Object.keys(PATIENT_SORT_LABEL) as PatientSort[])
        .filter((value) => value !== 'code')
        .map((value) => ({ value, label: value === 'default' ? 'Cập nhật gần nhất' : PATIENT_SORT_LABEL[value] })),
    },
    ...(features.plan
      ? [
          {
            key: 'care',
            label: 'Trạng thái',
            options: [
              { value: 'all', label: 'Tất cả' },
              ...(['not_treated', 'treating', 'revisit', 'examined', 'ended'] as const).map((v) => ({
                value: v,
                label: `${CARE_STATUS[v].label} (${count((id) => careOf(id) === v)})`,
                short: CARE_STATUS[v].label,
              })),
            ],
          },
          {
            key: 'plan',
            label: 'Phác đồ',
            options: [
              { value: 'all', label: 'Tất cả' },
              { value: 'has', label: `Đang có phác đồ (${count(hasActive)})`, short: 'Đang có phác đồ' },
              {
                value: 'none',
                label: `Không có phác đồ (${count((id) => !hasActive(id))})`,
                short: 'Không có phác đồ',
              },
            ],
          },
        ]
      : []),
  ];

  const applyFilters = (values: FilterValues) => {
    if (!defs.some((d) => values[d.key] !== f[d.key])) return;
    setF(values);
    changePage(1);
  };
  const countActive = activeFilterCount(defs, f);
  const firstRecord = !server && features.doctorExport && all.length === 0;
  const emptyText = archivedList.length
    ? 'Tất cả hồ sơ đã được lưu trữ. Mở menu để xem hồ sơ đã lưu trữ.'
    : 'Chưa có hồ sơ bệnh nhân.';
  const patientCard = (p: Patient) => (
    <DoctorPatientCard
      key={p.id}
      patient={p}
      readOnly={p.doctorId !== me?.id}
      activity={activity.get(p.id)}
      pending={!showArchived && quick === 'unfinished' ? pending.get(p.id) : undefined}
      lastVisit={showArchived || !grouped ? lastOf(p) : undefined}
    />
  );
  const filterLabel = 'Lọc và sắp xếp';
  const bar = useDoctorListFilters(
    <DoctorQuickTabs
      value={quick}
      options={[
        { value: 'all', label: 'Tất cả' },
        ...(features.plan ? [{ value: 'revisit', label: 'Tái khám' }] : []),
        ...(!server ? [{ value: 'unfinished', label: 'Còn việc' }] : []),
        ...(features.roles ? [{ value: 'report', label: 'Có báo cáo' }] : []),
      ]}
      onChange={(v) => {
        if (v !== quick) {
          setQuick(v);
          changePage(1);
        }
      }}
    />,
    filterLabel,
    quick !== 'all' || countActive > 0,
    () => setSheet(true),
  );
  if (showArchived) {
    return (
      <Screen
        rememberScroll="archive"
        header={
          <Header
            help="archive"
            back
            onBack={() => setShowArchived(false)}
            title="Hồ sơ đã lưu trữ"
            subtitle={archivedList.length + ' hồ sơ'}
          />
        }
      >
        {canScanPatient && !server && (
          <Button
            label="Quét mã bệnh nhân"
            icon="barcode-outline"
            onPress={() => router.push({ pathname: '/patients/new', params: { from: 'archive' } })}
          />
        )}
        <Muted>Hồ sơ lưu trữ chỉ xem được. Mở hồ sơ để khôi phục.</Muted>
        {archivedList.length === 0 && <Empty icon="archive-outline" text={'Chưa có hồ sơ nào được lưu trữ.'} />}
        <View>{archivedList.map(patientCard)}</View>
      </Screen>
    );
  }

  return (
    <Screen
      scrollTools={firstRecord ? undefined : bar.tools}
      rememberScroll="active"
      scrollRef={scroll}
      header={
        <Header
          title="Bệnh nhân"
          rightInline
          right={
            <TabActions
              filter={firstRecord ? undefined : bar.compact}
              topic="records"
              testID="menu-ho-so-bn"
              label="Thao tác khác trong danh sách bệnh nhân"
              title="Bệnh nhân"
              items={[
                {
                  label: 'Hình ảnh',
                  icon: 'images-outline',
                  testID: 'loi-vao-hinh-anh',
                  onPress: () => router.navigate('/doctor/images'),
                },
                {
                  label: 'Đánh giá',
                  icon: 'assessment-list',
                  testID: 'loi-vao-danh-gia',
                  onPress: () => router.navigate('/doctor/evaluations'),
                },
                {
                  label:
                    'Hồ sơ đã lưu trữ (' +
                    archivedList.length +
                    ')' +
                    (archivedReports ? ' · ' + archivedReports + ' báo cáo chưa xử lý' : ''),
                  icon: 'archive-outline',
                  testID: 'loi-vao-luu-tru',
                  onPress: () => setShowArchived(true),
                },
              ]}
            />
          }
        />
      }
    >
      <View style={{ gap: space.s }}>
        {firstRecord && (
          <Empty
            icon="barcode-outline"
            text={
              canScanPatient
                ? 'Chưa có hồ sơ bệnh nhân. Chọn “Quét mã bệnh nhân” để quét mã vạch bệnh viện và tạo hồ sơ đầu tiên.'
                : 'Chưa có hồ sơ bệnh nhân. Để tạo hồ sơ đầu tiên, hãy mở ứng dụng trên điện thoại và quét mã vạch bệnh viện.'
            }
          />
        )}
        {firstRecord ? (
          canScanPatient && (
            <Button label="Quét mã bệnh nhân" icon="barcode-outline" onPress={() => router.push('/patients/new')} />
          )
        ) : (
          <PatientScanRow
            onAdd={server ? () => router.push('/patient-info') : undefined}
            scanLabel="Quét mã bệnh nhân"
            onScan={() => router.push('/patients/new')}
            filterLabel={filterLabel}
            filtered={countActive > 0}
            onFilter={() => setSheet(true)}
          />
        )}
        {archivedReports > 0 && (
          <Button
            label={archivedReports + ' báo cáo chưa xử lý trong hồ sơ lưu trữ'}
            icon="warning-outline"
            variant="secondary"
            onPress={() => setShowArchived(true)}
          />
        )}
        {!firstRecord && (
          <>
            {bar.quick}
            <ActiveFilters
              defs={defs}
              values={f}
              onClear={(k) => applyFilters({ ...f, [k]: filterDefaults(defs)[k] })}
            />
          </>
        )}
      </View>
      {!firstRecord && (
        <>
          <FilterSheet visible={sheet} defs={defs} values={f} onApply={applyFilters} onClose={() => setSheet(false)} />
          {list.length === 0 &&
            (quick !== 'all' || care !== 'all' || planF !== 'all' ? (
              <NoFilterResults
                text="Không có hồ sơ phù hợp với bộ lọc."
                onClear={() => {
                  setQuick('all');
                  setF(initialFilters);
                  changePage(1);
                }}
              />
            ) : (
              <Empty icon="people-outline" text={emptyText} />
            ))}
        </>
      )}
      {list.length > 0 && (care !== 'all' || planF !== 'all') && (
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{paged.total} kết quả</Text>
      )}
      <View testID="ds-the-bn">
        {grouped
          ? groups.map(({ label, items }, i) => (
              <View key={label}>
                <ActivityHeading
                  label={label === periods[0] ? 'Hôm nay' : label}
                  first={i === 0}
                  count={totals?.get(label) ?? items.length}
                />
                <ActivityCard>{items.map(patientCard)}</ActivityCard>
              </View>
            ))
          : list.map(patientCard)}
      </View>
      {paged.pages > 1 && (
        <View testID="phan-trang" style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <View style={{ flex: 1 }}>
            <Button
              label="Trang trước"
              variant="secondary"
              icon="chevron-back"
              disabled={paged.page <= 1}
              onPress={() => changePage(paged.page - 1)}
            />
          </View>
          <Text style={{ color: C.textSoft }}>{`Trang ${paged.page}/${paged.pages}`}</Text>
          <View style={{ flex: 1 }}>
            <Button
              label="Trang sau"
              variant="secondary"
              icon="chevron-forward"
              disabled={paged.page >= paged.pages}
              onPress={() => changePage(paged.page + 1)}
            />
          </View>
        </View>
      )}
    </Screen>
  );
}
