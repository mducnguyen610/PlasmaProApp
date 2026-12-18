import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ActiveFilters, activeFilterCount, FilterSheet, filterDefaults, type FilterDef, type FilterValues } from '@/components/Filters';
import { MoreMenu } from '@/components/MoreMenu';
import { Text } from '@/components/Text';
import { Card, Chip, Empty, Header, Screen, SearchField } from '@/components/ui';
import { doctorSurveyState, SURVEY_STATUS_LABEL, surveyReminder } from '@/lib/criteriaSurvey';
import { evaluationList, type EvaluationRow } from '@/lib/evaluationList';
import { fmtDate } from '@/lib/format';
import { inRange, type RangeKey } from '@/lib/imageRows';
import { matchesCode } from '@/lib/patientIdentity';
import { todayIso, useStore } from '@/lib/store';
import { woundShortName } from '@/lib/woundLocation';
import { C, radius, space, T } from '@/theme';

const tabs = ['Cần đánh giá', 'Đã đánh giá'] as const;
const states = { none: 'Chưa đánh giá', draft: 'Đang làm dở', reconfirm: 'Cần xác nhận lại' };
const iconButton = { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.m, borderWidth: 1, borderColor: C.border } as const;

function openRow({ action, wound }: EvaluationRow) {
  if (action.kind === 'read') return router.push({ pathname: '/evaluations/[id]', params: { id: action.id } });
  if (action.kind === 'measure') return router.push({ pathname: '/guided-capture', params: { woundId: wound.id, anh: action.imageId } });
  const { imageId, visitId, nhap, sua } = action;
  router.push({ pathname: '/evaluate/[woundId]', params: { woundId: wound.id, imageId, visitId, nhap, sua } });
}

function EvaluationCard({ row }: { row: EvaluationRow }) {
  const { patient, wound, visit, date, state } = row;
  const title = patient.code + ' · ' + wound.code;
  const sub = [woundShortName(wound), visit].filter(Boolean).join(' · ');
  const tag = state === 'done' ? '' : states[state];
  return <Card testID={'danh-gia-' + row.key} onPress={() => openRow(row)}
    accessibilityLabel={[title, sub, fmtDate(date), tag].filter(Boolean).join(', ')}
    style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, padding: space.m }}>
    <View style={{ flex: 1, gap: space.xs }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.body }}>{title}</Text>
        <View style={{ flexDirection: 'row', gap: space.xs, alignItems: 'center' }}>
          <Ionicons name="calendar-outline" size={16} color={C.textSoft} />
          <Text style={{ color: C.textBody, fontSize: T.small }}>{fmtDate(date)}</Text>
        </View>
      </View>
      <Text style={{ color: C.textSoft, fontSize: T.small }}>{sub}</Text>
      {!!tag && <View style={{ alignSelf: 'flex-start', marginTop: space.xs }}>
        <Chip label={tag} tone={state === 'draft' ? 'blue' : state === 'reconfirm' ? 'amber' : 'gray'} />
      </View>}
    </View>
    <Ionicons name="chevron-forward" color={C.textSoft} size={19} />
  </Card>;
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
  const today = todayIso();
  const rows = matching.filter(r => (r.state === 'done') === done && (shown.wound === 'all' || shown.wound === r.wound.id)
    && (shown.status === 'all' || r.state === shown.status) && inRange({ capturedAt: r.date }, filters.range as RangeKey, today));
  const emptyMessage = q.trim() || exact || count ? 'Không có phiếu phù hợp.'
    : done ? 'Chưa có phiếu đã lưu.'
    : all.length ? 'Đã xử lý tất cả phiếu trong danh sách.'
    : 'Chưa có bộ ảnh nào sẵn sàng để đánh giá.';
  const menu = survey && survey.status !== 'none' ? <MoreMenu title="Đánh giá" items={[{
    label: 'Khảo sát bộ tiêu chí · ' + SURVEY_STATUS_LABEL[survey.status] + (survey.status === 'not_eligible' ? ` (${survey.completed}/${survey.needed} phiếu)` : ''),
    icon: 'chatbox-ellipses-outline', testID: 'the-khao-sat', onPress: () => router.push('/criteria-survey'),
  }]} renderTrigger={open => <Pressable testID="menu-danh-gia" accessibilityRole="button"
    accessibilityLabel={remind ? 'Menu đánh giá, có khảo sát cần thực hiện' : 'Menu đánh giá'} onPress={open}
    style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
    <Ionicons name="ellipsis-vertical" size={24} color={C.onPrimary} />
    {remind && <View testID="nhac-khao-sat" style={{ position: 'absolute', top: space.xs, right: space.xs, backgroundColor: C.onPrimary, borderRadius: radius.m }}>
      <Ionicons name="alert-circle" color={C.amber} size={16} />
    </View>}
  </Pressable>} /> : undefined;
  return <Screen rememberScroll={done ? 'done' : 'pending'} header={<Header help="assess" compactHub home="/doctor" title="Đánh giá" rightInline right={menu} />}>
    <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <SearchField label="Lọc theo mã bệnh nhân" value={q} placeholder="Tìm mã BN"
          onChangeText={v => { setQ(v); setExact(undefined); setFilters(f => ({ ...f, wound: 'all' })); }} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Quét mã tìm đánh giá" style={iconButton}
        onPress={() => router.push({ pathname: '/patients/new', params: { from: done ? 'evaluated' : 'evaluations' } })}>
        <Ionicons name="barcode-outline" size={26} color={C.primary} />
      </Pressable>
      <Pressable testID="nut-loc" accessibilityRole="button" accessibilityLabel={count ? `Lọc đánh giá, ${count} tiêu chí` : 'Lọc đánh giá'}
        style={[iconButton, count > 0 && { backgroundColor: C.primarySoft }]} onPress={() => setSheet(true)}>
        <Ionicons name="options-outline" size={24} color={C.primary} />
      </Pressable>
    </View>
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
    {rows.length ? rows.map(row => <EvaluationCard key={row.key} row={row} />) :
      <Empty icon="clipboard-outline" text={emptyMessage} />}
  </Screen>;
}
