import { patientTitle } from '@/lib/patientIdentity';
import { ActivityCard, ActivityHeading, useActivityDay } from '@/components/ActivityHeading';
import { activityTime, byPeriod, recordMoment } from '@/lib/activityGroups';
import { PatientScanRow } from '@/components/SearchRow';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { useDoctorListFilters } from '@/components/useDoctorListFilters';
import { DoctorQuickTabs } from '@/components/DoctorQuickTabs';
import { ActiveFilters, activeFilterCount, FilterSheet, filterDefaults, NoFilterResults, type FilterDef, type FilterValues } from '@/components/Filters';
import { TabActions } from '@/components/TabActions';
import { Text } from '@/components/Text';
import { LookupRow, Empty, Header, Screen } from '@/components/ui';
import { doctorSurveyState, SURVEY_STATUS_LABEL, surveyReminder } from '@/lib/criteriaSurvey';
import { evaluationList, type EvaluationRow } from '@/lib/evaluationList';
import { localDay } from '@/lib/course';
import { inRange, type RangeKey } from '@/lib/imageRows';
import { useStore } from '@/lib/store';
import { doctorWoundName } from '@/lib/woundIdentity';
import { C, numeric, space, T } from '@/theme';

const tabs = [{ value: 'pending', label: 'Cần đánh giá' }, { value: 'done', label: 'Đã đánh giá' }];
const states = { none: 'Chưa đánh giá', draft: 'Bản nháp', reconfirm: 'Cần xác nhận lại' };

function openRow({ action, wound }: EvaluationRow) {
  if (action.kind === 'read') return router.push({ pathname: '/evaluations/[id]', params: { id: action.id } });
  if (action.kind === 'measure') return router.push({ pathname: '/guided-capture', params: { woundId: wound.id, anh: action.imageId } });
  const { imageId, visitId, nhap, sua } = action;
  router.push({ pathname: '/evaluate/[woundId]', params: { woundId: wound.id, imageId, visitId, nhap, sua } });
}

function EvaluationCard({ row, today }: { row: EvaluationRow; today: string }) {
  const { patient, wound, date, state } = row;
  const { data } = useStore();
  const right = recordMoment(date, today, row.at);
  const updated = activityTime(row.activityAt);
  const updateLabel = updated && localDay(updated) !== date ? `Cập nhật ${recordMoment(row.activityAt, today)}` : '';
  const title = patientTitle(patient);
  const sub = doctorWoundName(wound, data);
  const tag = state === 'done' ? '' : states[state];
  const line = { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: space.s } as const;
  return <LookupRow testID={'danh-gia-' + row.key} onPress={() => openRow(row)}
    accessibilityLabel={[title, sub, `Thời điểm ${right}`, updateLabel, tag].filter(Boolean).join(', ')}>
    <View style={line}>
      <Text style={{ maxWidth: '100%', color: C.text, fontWeight: '700', fontSize: T.body }}>{title}</Text>
      {!!right && <Text style={[{ color: C.textSoft, fontSize: T.caption, marginLeft: 'auto' }, numeric]}>{right}</Text>}
    </View>
    <View style={line}>
      <Text style={{ flexGrow: 1, flexBasis: '50%', color: C.textSoft, fontSize: T.small }}>{sub}</Text>
      {!!tag && <Text style={{ maxWidth: '100%', marginLeft: 'auto', fontSize: T.small, fontWeight: '500',
        color: state === 'draft' ? C.primary : state === 'reconfirm' ? C.amber : C.textSoft }}>{tag}</Text>}
    </View>
    {!!updateLabel && <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{updateLabel}</Text>}
  </LookupRow>;
}

export default function DoctorEvaluations() {
  const { scanned, scanAt, history } = useLocalSearchParams<{ scanned?: string; scanAt?: string; history?: string }>();
  const [retained, setRetained] = useState<FilterValues>();
  return <EvaluationList key={JSON.stringify([scanned, scanAt])} exact={scanned} history={history === '1'}
    retained={scanned ? undefined : retained} onRetain={setRetained} />;
}

