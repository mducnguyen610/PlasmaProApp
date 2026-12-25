import { canScanPatient } from '@/lib/barcodeVault';
import { ActivityCard, ActivityHeading, useActivityDay } from '@/components/ActivityHeading';
import { activityLabel, byPeriod, patientActivity } from '@/lib/activityGroups';
import { PatientScanRow } from '@/components/SearchRow';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { BackHandler, View, type ScrollViewInstance } from 'react-native';

import { DoctorPatientCard } from '@/components/items';
import { Text } from '@/components/Text';
import { DoctorQuickTabs } from '@/components/DoctorQuickTabs';
import { ActiveFilters, activeFilterCount, FilterSheet, filterDefaults, NoFilterResults, type FilterDef, type FilterValues } from '@/components/Filters';
import { doctorInProgress } from '@/lib/inProgress';
import { doctorTasks } from '@/lib/doctorTasks';
import { localDay } from '@/lib/course';
import { Button, Empty, Header, Muted, Screen } from '@/components/ui';
import { useStore } from '@/lib/store';
import { paginate } from '@/lib/patientIdentity';
import { features } from '@/lib/variant';
import { woundCareStatus, CARE_STATUS, patientCareStatus, type CareStatus } from '@/lib/woundStatus';
import { lastVisitDate, PATIENT_SORT_LABEL, sortPatients, type PatientSort } from '@/lib/visits';
import { TabActions } from '@/components/TabActions';
import { C, T } from '@/theme';

type PlanFilter = 'all' | 'has' | 'none';

const initialFilters: FilterValues = { care: 'all', plan: 'all', sort: 'default' };

