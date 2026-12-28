import { notify, success } from '@/lib/dialog';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { NoAccess } from '@/components/roles/Guard';
import { Text } from '@/components/base/Text';
import { BottomActionBar, Button, Card, Field, Header, Muted, Screen } from '@/components/base/ui';
import { issuesFor, questions, toggleIssue, type Experience } from '@/lib/research/experienceSurvey';
import { fmtDateTime } from '@/lib/format';
import { useStore } from '@/lib/store';
import { C, radius, size, space, T } from '@/theme';

const pages = [
  'Trải nghiệm sử dụng',
  'Trải nghiệm sử dụng',
  'Giao diện và điều hướng',
  'Quy trình thao tác',
  'Góp ý cải tiến',
];
const bounds = [0, 5, 10, 13, 18, 18];
const labels = ['Hoàn toàn không đồng ý', 'Không đồng ý', 'Trung lập', 'Đồng ý', 'Hoàn toàn đồng ý'];
export default function ExperienceSurvey() {
  const { data, me, recordExperience } = useStore();
  const [form, setForm] = useState<Experience>();
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const sending = useRef(false);
  if (me?.role !== 'doctor') return <NoAccess />;
  const rows = (data.experienceResponses ?? []).filter((x) => x.accountId === me.id);
  const drafts = rows.filter((x) => !x.submittedAt).reverse();
  const sent = rows.some((x) => x.submittedAt);
  const start = () => {
    const now = new Date().toISOString();
    setStatus('');
    setError('');
    setForm({
      accountId: me.id,
      id: Crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
      version: 'UX-2',
      appVersion: Constants.expoConfig?.version ?? '',
      page: 0,
      answers: {},
      issues: [],
      other: '',
      comment: '',
    });
  };
  if (!form)
    return (
      <Screen header={<Header help="experience" back title="Góp ý ứng dụng" />}>
        <Card style={{ gap: space.m }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>20 câu · Khoảng 4–5 phút</Text>
          <Muted>
            Hãy đánh giá trải nghiệm sử dụng ứng dụng. Bác sĩ không cần nhập tên. Mỗi lượt gửi được lưu riêng trên điện
            thoại này.
          </Muted>
          <Button label={sent ? 'Khảo sát lại' : 'Bắt đầu khảo sát'} onPress={start} />
        </Card>
        {drafts.map((x) => (
          <Card
            key={x.id}
            onPress={() => {
              setForm(x);
              setStatus('');
              setError('');
            }}
          >
            <Text style={{ color: C.primary, fontWeight: '700' }}>Tiếp tục bản nháp · {x.page + 1}/5</Text>
            <Muted>{fmtDateTime(x.updatedAt)}</Muted>
          </Card>
        ))}
      </Screen>
    );
  const update = async (patch: Partial<Experience>, submit = false) => {
    if (sending.current) return;
    const next = { ...form, ...patch };
    const n = ++seq.current;
    if (submit) {
      sending.current = true;
      setBusy(true);
    }
    setForm(next);
    setError('');
    setStatus('Đang lưu…');
    try {
      await recordExperience(next, submit);
      if (seq.current !== n) return;
      setStatus(submit ? '' : 'Đã lưu nháp');
      if (submit) {
        setForm(undefined);
        success('Đã lưu phản hồi', 'Khảo sát đã được lưu trên điện thoại này. Cảm ơn bác sĩ.');
      }
    } catch (e) {
      if (seq.current === n) {
        setStatus('');
        const message = e instanceof Error ? e.message : 'Chưa lưu được.';
        if (submit) notify('Chưa lưu được câu trả lời', message, () => void update({}, true));
        else setError(message);
      }
    } finally {
      if (submit) {
        sending.current = false;
        setBusy(false);
      }
    }
  };
  const { page, issues, answers } = form;
  const difficulties = issuesFor(form.version);
  const items = questions.slice(bounds[page], bounds[page + 1]);
  const other = issues.includes(difficulties.length - 1);
  const ready =
    page === 4
      ? issues.length > 0 && (!other || !!form.other.trim())
      : items.every((_, j) => answers[bounds[page] + j] !== undefined);
  const back = () => {
    if (busy) return;
    if (page) void update({ page: page - 1 });
    else {
      setForm(undefined);
      setStatus('');
    }
  };
  return (
    <Screen
      key={page}
      header={
        <Header
          help="experience"
          back
          onBack={back}
          title="Góp ý ứng dụng"
          subtitle={`Bước ${page + 1}/${pages.length} · ${pages[page]}${status ? ' · ' + status : ''}`}
        />
      }
      footer={
        <View style={{ gap: space.s }}>
          {!!error && (
            <Text accessibilityRole="alert" style={{ color: C.red }}>
              {error}
            </Text>
          )}
          <BottomActionBar>
            {page > 0 && <Button label="Bước trước" variant="secondary" disabled={busy} onPress={back} />}
            <Button
              key={page}
              label={page === 4 ? 'Gửi khảo sát' : 'Tiếp tục'}
              disabled={busy || !ready}
              onPress={() => (page === 4 ? void update({}, true) : void update({ page: page + 1 }))}
            />
          </BottomActionBar>
        </View>
      }
    >
      {page < 4 && <Muted>1 · Hoàn toàn không đồng ý đến 5 · Hoàn toàn đồng ý</Muted>}
      {items.map((q, j) => {
        const i = bounds[page] + j,
          value = answers[i];
        const pick = (v: number | 'NA') => void update({ answers: { ...answers, [i]: v } });
        return (
          <Card key={i} style={{ gap: space.s }}>
            <Text style={{ color: C.text, fontWeight: '600' }}>
              {i + 1}. {q}
            </Text>
            <View style={{ flexDirection: 'row', gap: space.xs }}>
              {labels.map((label, k) => (
                <Pressable
                  key={label}
                  testID={`ux-${i}-${k + 1}`}
                  accessibilityRole="radio"
                  accessibilityLabel={q + ' ' + label}
                  accessibilityState={{ checked: value === k + 1 }}
                  aria-checked={value === k + 1}
                  onPress={() => pick(k + 1)}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    borderRadius: radius.m,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: value === k + 1 ? C.primary : C.border,
                  }}
                >
                  <Text style={{ fontWeight: '700', color: value === k + 1 ? C.onPrimary : C.text }}>{k + 1}</Text>
                </Pressable>
              ))}
            </View>
            {typeof value === 'number' && <Muted>{labels[value - 1]}</Muted>}
            {i >= 10 && (
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={q + ' Chưa sử dụng'}
                accessibilityState={{ checked: value === 'NA' }}
                aria-checked={value === 'NA'}
                onPress={() => pick('NA')}
                style={{
                  minHeight: size.input,
                  borderRadius: radius.m,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: value === 'NA' ? C.primary : C.border,
                  backgroundColor: value === 'NA' ? C.primarySoft : C.card,
                }}
              >
                <Text
                  style={{ color: value === 'NA' ? C.primary : C.text, fontWeight: value === 'NA' ? '700' : '500' }}
                >
                  Chưa sử dụng
                </Text>
              </Pressable>
            )}
          </Card>
        );
      })}
      {page === 4 && (
        <>
          <Card flat style={{ gap: space.s }}>
            <Text style={{ fontWeight: '700', color: C.text }}>19. Bác sĩ gặp khó khăn ở thao tác nào?</Text>
            <Muted>Có thể chọn nhiều mục. Không nhập thông tin nhận dạng bệnh nhân.</Muted>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {difficulties.map((x, i) => (
                <Pressable
                  key={x}
                  testID={'issue-' + i}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: issues.includes(i) }}
                  style={{
                    flexBasis: '47%',
                    flexGrow: 1,
                    minHeight: size.input,
                    justifyContent: 'center',
                    padding: space.s,
                    borderRadius: radius.s,
                    borderWidth: 1,
                    borderColor: issues.includes(i) ? C.primary : C.cardBorder,
                    backgroundColor: issues.includes(i) ? C.primary : C.card,
                  }}
                  onPress={() => void update({ issues: toggleIssue(issues, i) })}
                >
                  <Text
                    style={{
                      color: issues.includes(i) ? C.onPrimary : C.text,
                      fontSize: T.label,
                      textAlign: 'center',
                      fontWeight: issues.includes(i) ? '700' : '400',
                    }}
                  >
                    {x}
                  </Text>
                </Pressable>
              ))}
            </View>
            {other && (
              <Field
                label="Khó khăn khác"
                maxLength={500}
                value={form.other}
                onChangeText={(other) => void update({ other })}
              />
            )}
          </Card>
          <Card flat>
            <Field
              label="20. Bác sĩ muốn ưu tiên cải thiện điều gì ở Plasma Pro?"
              optional
              multiline
              maxLength={2000}
              value={form.comment}
              onChangeText={(comment) => void update({ comment })}
            />
          </Card>
        </>
      )}
    </Screen>
  );
}
