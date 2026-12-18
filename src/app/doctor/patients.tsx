import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, Pressable, useWindowDimensions, View } from 'react-native';

import { DoctorPatientCard } from '@/components/items';
import { Text } from '@/components/Text';
import { ActiveFilters, activeFilterCount, FilterSheet, filterDefaults, type FilterDef, type FilterValues } from '@/components/Filters';
import { Button, Empty, Header, Muted, Screen, SearchField } from '@/components/ui';
import { useStore } from '@/lib/store';
import { matchesCode, paginate } from '@/lib/patientIdentity';
import { CARE_STATUS, patientCareStatus, woundUpdatedAt, type CareStatus } from '@/lib/woundStatus';
import { lastVisitDate, PATIENT_SORT_LABEL, sortPatients, type PatientSort } from '@/lib/visits';
import { MoreMenu } from '@/components/MoreMenu';
import { C, T, radius, space } from '@/theme';

type PlanFilter = 'all' | 'has' | 'none';

/**
 * BS02 Danh sách bệnh nhân theo logic chốt 25/11/2026 (TONG-HOP-LOGIC-BAC-SI.md mục 3.1; M1, M2, M6, M7, M8, H5, H9):
 * tìm theo một phần mã, 20 hồ sơ mỗi trang; bộ lọc thu gọn gồm 4 trạng thái H7
 * và Có hoặc Chưa có phác đồ hoạt động. Khi tìm theo mã BN, hồ sơ của bác sĩ khác chỉ được xem.
 */
