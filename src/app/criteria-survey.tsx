import { notify, success } from '@/lib/dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';

import { Options } from '@/components/assessment/CriteriaParts';
import { NoAccess } from '@/components/roles/Guard';
import { Text } from '@/components/base/Text';
import {
  BottomActionBar,
  Button,
  Card,
  Chip,
  Disclosure,
  Field,
  Header,
  Muted,
  Notice,
  Screen,
  TextLink,
} from '@/components/base/ui';
import { catalogAt, catalogName, GROUP_TITLE } from '@/lib/assessment/criteriaCatalog';
import {
  doctorSurveyState,
  LIKERT_ITEMS,
  LIKERT_LEVELS,
  LOCAL_SCALES,
  newResponse,
  NO_BASIS_LABEL,
  OPEN_FIELDS,
  PLACEMENT_QUESTION,
  placementsFor,
  responseProblems,
  SECTIONS,
  SURVEY_STATUS_LABEL,
  surveyCriteria,
  WOUND_GROUPS,
  type LikertAnswer,
  type Placement,
  type SurveyResponse,
  type SurveySection,
} from '@/lib/research/criteriaSurvey';
import { fmtDate } from '@/lib/format';
import { useStore } from '@/lib/store';
import { C, numeric, radius, size, space, T } from '@/theme';

/**
 * 16/12/2026 (biên bản làm việc với bệnh viện 15/12/2026, mục VII): "Khảo sát bộ tiêu chí" cho bác sĩ, mở từ mục Đánh giá và lời nhắc ở
 * Trang chủ. Chỉ mở khi đã hoàn thành đủ số phiếu đánh giá bằng phiên bản đang khảo sát (quản trị viên đặt, mặc định 1).
 * Năm phần A..E rồi Xem lại và gửi. Không chọn sẵn câu trả lời; tự lưu nháp sau mỗi thay đổi; mở lại tiếp tục đúng phần đang làm;
 * mỗi lượt mới có mã riêng. Dữ liệu lưu trên thiết bị, không gửi đi đâu.
 */
type SaveState = 'idle' | 'saving' | 'saved' | 'error';
const PAGE_SIZE = 3;
const ORDER: SurveySection[] = ['A', 'B', 'C', 'D', 'E', 'review'];
const vnTime = (iso: string) => new Date(new Date(iso).getTime() + 420 * 60000).toISOString().slice(11, 16);

// Phần B/C đã xác định nhóm hiện tại. Chỉ rút gọn nhãn hiển thị, giữ mã của từng nhóm.
const placementLabels: Record<Placement, string> = {
  keep_core: 'Giữ nguyên',
  keep_extra: 'Giữ nguyên',
  to_core: 'Sang cốt lõi',
  to_extra: 'Sang bổ sung',
  remove: 'Đề xuất bỏ',
  no_basis: 'Chưa đủ cơ sở',
};

