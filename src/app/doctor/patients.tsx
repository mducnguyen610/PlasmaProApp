import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { DoctorPatientCard } from '@/components/items';
import { Text } from '@/components/Text';
import { FilterBar, FilterSheet, filterDefaults, SortButton, type FilterDef, type FilterValues } from '@/components/Filters';
import { Button, Choices, Empty, Header, LinkRow, ListCard, Muted, Screen, SearchField } from '@/components/ui';
import { useStore } from '@/lib/store';
import { matchesCode, paginate } from '@/lib/patientIdentity';
import { CARE_STATUS, patientCareStatus, woundUpdatedAt, type CareStatus } from '@/lib/woundStatus';
import { lastVisitDate, PATIENT_SORT_LABEL, sortPatients, type PatientSort } from '@/lib/visits';
import { Sheet } from '@/components/Sheet';
import { C, T } from '@/theme';

type PlanFilter = 'all' | 'has' | 'none';

/**
 * BS02 Danh sách bệnh nhân theo logic chốt 25/11/2026 (TONG-HOP-LOGIC-BAC-SI.md mục 3.1; M1, M2, M6, M7, M8, H5, H9):
 * tìm theo một phần mã, 20 hồ sơ mỗi trang; bộ lọc thu gọn gồm 4 trạng thái H7
 * và Có hoặc Chưa có phác đồ hoạt động. Khi tìm theo mã BN, hồ sơ của bác sĩ khác chỉ được xem.
 * 02/12/2026 (tối ưu bộ lọc): ô tìm và nút "Lọc (n)" một hàng; hai tiêu chí Trạng thái, Phác đồ mở trong bảng bộ lọc dùng chung
 * (components/Filters), lựa chọn mở riêng, có số hồ sơ trong từng lựa chọn; chip tiêu chí đang áp dụng, chạm × để bỏ.
 */
export default function PatientList() {
  const { data, me } = useStore();
  const [f, setF] = useState<FilterValues>({ care: 'all', plan: 'all' });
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
  const [sort, setSort] = useState<PatientSort>('recent');
  const [sortOpen, setSortOpen] = useState(false);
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
    { key: 'care', label: 'Trạng thái', options: [{ value: 'all', label: 'Tất cả' },
      ...(['not_treated', 'treating', 'revisit', 'ended'] as const).map((v) => ({ value: v, label: `${CARE_STATUS[v].label} (${count((id) => careOf(id) === v)})`, short: CARE_STATUS[v].label }))] },
    { key: 'plan', label: 'Phác đồ', options: [{ value: 'all', label: 'Tất cả' },
      { value: 'has', label: `Có phác đồ hoạt động (${count(hasActive)})`, short: 'Có phác đồ hoạt động' }, { value: 'none', label: `Chưa có phác đồ hoạt động (${count((id) => !hasActive(id))})`, short: 'Chưa có phác đồ hoạt động' }] },
  ];

  if (showArchived) {
    const found = archivedList.filter((p) => matchesCode(p, archiveQuery));
    return (
      <Screen rememberScroll="archive" header={<Header back onBack={() => setShowArchived(false)} title="Hồ sơ đã lưu trữ" subtitle={`${archivedList.length} hồ sơ`} />}>
        <SearchField label="Tìm hồ sơ đã lưu trữ theo mã" value={archiveQuery} onChangeText={setArchiveQuery} placeholder="Tìm mã BN" />
        <Muted>Chỉ xem. Mở hồ sơ để khôi phục.</Muted>
        {found.length === 0 && <Empty icon="archive-outline" text={archivedList.length ? 'Không tìm thấy hồ sơ phù hợp.' : 'Chưa có hồ sơ nào được lưu trữ.'} />}
        <View style={{ gap: 12 }}>
          {found.map((p) => <DoctorPatientCard key={p.id} patient={p} />)}
        </View>
      </Screen>
    );
  }

  return (
    <Screen rememberScroll="active" header={<Header home="/doctor" title="Hồ sơ bệnh nhân" subtitle={`${mine.length} hồ sơ đang phụ trách`} />}>
      <Button icon="barcode-outline" label="Quét mã bệnh nhân" onPress={() => router.push('/patients/new')} />
      {/* 15/12/2026: tìm, lọc và sắp xếp chung một khu vực (bỏ thẻ "Sắp xếp" riêng); sắp xếp khác mặc định hiện thành chip như bộ lọc. */}
      <FilterBar defs={defs} values={f} onOpen={() => setSheet(true)} onClear={(k) => { setF((x) => ({ ...x, [k]: filterDefaults(defs)[k] })); setPage(1); }}
        search={<SearchField label="Tìm bệnh nhân theo mã" value={q} onChangeText={(v) => { setQ(v); setPage(1); }} placeholder="Tìm mã BN" />}
        extra={<SortButton active={sort !== 'recent'} onPress={() => setSortOpen(true)} />}
        chips={sort !== 'recent' ? [{ key: 'sort', label: PATIENT_SORT_LABEL[sort], a11y: `Bỏ sắp xếp ${PATIENT_SORT_LABEL[sort]}`, onClear: () => { setSort('recent'); setPage(1); } }] : []} />
      <FilterSheet visible={sheet} defs={defs} values={f} onApply={(v) => { setF(v); setPage(1); }} onClose={() => setSheet(false)} />
      <Sheet visible={sortOpen} title="Sắp xếp danh sách" onClose={() => setSortOpen(false)} testID="bang-sap-xep">
        <Choices value={sort} onChange={(v) => { setSort(v); setPage(1); setSortOpen(false); }}
          options={(Object.keys(PATIENT_SORT_LABEL) as PatientSort[]).map((k) => ({ value: k, label: PATIENT_SORT_LABEL[k] }))} />
        <Muted>Ngày khám: ngày chụp ảnh hoặc hoàn tất phiếu. Hồ sơ chưa khám xếp cuối.</Muted>
      </Sheet>
      {list.length === 0 && <Empty icon="search" text={searching ? 'Không tìm thấy bệnh nhân phù hợp.' : 'Chưa có bệnh nhân nào phù hợp bộ lọc.'} />}
      {/* 02/12/2026 (tối ưu 22 màn, màn 02): số kết quả chỉ hiện khi đang tìm hoặc lọc; mặc định tiêu đề đã ghi số hồ sơ. */}
      {list.length > 0 && (searching || care !== 'all' || planF !== 'all') && <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>{`${paged.total} kết quả`}</Text>}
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
      {/* Lối vào hồ sơ đã lưu trữ: chỉ hiện khi có, để màn mặc định không đổi với bác sĩ chưa lưu trữ hồ sơ nào. */}
      {archivedList.length > 0 && (
        <ListCard>
          <LinkRow icon="archive-outline" tone="gray" title={`Hồ sơ đã lưu trữ (${archivedList.length})`}
            // Bệnh nhân của hồ sơ đã lưu trữ vẫn gửi được báo cáo từ ứng dụng; nêu số báo cáo chưa xử lý để không bị bỏ sót.
            sub={archivedReports ? `Chỉ xem · ${archivedReports} báo cáo chưa xử lý` : 'Chỉ xem'}
            testID="loi-vao-luu-tru" onPress={() => { setShowArchived(true); }} />
        </ListCard>
      )}
    </Screen>
  );
}