function EvaluationList({ exact, history, retained, onRetain }: {
  exact?: string;
  history: boolean;
  retained?: FilterValues;
  onRetain: (values: FilterValues | undefined) => void;
}) {
  const { data, me } = useStore();
  const [done, setDone] = useState(history);
  const [filters, setFilters] = useState<FilterValues>(retained ?? { range: 'all', wound: 'all', status: 'all' });
  const [sheet, setSheet] = useState(false);
  const survey = me ? doctorSurveyState(data, me.id) : null;
  const remind = survey && surveyReminder(survey);
  const all = useMemo(() => evaluationList(data, me?.id), [data, me?.id]);
  const matching = exact ? all.filter(r => r.patient.id === exact) : all;
  const wounds = new Map(matching.map(r => [r.wound.id, r]));
  const defs: FilterDef[] = [
    { key: 'range', label: 'Ngày ghi nhận', options: [{ value: 'all', label: 'Mọi thời điểm' },
      ...['7', '30', '90'].map(value => ({ value, label: value + ' ngày gần nhất', short: value + ' ngày' }))] },
    { key: 'wound', label: 'Vết thương', options: [{ value: 'all', label: 'Tất cả' },
      ...Array.from(wounds.values(), r => ({ value: r.wound.id, label: [patientTitle(r.patient), doctorWoundName(r.wound, data)].join(' · ') }))] },
  ];
  if (!done) defs.push({ key: 'status', label: 'Trạng thái phiếu', options: [{ value: 'all', label: 'Tất cả' },
    ...Object.entries(states).map(([value, label]) => ({ value, label }))] });
  const shown: FilterValues = { ...filters, wound: wounds.has(String(filters.wound)) ? filters.wound : 'all', status: done ? 'all' : filters.status };
  const scroll = useRef<ScrollViewInstance>(null);
  const applyFilters = (values: FilterValues) => {
    if (!defs.some(d => values[d.key] !== shown[d.key])) return;
    setFilters(f => ({ ...values, status: done ? f.status : values.status }));
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const count = activeFilterCount(defs, shown);
  const today = useActivityDay();
  const totals = matching.filter(r => (shown.wound === 'all' || shown.wound === r.wound.id) && inRange({capturedAt:r.date},filters.range as RangeKey,today));
  const rows = totals.filter(r => (r.state === 'done') === done && (shown.status === 'all' || r.state === shown.status));
  // Lọc, sắp xếp và nhóm đều dựa trên ngày chụp, kể cả khi nhập phiếu muộn.
  const at = (r: EvaluationRow) => activityTime(r.date);
  const grouped = !exact;
  const groups = grouped ? byPeriod(rows, at, today) : [];
  const clearPatient = (keepCriteria: boolean) => {
    const values = keepCriteria ? { ...filters, wound: 'all' } : { status: 'all', ...filterDefaults(defs) };
    onRetain(keepCriteria ? values : undefined);
    setFilters(values);
    if (exact) router.setParams({ scanned: undefined, scanAt: undefined, history: done ? '1' : '0' });
  };
  const emptyMessage = done ? 'Chưa có phiếu đánh giá nào được lưu.'
    : all.length ? 'Đã xử lý tất cả các phiếu.'
    : 'Chưa có bộ ảnh nào sẵn sàng để đánh giá.';
  const filterLabel = count ? `Lọc đánh giá, ${count} tiêu chí` : 'Lọc đánh giá';
  const bar = useDoctorListFilters(
    <DoctorQuickTabs value={done ? 'done' : 'pending'} onChange={value => setDone(value === 'done')} options={tabs.map(t=>({...t,label:t.label+' ('+totals.filter(r=>t.value==='done' ? r.state==='done' : r.state!=='done' && (filters.status==='all' || r.state===filters.status)).length+')'}))} />,
    filterLabel, !!exact || count > 0, () => setSheet(true),
  );
  const menu = <TabActions filter={bar.compact} topic="assess" title="Đánh giá" testID="menu-danh-gia" remind={!!remind}
    label={remind ? 'Thao tác khác trong mục Đánh giá, có khảo sát cần thực hiện' : 'Thao tác khác trong mục Đánh giá'}
    items={survey && survey.status !== 'none' ? [{
      label: 'Khảo sát bộ tiêu chí · ' + SURVEY_STATUS_LABEL[survey.status] + (survey.status === 'not_eligible' ? ` (${survey.completed}/${survey.needed} phiếu)` : ''),
      icon: 'chatbox-ellipses-outline', testID: 'the-khao-sat', onPress: () => router.push('/criteria-survey'),
    }] : [{
      label: 'Cài đặt', icon: 'settings-outline', onPress: () => router.navigate('/doctor/account'),
    }]} />;
  return <Screen scrollRef={scroll} scrollTools={bar.tools} rememberScroll={done ? 'done' : 'pending'} header={<Header title="Đánh giá" rightInline right={menu} />}>
    <View style={{ gap: space.s }}>
      <PatientScanRow
        selected={exact ? patientTitle(data.patients.find(p => p.id === exact && p.doctorId === me?.id && !p.archivedAt)) : undefined}
        onClear={() => clearPatient(true)}
        scanLabel="Quét mã bệnh nhân để tìm phiếu đánh giá" onScan={() => router.push({ pathname: '/patients/new', params: { from: done ? 'evaluated' : 'evaluations' } })}
        filterLabel={filterLabel} filtered={count > 0} onFilter={() => setSheet(true)} />
      {bar.quick}
      <ActiveFilters defs={defs} values={shown} onClear={k => applyFilters({ ...shown, [k]: filterDefaults(defs)[k] })} />
    </View>
    <FilterSheet visible={sheet} defs={defs} values={shown} onApply={applyFilters} onClose={() => setSheet(false)} />
    {rows.length ? <View>{grouped ? groups.map(({ label, items }, i) => <View key={label}>
      <ActivityHeading label={label} count={items.length} first={i === 0} />
      <ActivityCard>
        {items.map(row => <EvaluationCard key={row.key} row={row} today={today} />)}
      </ActivityCard>
    </View>) : rows.map(row => <EvaluationCard key={row.key} row={row} today={today} />)}</View> :
      exact || count > 0
        ? <NoFilterResults text="Không có phiếu phù hợp." onClear={() => clearPatient(false)} />
        : <Empty icon="clipboard-outline" text={emptyMessage} />}
  </Screen>;
}