function CriterionNote({
  id,
  name,
  value,
  onChange,
}: {
  id: string;
  name: string;
  value: string;
  onChange: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const hasNote = !!value.trim();
  const label = open ? 'Ẩn ghi chú' : hasNote ? 'Xem ghi chú' : 'Thêm ghi chú';
  return (
    <>
      <Pressable
        testID={`ks-mo-ghi-chu-${id}`}
        accessibilityRole="button"
        accessibilityLabel={`${label} cho ${name}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => ({
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: size.touch,
          gap: space.xs,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Ionicons
          name={open ? 'chevron-up' : hasNote ? 'document-text-outline' : 'add'}
          size={size.icon.m}
          color={C.primary}
        />
        <Text style={{ flexShrink: 1, fontWeight: '500', color: C.primary }}>{label}</Text>
      </Pressable>
      {open && (
        <Field
          testID={`ks-ghi-chu-${id}`}
          label="Ghi chú"
          optional
          multiline
          value={value}
          onChangeText={onChange}
          accessibilityLabel={`Ghi chú cho ${name}, không bắt buộc`}
          placeholder="Lý do hoặc đề xuất thay đổi"
        />
      )}
    </>
  );
}

export default function CriteriaSurvey() {
  const { data, me, saveSurveyResponse, submitSurveyResponse } = useStore();
  const st = me ? doctorSurveyState(data, me.id) : null;
  const [resp, setResp] = useState<SurveyResponse | null>(null);
  const [form, setForm] = useState(false);
  const [save, setSave] = useState<SaveState>('idle');
  const [savedAt, setSavedAt] = useState<string | null>(st?.response?.updatedAt ?? null);
  const [error, setError] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [queue] = useState(() => new SaveQueue());

  const flush = async () => {
    const r = queue.take();
    if (!r) return;
    setSave('saving');
    try {
      await saveSurveyResponse(r);
      setSave('saved');
      setSavedAt(new Date().toISOString());
      setError('');
    } catch (e) {
      setSave('error');
      setError(e instanceof Error ? e.message : 'Chưa lưu được.');
    }
  };
  // Rời màn: lưu nốt thay đổi đang chờ.
  useEffect(
    () => () => {
      const r = queue.take();
      if (r) void saveSurveyResponse(r).catch(() => undefined);
    },
    [queue, saveSurveyResponse],
  );

  if (!me || me.role !== 'doctor' || !st) return <NoAccess />;
  const campaign = st.campaign;
  const cat = campaign ? catalogAt(data, campaign.catalogVersion) : null;
  // Tên đợt có thể tùy chỉnh. Không lặp tên khảo sát hoặc phiên bản mặc định.
  const round = campaign?.name.replace(/^Khảo sát bộ tiêu chí\s*/i, '').trim();
  const context = [
    cat && !round?.includes(catalogName(cat)) ? catalogName(cat) : null,
    round?.replace(/, đợt /i, ' · Đợt '),
  ]
    .filter(Boolean)
    .join(' · ');

  const update = (next: SurveyResponse, now = false) => {
    setResp(next);
    if (now) {
      queue.put(next);
      void flush();
    } else queue.put(next, () => void flush());
  };
  const goSection = (s: SurveySection, sectionPage = 0) => {
    if (!resp) return;
    update({ ...resp, section: s, sectionPage }, true);
    setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: false }), 0);
  };

  // ---- Màn chính (chưa mở biểu mẫu) ----
  if (!form || !resp || !campaign || !cat) {
    const tone =
      st.status === 'submitted'
        ? 'green'
        : st.status === 'in_progress' || st.status === 'not_started'
          ? 'blue'
          : 'gray';
    const editable =
      campaign?.status === 'open' &&
      (st.status === 'not_started' || st.status === 'in_progress' || st.status === 'submitted');
    const start = (draft?: SurveyResponse) => {
      if (!campaign) return;
      const r = {
        ...(draft ??
          newResponse({ id: 'ph-' + Crypto.randomUUID(), campaign, doctor: me, now: new Date().toISOString() })),
        independent: true,
        appVersion: draft?.appVersion ?? Constants.expoConfig?.version,
      };
      setResp(r);
      setSavedAt(draft?.updatedAt ?? null);
      setSave('idle');
      setError('');
      setShowErrors(false);
      setForm(true);
    };
    return (
      <Screen header={<Header help="criteria" back title="Khảo sát tiêu chí" subtitle={context} />}>
        <Card testID="khao-sat-trang-thai" style={{ gap: space.s }}>
          <View testID="khao-sat-nhan-trang-thai">
            <Chip label={SURVEY_STATUS_LABEL[st.status]} tone={tone} />
          </View>
          <Text
            style={{ color: C.textBody }}
          >{`Khảo sát ý kiến của bác sĩ sau khi dùng bộ tiêu chí trong thực tế: ${cat ? `${surveyCriteria(cat, 'core').length} tiêu chí cốt lõi, ${surveyCriteria(cat, 'extra').length} tiêu chí bổ sung` : 'tiêu chí cốt lõi, tiêu chí bổ sung'}, đánh giá tổng thể và đề xuất cải tiến.`}</Text>
          {campaign && st.status !== 'not_eligible' ? (
            <Text
              testID="khao-sat-dieu-kien"
              style={[{ color: C.text, fontWeight: '600' }, numeric]}
            >{`Phiếu đánh giá đã hoàn thành bằng ${cat ? catalogName(cat) : 'phiên bản này'}: ${st.completed} (cần ít nhất ${st.needed})`}</Text>
          ) : null}
          {st.status === 'not_eligible' ? (
            <Notice
              icon="information-circle-outline"
              tone="gray"
            >{`Đã hoàn thành ${st.completed} trên ${st.needed} phiếu cần có bằng ${cat ? catalogName(cat) : 'bộ tiêu chí này'}. Đủ số phiếu thì trả lời được khảo sát.`}</Notice>
          ) : null}
          {st.status === 'submitted' && st.response?.submittedAt ? (
            <Text
              testID="khao-sat-da-gui"
              style={[{ color: C.textBody }, numeric]}
            >{`Đã gửi ${fmtDate(st.response.submittedAt.slice(0, 10))} · ${vnTime(st.response.submittedAt)}${st.response.revision > 1 ? ` · gửi lại ${st.response.revision - 1} lần` : ''}`}</Text>
          ) : null}
          {st.status === 'closed' ? (
            <Notice icon="lock-closed-outline" tone="gray">
              Đợt khảo sát đã đóng.
            </Notice>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>
              {error}
            </Text>
          ) : null}
          {st.status === 'none' ? <Muted>Chưa có đợt khảo sát nào đang mở.</Muted> : null}
          {editable && (
            <>
              <Muted>Mỗi lượt khảo sát có một phiếu riêng. Chỉ mở lại được bản nháp của chính mình.</Muted>
              <View testID="khao-sat-mo">
                <Button
                  label={
                    st.status === 'submitted'
                      ? 'Khảo sát lại'
                      : st.status === 'in_progress'
                        ? 'Bắt đầu lượt mới'
                        : 'Bắt đầu khảo sát'
                  }
                  onPress={() => start()}
                />
              </View>
              {data.surveyResponses
                ?.filter((x) => x.campaignId === campaign?.id && x.respondentId === me.id && x.status === 'draft')
                .reverse()
                .map((x, i) => (
                  <Button
                    key={x.id}
                    label={
                      i
                        ? 'Nháp ' + fmtDate(x.updatedAt.slice(0, 10)) + ' · ' + vnTime(x.updatedAt)
                        : 'Tiếp tục khảo sát'
                    }
                    variant="secondary"
                    onPress={() => start(x)}
                  />
                ))}
            </>
          )}
          {st.status === 'in_progress' && st.response ? (
            <Muted>{`Đang ở phần ${SECTIONS.find((s) => s.code === st.response!.section)?.title ?? ''}. Ứng dụng tự động lưu câu trả lời trên điện thoại này.`}</Muted>
          ) : null}
        </Card>
        <Card flat style={{ gap: space.s }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>Nội dung khảo sát</Text>
          {SECTIONS.filter((s) => s.code !== 'review').map((s) => (
            <Text key={s.code} style={{ color: C.textBody }}>{`${s.code}. ${s.title}`}</Text>
          ))}
          <Muted>Mất khoảng 10 đến 15 phút. Có thể dừng giữa chừng và tiếp tục sau.</Muted>
        </Card>
      </Screen>
    );
  }

  // ---- Biểu mẫu ----
  const r = resp;
  const problems = responseProblems(cat, r);
  const core = surveyCriteria(cat, 'core'),
    extra = surveyCriteria(cat, 'extra');
  const total = 2 + core.length + extra.length + LIKERT_ITEMS.length;
  const answered = total - problems.filter((p) => p.section !== 'E').length;
  const idx = ORDER.indexOf(r.section);
  const section = SECTIONS[idx];
  const ids: Partial<Record<SurveySection, string[]>> = {
    B: core.map((c) => c.id),
    C: extra.map((c) => c.id),
    D: LIKERT_ITEMS.map((it) => it.id),
  };
  const lastPage = (s: SurveySection) => Math.max(0, Math.ceil((ids[s]?.length ?? 0) / PAGE_SIZE) - 1);
  const last = lastPage(r.section);
  const page = Math.max(0, Math.min(r.sectionPage ?? 0, last));
  const offset = page * PAGE_SIZE;
  const pageItems = <Item,>(items: readonly Item[]) => items.slice(offset, offset + PAGE_SIZE);
  const goMissing = (s: SurveySection) => {
    const missing = ids[s]?.findIndex((id) => problems.some((p) => p.section === s && p.id === id)) ?? -1;
    setShowErrors(true);
    goSection(s, Math.floor(Math.max(0, missing) / PAGE_SIZE));
  };
  const previous = () =>
    page > 0 ? goSection(r.section, page - 1) : goSection(ORDER[idx - 1], lastPage(ORDER[idx - 1]));
  const next = () => (page < last ? goSection(r.section, page + 1) : goSection(ORDER[idx + 1]));
  const errOf = (id: string) => showErrors && problems.some((p) => p.id === id);
  const label = (text: string, id: string, note?: string) => (
    <Text style={{ color: errOf(id) ? C.red : C.text, fontWeight: '700' }}>
      {text}
      {note ? <Text style={{ color: C.textSoft, fontWeight: '400', fontSize: T.small }}>{` ${note}`}</Text> : null}
    </Text>
  );
  const deps = data.departments ?? [];

  const partA = (
    <Card flat style={{ gap: space.m }}>
      {label('Khoa công tác', 'khoa')}
      <Options
        testID="ks-khoa"
        items={deps.map((d) => ({ code: d.code, label: d.name }))}
        columns={1}
        value={r.partA.departmentId}
        onPick={(k) => update({ ...r, partA: { ...r.partA, departmentId: k } })}
      />
      {label('Nhóm vết thương thường gặp tại khoa', 'nhom-vet', '(chọn một hoặc nhiều)')}
      <Options
        testID="ks-nhom-vet"
        multi
        columns={2}
        items={WOUND_GROUPS.map((g) => ({ code: g.code, label: g.label }))}
        value={r.partA.woundGroups}
        onPick={(k) =>
          update({
            ...r,
            partA: {
              ...r.partA,
              woundGroups: r.partA.woundGroups.includes(k)
                ? r.partA.woundGroups.filter((x) => x !== k)
                : [...r.partA.woundGroups, k],
            },
          })
        }
      />
      <View style={{ gap: space.xxs }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>Số phiếu đã hoàn thành bằng bộ tiêu chí này</Text>
        <Text
          testID="ks-so-phieu"
          style={[{ color: C.text, fontSize: T.titleM, fontWeight: '700' }, numeric]}
        >{`${st.completed} phiếu`}</Text>
        <Muted>Số phiếu tính chung cho những người dùng tài khoản này trên cùng điện thoại.</Muted>
      </View>
      {label('Thang điểm đang dùng tại khoa', 'thang', '(không bắt buộc)')}
      <Options
        testID="ks-thang"
        columns={2}
        items={LOCAL_SCALES.map((s) => ({ code: s.code, label: s.label }))}
        value={r.partA.localScale}
        onPick={(k) => update({ ...r, partA: { ...r.partA, localScale: r.partA.localScale === k ? null : k } })}
      />
      {r.partA.localScale === 'other' || r.partA.localScale === 'dept' ? (
        <Field
          label="Tên thang điểm hoặc mẫu"
          optional
          value={r.partA.localScaleOther ?? ''}
          onChangeText={(t) => update({ ...r, partA: { ...r.partA, localScaleOther: t } })}
        />
      ) : null}
    </Card>
  );

  const criteriaPart = (list: typeof core) => (
    <>
      <Muted>{PLACEMENT_QUESTION}</Muted>
      {pageItems(list).map((c, i) => {
        const a = r.criteria[c.id] ?? {};
        const set = (patch: { placement?: Placement; note?: string }) =>
          update({ ...r, criteria: { ...r.criteria, [c.id]: { ...a, ...patch } } });
        const missing = errOf(c.id);
        return (
          <Card
            key={c.id}
            testID={`ks-tc-${c.id}`}
            style={[
              { gap: space.s, padding: space.m, paddingBottom: space.xs },
              missing && { borderWidth: 2, borderColor: C.red },
            ]}
          >
            <View style={{ gap: space.xxs }}>
              <Text
                style={[{ color: C.textSoft, fontSize: T.small }, numeric]}
              >{`${offset + i + 1}/${list.length} · ${GROUP_TITLE[c.group]}`}</Text>
              <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>
                {c.name}
              </Text>
            </View>
            {missing && (
              <Text accessibilityRole="alert" style={{ color: C.red }}>
                Chọn một phương án.
              </Text>
            )}
            <Options
              testID={`ks-${c.id}`}
              columns={2}
              items={placementsFor(c).map(({ code }) => ({ code, label: placementLabels[code] }))}
              value={a.placement ?? null}
              onPick={(k) => set({ placement: k as Placement })}
            />
            <CriterionNote id={c.id} name={c.name} value={a.note ?? ''} onChange={(note) => set({ note })} />
          </Card>
        );
      })}
    </>
  );

  const partD = (
    <>
      <Muted>Chọn từ 1 (hoàn toàn không đồng ý) đến 5 (hoàn toàn đồng ý) cho từng nhận định.</Muted>
      {pageItems(LIKERT_ITEMS).map((it) => {
        const value = r.likert[it.id];
        const choose = (answer: LikertAnswer) => update({ ...r, likert: { ...r.likert, [it.id]: answer } });
        return (
          <Card
            key={it.id}
            testID={`ks-${it.id}`}
            style={[{ padding: space.m }, errOf(it.id) && { borderWidth: 2, borderColor: C.red }]}
          >
            <Text
              accessibilityRole="header"
              style={{ color: C.text, fontWeight: '700' }}
            >{`${it.id}. ${it.text}`}</Text>
            {errOf(it.id) && (
              <Text accessibilityRole="alert" style={{ color: C.red }}>
                Chọn một phương án.
              </Text>
            )}
            <View accessibilityRole="radiogroup" style={{ gap: space.s }}>
              <View style={{ flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' }}>
                {LIKERT_LEVELS.map((level) => {
                  const checked = value === level.value;
                  return (
                    <Pressable
                      key={level.value}
                      testID={`ks-${it.id}-${level.value}`}
                      accessibilityRole="radio"
                      accessibilityLabel={`${level.value}. ${level.label}`}
                      accessibilityState={{ checked }}
                      aria-checked={checked}
                      onPress={() => choose(level.value)}
                      style={{
                        flex: 1,
                        minWidth: size.touch,
                        minHeight: size.input,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: radius.s,
                        backgroundColor: checked ? C.primary : C.surfaceMuted,
                      }}
                    >
                      <Text style={{ color: checked ? C.onPrimary : C.text, fontWeight: checked ? '700' : '500' }}>
                        {level.value}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {typeof value === 'number' && (
                <Text style={{ color: C.primary, fontWeight: '600' }}>
                  {LIKERT_LEVELS.find((l) => l.value === value)?.label}
                </Text>
              )}
              <Pressable
                testID={`ks-${it.id}-no_basis`}
                accessibilityRole="radio"
                accessibilityState={{ checked: value === 'no_basis' }}
                aria-checked={value === 'no_basis'}
                onPress={() => choose('no_basis')}
                style={{
                  minHeight: size.input,
                  paddingHorizontal: space.s,
                  borderRadius: radius.s,
                  borderWidth: 1,
                  borderColor: value === 'no_basis' ? C.primary : C.cardBorder,
                  flexDirection: 'row',
                  gap: space.s,
                  alignItems: 'center',
                }}
              >
                <Ionicons
                  name={value === 'no_basis' ? 'radio-button-on' : 'radio-button-off'}
                  size={size.icon.m}
                  color={C.primary}
                />
                <Text style={{ flex: 1, color: C.text }}>{NO_BASIS_LABEL}</Text>
              </Pressable>
            </View>
          </Card>
        );
      })}
    </>
  );

  const partE = (
    <>
      <Card style={{ gap: space.m }}>
        <Muted>Có thể bỏ qua phần góp ý này.</Muted>
        {OPEN_FIELDS.map((f) => (
          <Disclosure key={f.id} title={f.label} summary={r.open[f.id]?.trim() ? 'Đã ghi ý kiến' : undefined}>
            <Field
              testID={`ks-mo-${f.id}`}
              label="Ý kiến"
              accessibilityLabel={`${f.label}, không bắt buộc`}
              multiline
              value={r.open[f.id] ?? ''}
              onChangeText={(t) => update({ ...r, open: { ...r.open, [f.id]: t } })}
            />
          </Disclosure>
        ))}
      </Card>
      <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '500', fontSize: T.titleM }}>
        Đề xuất tiêu chí mới
      </Text>
      {r.suggestions.length === 0 ? <Muted>Bạn có thể thêm nhiều đề xuất.</Muted> : null}
      {r.suggestions.map((s, i) => {
        const set = (patch: Partial<typeof s>) =>
          update({ ...r, suggestions: r.suggestions.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
        return (
          <Card
            key={i}
            testID={`ks-de-xuat-${i + 1}`}
            style={{ gap: space.s, borderWidth: errOf(`de-xuat-${i}`) ? 2 : 0, borderColor: C.red }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{`Đề xuất ${i + 1}`}</Text>
              <TextLink
                label="Xóa"
                accessibilityLabel={`Xóa đề xuất ${i + 1}`}
                onPress={() => update({ ...r, suggestions: r.suggestions.filter((_, j) => j !== i) }, true)}
              />
            </View>
            <Field label="Tên tiêu chí" value={s.name} onChangeText={(t) => set({ name: t })} />
            <Field
              label="Mô tả"
              optional
              multiline
              value={s.description}
              onChangeText={(t) => set({ description: t })}
            />
            <Field label="Lý do đề xuất" optional multiline value={s.reason} onChangeText={(t) => set({ reason: t })} />
            <Field
              label="Cách đo hoặc cách ghi nhận"
              optional
              value={s.measure}
              onChangeText={(t) => set({ measure: t })}
            />
          </Card>
        );
      })}
      <View testID="ks-them-de-xuat">
        <Button
          label="Thêm đề xuất tiêu chí mới"
          icon="add"
          variant="secondary"
          onPress={() =>
            update(
              { ...r, suggestions: [...r.suggestions, { name: '', description: '', reason: '', measure: '' }] },
              true,
            )
          }
        />
      </View>
    </>
  );

  const reviewPart = (
    <>
      {problems.length ? (
        <View
          testID="ks-con-thieu"
          style={{
            gap: space.s,
            padding: space.m,
            borderRadius: radius.m,
            borderWidth: 1,
            borderColor: C.amber,
            backgroundColor: C.amberSoft,
          }}
        >
          <Text style={{ color: C.text, fontWeight: '700' }}>{`Còn ${problems.length} câu chưa trả lời`}</Text>
          {ORDER.filter((s) => s !== 'review').map((s) => {
            const n = problems.filter((p) => p.section === s).length;
            return n ? (
              <Pressable
                key={s}
                testID={`ks-thieu-${s}`}
                accessibilityRole="button"
                onPress={() => goMissing(s)}
                style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.s }}
              >
                <Text
                  style={{ flex: 1, color: C.textBody }}
                >{`Phần ${s}. ${SECTIONS.find((x) => x.code === s)!.title}: còn ${n}`}</Text>
                <Ionicons name="chevron-forward" size={16} color={C.textSoft} />
              </Pressable>
            ) : null;
          })}
        </View>
      ) : (
        <View testID="ks-du" style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
          <Ionicons name="checkmark-circle" size={20} color={C.green} />
          <Text style={{ color: C.text, fontWeight: '600' }}>Đã trả lời đủ. Kiểm tra lại rồi gửi.</Text>
        </View>
      )}
      {ORDER.filter((s) => s !== 'review').map((s) => {
        const t = SECTIONS.find((x) => x.code === s)!.title;
        const lines: string[] =
          s === 'A'
            ? [
                `Khoa: ${deps.find((d) => d.code === r.partA.departmentId)?.name ?? 'chưa chọn'}`,
                `Nhóm vết thương: ${r.partA.woundGroups.map((g) => WOUND_GROUPS.find((x) => x.code === g)?.label).join(', ') || 'chưa chọn'}`,
                `Thang điểm tại khoa: ${LOCAL_SCALES.find((x) => x.code === r.partA.localScale)?.label ?? 'không ghi'}`,
              ]
            : s === 'B' || s === 'C'
              ? (() => {
                  const list = s === 'B' ? core : extra;
                  const by = (codes: string[]) =>
                    list.filter((c) => codes.includes(r.criteria[c.id]?.placement ?? '')).length;
                  return [
                    `Đã trả lời ${list.filter((c) => r.criteria[c.id]?.placement).length}/${list.length}`,
                    `Cốt lõi ${by(['keep_core', 'to_core'])} · Bổ sung ${by(['to_extra', 'keep_extra'])} · Loại bỏ ${by(['remove'])} · Chưa đủ cơ sở ${by(['no_basis'])}`,
                  ];
                })()
              : s === 'D'
                ? [
                    `Đã trả lời ${LIKERT_ITEMS.filter((i) => r.likert[i.id] !== undefined).length}/${LIKERT_ITEMS.length}`,
                  ]
                : [
                    `Ý kiến: ${OPEN_FIELDS.filter((f) => r.open[f.id]?.trim()).length} mục · Đề xuất tiêu chí mới: ${r.suggestions.length}`,
                  ];
        return (
          <Card key={s} testID={`ks-xem-lai-${s}`} style={{ gap: space.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{`${s}. ${t}`}</Text>
              <TextLink label="Sửa" accessibilityLabel={`Sửa phần ${s}`} onPress={() => goSection(s)} />
            </View>
            {lines.map((l) => (
              <Text key={l} style={[{ color: C.textBody, fontSize: T.small }, numeric]}>
                {l}
              </Text>
            ))}
          </Card>
        );
      })}
    </>
  );

  const body: Record<SurveySection, ReactNode> = {
    A: partA,
    B: criteriaPart(core),
    C: criteriaPart(extra),
    D: partD,
    E: partE,
    review: reviewPart,
  };
  const submit = async () => {
    if (problems.length) {
      setShowErrors(true);
      return;
    }
    setBusy(true);
    setError('');
    try {
      queue.take();
      await submitSurveyResponse(r);
      success('Đã lưu phản hồi', 'Khảo sát đã được lưu trên điện thoại này. Cảm ơn bác sĩ.');
      setForm(false);
      setShowErrors(false);
    } catch (e) {
      notify('Chưa lưu được phản hồi', e instanceof Error ? e.message : undefined, submit);
    } finally {
      setBusy(false);
    }
  };
  const saveText =
    save === 'saving'
      ? 'Đang lưu'
      : save === 'error'
        ? 'Chưa lưu được'
        : savedAt
          ? `Đã lưu nháp ${vnTime(savedAt)}`
          : '';

  return (
    <Screen
      scrollRef={scrollRef}
      header={
        <View>
          <Header
            help="criteria"
            back
            onBack={() => {
              void flush();
              setForm(false);
            }}
            title="Khảo sát tiêu chí"
            subtitle={context}
          />
          <View
            testID="ks-dau"
            style={{
              paddingHorizontal: space.l,
              paddingTop: space.xs,
              paddingBottom: space.s,
              gap: space.s,
              backgroundColor: C.card,
              borderBottomWidth: 1,
              borderBottomColor: C.divider,
            }}
          >
            <View
              testID="ks-tien-do"
              accessible
              accessibilityLabel={`Đã trả lời ${answered}/${total} câu bắt buộc`}
              style={{ height: 6, borderRadius: 3, backgroundColor: C.border, overflow: 'hidden' }}
            >
              <View
                style={{ width: `${Math.round((answered / total) * 100)}%`, height: 6, backgroundColor: C.primary }}
              />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              {section.code !== 'review' && (
                <Text
                  testID="ks-phan"
                  style={[{ color: C.primary, fontWeight: '700' }, numeric]}
                >{`Phần ${section.code}`}</Text>
              )}
              <Text
                accessibilityRole="header"
                style={{ flex: 1, color: C.text, fontWeight: '500', fontSize: T.titleM }}
              >
                {section.title}
              </Text>
              {last > 0 && (
                <Text
                  testID="ks-trang"
                  accessibilityLabel={`Trang ${page + 1} trên ${last + 1}`}
                  style={[{ color: C.textBody, fontSize: T.small }, numeric]}
                >{`${page + 1}/${last + 1}`}</Text>
              )}
            </View>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Text
                testID="ks-da-tra-loi"
                style={[{ flex: 1, color: C.textSoft, fontSize: T.caption }, numeric]}
              >{`Đã trả lời ${answered}/${total}`}</Text>
              {saveText ? (
                <Text
                  testID="ks-trang-thai-luu"
                  style={[
                    { flexShrink: 1, color: save === 'error' ? C.red : C.textSoft, fontSize: T.caption },
                    numeric,
                  ]}
                >
                  {saveText}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      }
      footer={
        <View style={{ gap: space.s }}>
          {error ? (
            <Text accessibilityRole="alert" testID="ks-loi" style={{ color: C.red, fontWeight: '600' }}>
              {error}
            </Text>
          ) : null}
          <BottomActionBar>
            {idx > 0 ? <Button label="Quay lại" variant="secondary" onPress={previous} /> : null}
            {section.code === 'review' ? (
              <Button label="Gửi khảo sát" icon="send-outline" loading={busy} onPress={() => void submit()} />
            ) : (
              <Button
                label={ORDER[idx + 1] === 'review' ? 'Xem lại' : 'Tiếp tục'}
                icon="chevron-forward"
                onPress={next}
              />
            )}
          </BottomActionBar>
        </View>
      }
    >
      {body[r.section]}
    </Screen>
  );
}

/** Hàng chờ lưu nháp: giữ bản mới nhất, lưu sau 600 ms không thay đổi (hoặc ngay khi chuyển phần, rời màn). */
class SaveQueue {
  private pending: SurveyResponse | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  put(r: SurveyResponse, later?: () => void) {
    this.pending = r;
    if (this.timer) clearTimeout(this.timer);
    this.timer = later ? setTimeout(later, 600) : null;
  }
  take(): SurveyResponse | null {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const r = this.pending;
    this.pending = null;
    return r;
  }
}
