import { ActivityCard, ActivityHeading, useActivityDay } from '@/components/ActivityHeading';
import { activityTime, byPeriod, recordMoment } from '@/lib/activityGroups';
import { DoctorSearchRow } from '@/components/DoctorSearchRow';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ActiveFilters, activeFilterCount, FilterSheet, filterDefaults, type FilterDef, type FilterValues } from '@/components/Filters';
import { MoreMenu } from '@/components/MoreMenu';
import { Text } from '@/components/Text';
import { LookupRow, Empty, Header, Screen } from '@/components/ui';
import { doctorSurveyState, SURVEY_STATUS_LABEL, surveyReminder } from '@/lib/criteriaSurvey';
import { evaluationList, type EvaluationRow } from '@/lib/evaluationList';
import { localDay } from '@/lib/course';
import { inRange, type RangeKey } from '@/lib/imageRows';
import { matchesCode } from '@/lib/patientIdentity';
import { useStore } from '@/lib/store';
import { woundShortName } from '@/lib/woundLocation';
import { C, numeric, radius, space, T } from '@/theme';

const tabs = ['Cần đánh giá', 'Đã đánh giá'] as const;
const states = { none: 'Chưa đánh giá', draft: 'Nháp', reconfirm: 'Cần xác nhận lại' };

function openRow({ action, wound }: EvaluationRow) {
  if (action.kind === 'read') return router.push({ pathname: '/evaluations/[id]', params: { id: action.id } });
  if (action.kind === 'measure') return router.push({ pathname: '/guided-capture', params: { woundId: wound.id, anh: action.imageId } });
  const { imageId, visitId, nhap, sua } = action;
  router.push({ pathname: '/evaluate/[woundId]', params: { woundId: wound.id, imageId, visitId, nhap, sua } });
}

function EvaluationCard({ row, today }: { row: EvaluationRow; today: string }) {
  const { patient, wound, visit, date, state } = row;
  const right = recordMoment(date, today, row.at);
  const updated = activityTime(row.activityAt);
  const updateLabel = updated && localDay(updated) !== date ? `Cập nhật ${recordMoment(row.activityAt, today)}` : '';
  const title = patient.code + ' · ' + wound.code;
  const sub = [woundShortName(wound), visit].filter(Boolean).join('\u00a0·\u00a0');
  const tag = state === 'done' ? '' : states[state];
  const line = { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: space.s } as const;
  return <LookupRow testID={'danh-gia-' + row.key} onPress={() => openRow(row)}
    accessibilityLabel={[title, sub, `Ngày khám ${right}`, updateLabel, tag].filter(Boolean).join(', ')}>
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
  return <EvaluationList key={scanAt} scanned={scanned} history={history === '1'} />;
}