export default function PatientList() {
  const { data, me, server, refreshServer } = useStore();
  useFocusEffect(useCallback(() => { void refreshServer(); }, [refreshServer]));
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
  useFocusEffect(useCallback(() => {
    if (!showArchived) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setShowArchived(false);
      return true;
    });
    return () => back.remove();
  }, [showArchived]));
  const [sheet, setSheet] = useState(false);
  // Xếp toàn bộ kết quả trước khi chia trang để mỗi hồ sơ xuất hiện đúng một lần.
  const sort = f.sort as PatientSort;
  const all = data.patients.filter((p) => p.doctorId === me?.id);
  const mine = all.filter((p) => !p.archivedAt);
  const archivedList = all.filter((p) => !!p.archivedAt).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));
  const archivedReports = data.reports.filter((r) => !r.handled && archivedList.some((p) => p.id === r.patientId)).length;
  const woundsOf = (id: string) => data.wounds.filter((w) => w.patientId === id);
  const careOf = (id: string) => patientCareStatus(woundsOf(id), data.plans);
  const hasActive = (id: string) => data.plans.some((p) => p.patientId === id && (p.status === 'active' || p.status === 'paused'));
  const today = useActivityDay();
  const activity = useMemo(() => patientActivity(data, me?.id ?? ''), [data, me?.id]);
  const at = (p: { id: string }) => activity.get(p.id)?.time ?? 0;
  const [quick, setQuick] = useState('all');
  const tasks = doctorTasks(data, me?.id);
  const pending = new Set([...tasks.retakes, ...tasks.unlabeled].map(i => i.patientId));
  for (const { href: {params} } of doctorInProgress(data, me?.id, localDay())) {
    const wid = params.woundId || params.vet;
    const id = wid ? data.wounds.find(w => w.id === wid)?.patientId : params.bn;
    if (id) pending.add(id);
  }
  const filtered = mine
    .filter(p => quick === 'all' || (quick === 'report' ? tasks.reports.some(x => x.patientId === p.id)
      : quick === 'unfinished' ? pending.has(p.id) : woundsOf(p.id).some(w => woundCareStatus(w,data.plans) === 'revisit')))
    .filter((p) => care === 'all' || careOf(p.id) === care)
    .filter((p) => planF === 'all' || (planF === 'has') === hasActive(p.id))
    // Hồ sơ mới cập nhật trước.
    .sort((a, b) => at(b) - at(a) || a.code.localeCompare(b.code));
  const lastOf = (p: { id: string }) => lastVisitDate(woundsOf(p.id).map((w) => w.id), data.images, data.evaluations, data.visits ?? []);
  const sorted = sortPatients(filtered, sort, lastOf);
  const paged = paginate(sorted, page);
  const list = paged.items;
  const grouped = sort === 'default';
  const groups = grouped ? byPeriod(list, at, today) : [];
  const totals = paged.pages > 1 && grouped ? new Map(byPeriod(sorted, at, today).map(g => [g.label, g.items.length])) : null;
  const count = (f: (id: string) => boolean) => mine.filter(p => f(p.id)).length;
  const defs: FilterDef[] = [
    { key: 'sort', label: 'Sắp xếp', defaultValue: 'default', options: (Object.keys(PATIENT_SORT_LABEL) as PatientSort[]).filter(value => value !== 'code').map(value =>
      ({ value, label: value === 'default' ? 'Cập nhật gần nhất' : PATIENT_SORT_LABEL[value] })) },
    ...(features.plan && !server ? [{ key: 'care', label: 'Trạng thái', options: [{ value: 'all', label: 'Tất cả' },
      ...(['not_treated', 'treating', 'revisit', 'ended'] as const).map((v) => ({ value: v, label: `${CARE_STATUS[v].label} (${count((id) => careOf(id) === v)})`, short: CARE_STATUS[v].label }))] },
    { key: 'plan', label: 'Phác đồ', options: [{ value: 'all', label: 'Tất cả' },
      { value: 'has', label: `Có phác đồ hoạt động (${count(hasActive)})`, short: 'Có phác đồ hoạt động' }, { value: 'none', label: `Chưa có phác đồ hoạt động (${count((id) => !hasActive(id))})`, short: 'Chưa có phác đồ hoạt động' }] }] : []),
  ];

  const countActive = activeFilterCount(defs, f);
  const heading = <Text style={{ textAlign: 'right', fontSize: T.small, color: C.textSoft, fontWeight: '600' }}>Gần nhất</Text>;
  if (showArchived) {
    return (
      <Screen rememberScroll="archive" header={<Header help="archive" back onBack={() => setShowArchived(false)} title="Hồ sơ đã lưu trữ" subtitle={archivedList.length + ' hồ sơ'} />}>
        {canScanPatient && !server && <Button label="Quét mã bệnh nhân" icon="barcode-outline" onPress={() => router.push({ pathname: '/patients/new', params: { from: 'archive' } })} />}
        <Muted>Hồ sơ chỉ cho phép xem. Mở hồ sơ để khôi phục.</Muted>
        {archivedList.length ? heading : <Empty icon="archive-outline" text={'Chưa có hồ sơ nào được lưu trữ.'} />}
        <View>
          {archivedList.map(p => <DoctorPatientCard key={p.id} patient={p} />)}
        </View>
      </Screen>
    );
  }

  return (
    <Screen rememberScroll="active" scrollRef={scroll} header={<Header title="Bệnh nhân" rightInline right={
      <TabActions topic="records" testID="menu-ho-so-bn" label="Thao tác khác trong danh sách bệnh nhân" title="Bệnh nhân" items={[{
        label: 'Hồ sơ đã lưu trữ (' + archivedList.length + ')' + (archivedReports ? ' · ' + archivedReports + ' báo cáo chưa xử lý' : ''),
        icon: 'archive-outline', testID: 'loi-vao-luu-tru', onPress: () => setShowArchived(true),
      }]} />
    } />}>
      {server ? <Button label="Thêm hồ sơ" icon="add" onPress={() => router.push('/patient-info')} /> : <PatientScanRow
        scanLabel="Quét mã bệnh nhân" onScan={() => router.push('/patients/new')}
        filterLabel="Lọc và sắp xếp" filtered={countActive > 0} onFilter={() => setSheet(true)} />}
      {archivedReports > 0 && <Button label={archivedReports + ' báo cáo chưa xử lý trong hồ sơ lưu trữ'} icon="warning-outline" variant="secondary" onPress={() => setShowArchived(true)} />}
      <DoctorQuickTabs value={quick} options={[{value:'all',label:'Tất cả'},
        ...(features.plan ? [{value:'revisit',label:'Tái khám'}] : []), ...(server ? [] : [{value:'unfinished',label:'Chưa xong'}]),
        ...(features.roles && !server ? [{value:'report',label:'Có báo cáo'}] : [])]}
        onChange={v => {setQuick(v);setPage(1);}} />
      <ActiveFilters defs={defs} values={f} onClear={k => { setF(x => ({ ...x, [k]: filterDefaults(defs)[k] })); setPage(1); }} />
      <FilterSheet visible={sheet} defs={defs} values={f} onApply={v => { setF(v); setPage(1); }} onClose={() => setSheet(false)} />
      {list.length === 0 && (quick !== 'all' || care !== 'all' || planF !== 'all'
        ? <NoFilterResults text="Không có hồ sơ phù hợp với bộ lọc." onClear={() => {
            setQuick('all');
            setF(initialFilters);
            changePage(1);
          }} />
        : <Empty icon="people-outline" text="Chưa có hồ sơ bệnh nhân." />)}
      {list.length > 0 && (care !== 'all' || planF !== 'all') &&
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{paged.total} kết quả</Text>}
      <View testID="ds-the-bn">
        {grouped ? groups.map(({ label, items }, i) => <View key={label}>
          <ActivityHeading label={label} first={i === 0} count={totals?.get(label) ?? items.length} />
          <ActivityCard>
            {items.map(p => <DoctorPatientCard key={p.id} patient={p} activity={activityLabel(activity.get(p.id) ?? { time: 0, hasTime: false }, today)} />)}
          </ActivityCard>
        </View>) : list.map((p) => <DoctorPatientCard key={p.id} patient={p} readOnly={p.doctorId !== me?.id} />)}
      </View>
      {paged.pages > 1 && (
        <View testID="phan-trang" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}><Button label="Trang trước" variant="secondary" icon="chevron-back" disabled={paged.page <= 1} onPress={() => changePage(paged.page - 1)} /></View>
          <Text style={{ color: C.textSoft }}>{`Trang ${paged.page}/${paged.pages}`}</Text>
          <View style={{ flex: 1 }}><Button label="Trang sau" variant="secondary" icon="chevron-forward" disabled={paged.page >= paged.pages} onPress={() => changePage(paged.page + 1)} /></View>
        </View>
      )}
    </Screen>
  );
}