export default function PatientList() {
  const { width, fontScale } = useWindowDimensions();
  const { data, me } = useStore();
  const [f, setF] = useState<FilterValues>({ care: 'all', plan: 'all', sort: 'recent' });
  const care = f.care as CareStatus | 'all';
  const planF = f.plan as PlanFilter;
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [archiveQuery, setArchiveQuery] = useState('');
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
  // 08/12/2026: sắp xếp theo ngày khám gần nhất hoặc mã hồ sơ; mặc định ưu tiên lần khám gần nhất. Áp dụng trên toàn bộ kết quả sau tìm và lọc, trước phân trang.
  const sort = f.sort as PatientSort;
  const all = data.patients.filter((p) => p.doctorId === me?.id);
  const mine = all.filter((p) => !p.archivedAt);
  const archivedList = all.filter((p) => !!p.archivedAt).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));
  const archivedReports = data.reports.filter((r) => !r.handled && archivedList.some((p) => p.id === r.patientId)).length;
  const woundsOf = (id: string) => data.wounds.filter((w) => w.patientId === id);
  const careOf = (id: string) => patientCareStatus(woundsOf(id), data.plans);
  const hasActive = (id: string) => data.plans.some((p) => p.patientId === id && (p.status === 'active' || p.status === 'paused'));
  const updatedOf = (id: string) => woundsOf(id).map((w) => woundUpdatedAt(w, data.images, data.plans, data.sessions)).sort().pop() ?? '';
  const searching = q.trim() !== '';
  const pool = searching ? data.patients.filter((p) => !p.archivedAt && !!p.doctorId) : mine;
  const filtered = pool
    .filter((p) => care === 'all' || careOf(p.id) === care)
    .filter((p) => planF === 'all' || (planF === 'has') === hasActive(p.id))
    .filter((p) => matchesCode(p, q))
    // Hồ sơ mới cập nhật trước.
    .sort((a, b) => updatedOf(b.id).localeCompare(updatedOf(a.id)) || a.code.localeCompare(b.code));
  const lastOf = (p: { id: string }) => lastVisitDate(woundsOf(p.id).map((w) => w.id), data.images, data.evaluations, data.visits ?? []);
  const sorted = sortPatients(filtered, sort, lastOf);
  if (searching) sorted.sort((a, b) => Number(b.doctorId === me?.id) - Number(a.doctorId === me?.id));
  const paged = paginate(sorted, page);
  const list = paged.items;
  const count = (f: (id: string) => boolean) => pool.filter((p) => matchesCode(p, q) && f(p.id)).length;
  // Giá trị lấy từ CARE_STATUS (4 trạng thái H7); số trong ngoặc tính trên kết quả tìm mã trước khi lọc.
  const defs: FilterDef[] = [
    { key: 'sort', label: 'Sắp xếp', defaultValue: 'recent', options: (Object.keys(PATIENT_SORT_LABEL) as PatientSort[]).map(value =>
      ({ value, label: value === 'default' ? 'Mới cập nhật' : PATIENT_SORT_LABEL[value] })) },
    { key: 'care', label: 'Trạng thái', options: [{ value: 'all', label: 'Tất cả' },
      ...(['not_treated', 'treating', 'revisit', 'ended'] as const).map((v) => ({ value: v, label: `${CARE_STATUS[v].label} (${count((id) => careOf(id) === v)})`, short: CARE_STATUS[v].label }))] },
    { key: 'plan', label: 'Phác đồ', options: [{ value: 'all', label: 'Tất cả' },
      { value: 'has', label: `Có phác đồ hoạt động (${count(hasActive)})`, short: 'Có phác đồ hoạt động' }, { value: 'none', label: `Chưa có phác đồ hoạt động (${count((id) => !hasActive(id))})`, short: 'Chưa có phác đồ hoạt động' }] },
  ];

  const countActive = activeFilterCount(defs, f);
  const iconButton = { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.m, borderWidth: 1, borderColor: C.border } as const;
  const heading = <Text style={{ textAlign: 'right', paddingRight: space.xl, fontSize: T.small, color: C.textSoft, fontWeight: '600' }}>Khám gần nhất</Text>;
  if (showArchived) {
    const found = archivedList.filter(p => matchesCode(p, archiveQuery));
    return (
      <Screen rememberScroll="archive" header={<Header help="archive" back onBack={() => setShowArchived(false)} title="Hồ sơ đã lưu trữ" subtitle={archivedList.length + ' hồ sơ'} />}>
        <SearchField label="Tìm hồ sơ đã lưu trữ theo mã" value={archiveQuery} onChangeText={setArchiveQuery} placeholder="Tìm mã BN" />
        <Muted>Chỉ xem. Mở hồ sơ để khôi phục.</Muted>
        {found.length ? heading : <Empty icon="archive-outline" text={archivedList.length ? 'Không tìm thấy hồ sơ phù hợp.' : 'Chưa có hồ sơ nào được lưu trữ.'} />}
        <View style={{ gap: space.m }}>
          {found.map(p => <DoctorPatientCard key={p.id} patient={p} />)}
        </View>
      </Screen>
    );
  }

  return (
    <Screen rememberScroll="active" header={<Header help="records" compactHub home="/doctor" title={width / fontScale < 360 ? 'Hồ sơ' : 'Hồ sơ bệnh nhân'} rightInline right={
      <MoreMenu title="Hồ sơ bệnh nhân" items={[{
        label: 'Hồ sơ đã lưu trữ (' + archivedList.length + ')' + (archivedReports ? ' · ' + archivedReports + ' báo cáo chưa xử lý' : ''),
        icon: 'archive-outline', testID: 'loi-vao-luu-tru', onPress: () => setShowArchived(true),
      }]} renderTrigger={open => (
        <Pressable testID="menu-ho-so-bn" accessibilityRole="button" accessibilityLabel="Menu hồ sơ bệnh nhân" onPress={open}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="ellipsis-vertical" size={24} color={C.onPrimary} />
        </Pressable>
      )} />
    } />}>
      <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <SearchField label="Tìm bệnh nhân theo mã" value={q} onChangeText={v => { setQ(v); setPage(1); }} placeholder="Tìm mã BN" />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Quét mã bệnh nhân" style={iconButton} onPress={() => router.push('/patients/new')}>
          <Ionicons name="barcode-outline" size={26} color={C.primary} />
        </Pressable>
        <Pressable testID="nut-loc" accessibilityRole="button" accessibilityLabel="Lọc và sắp xếp" style={[iconButton, countActive > 0 && { backgroundColor: C.primarySoft }]} onPress={() => setSheet(true)}>
          <Ionicons name="options-outline" size={24} color={C.primary} />
        </Pressable>
      </View>
      {archivedReports > 0 && <Button label={archivedReports + ' báo cáo chưa xử lý trong hồ sơ lưu trữ'} icon="warning-outline" variant="secondary" onPress={() => setShowArchived(true)} />}
      <ActiveFilters defs={defs} values={f} onClear={k => { setF(x => ({ ...x, [k]: filterDefaults(defs)[k] })); setPage(1); }} />
      <FilterSheet visible={sheet} defs={defs} values={f} onApply={v => { setF(v); setPage(1); }} onClose={() => setSheet(false)} />
      {list.length === 0 && <Empty icon="search" text={searching ? 'Không tìm thấy bệnh nhân phù hợp.' : countActive ? 'Không có hồ sơ phù hợp với bộ lọc.' : 'Chưa có hồ sơ bệnh nhân.'} />}
      {list.length > 0 && <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.s }}>
        <View style={{ flexGrow: 1 }}>
          {(searching || care !== 'all' || planF !== 'all') && <Text style={{ color: C.textSoft, fontSize: T.small }}>{paged.total} kết quả</Text>}
        </View>
        {heading}
      </View>}
      <View testID="ds-the-bn" style={{ gap: 12 }}>
        {list.map((p) => <DoctorPatientCard key={p.id} patient={p} readOnly={p.doctorId !== me?.id} />)}
      </View>
      {paged.pages > 1 && (
        <View testID="phan-trang" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}><Button label="Trang trước" variant="secondary" icon="chevron-back" disabled={paged.page <= 1} onPress={() => setPage(paged.page - 1)} /></View>
          <Text style={{ color: C.textSoft }}>{`Trang ${paged.page}/${paged.pages}`}</Text>
          <View style={{ flex: 1 }}><Button label="Trang sau" variant="secondary" icon="chevron-forward" disabled={paged.page >= paged.pages} onPress={() => setPage(paged.page + 1)} /></View>
        </View>
      )}
    </Screen>
  );
}