function EvaluationList({ scanned, history }: { scanned?: string; history: boolean }) {
  const { data, me } = useStore();
  const [done, setDone] = useState(history);
  const [exact, setExact] = useState(scanned);
  const [q, setQ] = useState(() => data.patients.find(p => p.id === scanned && p.doctorId === me?.id && !p.archivedAt)?.code ?? '');
  const [filters, setFilters] = useState<FilterValues>({ range: 'all', wound: 'all', status: 'all' });
  const [sheet, setSheet] = useState(false);
  const survey = me ? doctorSurveyState(data, me.id) : null;
  const remind = survey && surveyReminder(survey);
  const all = useMemo(() => evaluationList(data, me?.id), [data, me?.id]);
  const matching = all.filter(r => exact ? r.patient.id === exact : matchesCode(r.patient, q));
  const wounds = new Map(matching.map(r => [r.wound.id, r]));
  const defs: FilterDef[] = [
    { key: 'range', label: 'Ngày khám', options: [{ value: 'all', label: 'Mọi thời điểm' },
      ...['7', '30', '90'].map(value => ({ value, label: value + ' ngày gần nhất', short: value + ' ngày' }))] },
    { key: 'wound', label: 'Vết thương', options: [{ value: 'all', label: 'Tất cả' },
      ...Array.from(wounds.values(), r => ({ value: r.wound.id, short: r.patient.code + ' · ' + r.wound.code,
        label: [r.patient.code, r.wound.code, woundShortName(r.wound)].join(' · ') }))] },
  ];
  if (!done) defs.push({ key: 'status', label: 'Trạng thái phiếu', options: [{ value: 'all', label: 'Tất cả' },
    ...Object.entries(states).map(([value, label]) => ({ value, label }))] });
  const shown = { ...filters, wound: wounds.has(String(filters.wound)) ? filters.wound : 'all', status: done ? 'all' : filters.status };
  const count = activeFilterCount(defs, shown);
  const today = useActivityDay();
  const rows = matching.filter(r => (r.state === 'done') === done && (shown.wound === 'all' || shown.wound === r.wound.id)
    && (shown.status === 'all' || r.state === shown.status) && inRange({ capturedAt: r.date }, filters.range as RangeKey, today));
  // Lọc, sắp xếp và nhóm đều dựa trên ngày khám, kể cả khi nhập phiếu muộn.
  const at = (r: EvaluationRow) => activityTime(r.date);
  const grouped = !q.trim() && !exact;
  const groups = grouped ? byPeriod(rows, at, today) : [];
  const emptyMessage = q.trim() || exact || count ? 'Không có phiếu phù hợp.'
    : done ? 'Chưa có phiếu đã lưu.'
    : all.length ? 'Đã xử lý tất cả phiếu trong danh sách.'
    : 'Chưa có bộ ảnh nào sẵn sàng để đánh giá.';
  const menu = survey && survey.status !== 'none' ? <MoreMenu title="Đánh giá" items={[{
    label: 'Khảo sát bộ tiêu chí · ' + SURVEY_STATUS_LABEL[survey.status] + (survey.status === 'not_eligible' ? ` (${survey.completed}/${survey.needed} phiếu)` : ''),
    icon: 'chatbox-ellipses-outline', testID: 'the-khao-sat', onPress: () => router.push('/criteria-survey'),
  }]} renderTrigger={open => <Pressable testID="menu-danh-gia" accessibilityRole="button"
    accessibilityLabel={remind ? 'Menu đánh giá, có khảo sát cần thực hiện' : 'Menu đánh giá'} onPress={open}
    style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
    <Ionicons name="ellipsis-vertical" size={24} color={C.text} />
    {remind && <View testID="nhac-khao-sat" style={{ position: 'absolute', top: space.xs, right: space.xs, backgroundColor: C.onPrimary, borderRadius: radius.m }}>
      <Ionicons name="alert-circle" color={C.amber} size={16} />
    </View>}
  </Pressable>} /> : undefined;
  return <Screen rememberScroll={done ? 'done' : 'pending'} header={<Header help="assess" title="Đánh giá" rightInline right={menu} />}>
    <DoctorSearchRow label="Lọc theo mã bệnh nhân" value={q}
          onChangeText={v => { setQ(v); setExact(undefined); setFilters(f => ({ ...f, wound: 'all' })); }}
      scanLabel="Quét mã tìm đánh giá" onScan={() => router.push({ pathname: '/patients/new', params: { from: done ? 'evaluated' : 'evaluations' } })}
      filterLabel={count ? `Lọc đánh giá, ${count} tiêu chí` : 'Lọc đánh giá'} filtered={count > 0} onFilter={() => setSheet(true)} />
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderRadius: radius.m, borderWidth: 1, borderColor: C.border }}>
      {tabs.map((label, i) => {
        const selected = done === (i === 1);
        return <Pressable key={label} accessibilityRole="tab" accessibilityLabel={label} aria-selected={selected} accessibilityState={{ selected }}
          onPress={() => setDone(i === 1)} style={{ flex: 1, minHeight: 46, padding: space.xs, alignItems: 'center', justifyContent: 'center',
            borderRadius: radius.m, backgroundColor: selected ? C.primarySoft : C.card }}>
          <Text style={{ color: selected ? C.primary : C.textSoft, fontWeight: selected ? '700' : '500', textAlign: 'center' }}>{label}</Text>
        </Pressable>;
      })}
    </View>
    <ActiveFilters defs={defs} values={shown} onClear={k => setFilters(f => ({ ...f, [k]: filterDefaults(defs)[k] }))} />
    <FilterSheet visible={sheet} defs={defs} values={shown} onApply={v => setFilters(f => ({ ...v, status: done ? f.status : v.status }))} onClose={() => setSheet(false)} />
    {rows.length ? <View>{grouped ? groups.map(({ label, items }, i) => <View key={label}>
      <ActivityHeading label={label} count={items.length} first={i === 0} />
      <ActivityCard>
        {items.map(row => <EvaluationCard key={row.key} row={row} today={today} />)}
      </ActivityCard>
    </View>) : rows.map(row => <EvaluationCard key={row.key} row={row} today={today} />)}</View> :
      <Empty icon="clipboard-outline" text={emptyMessage} />}
  </Screen>;
}
