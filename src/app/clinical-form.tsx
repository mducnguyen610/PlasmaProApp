/**
 * 26/12/2026: câu hỏi một lần của bệnh nhân (kind=patient), của vết (wound), kết cục (outcome) và sau phiên (session).
 * Mở lại để sửa thì hiện câu trả lời đang có; mỗi lần lưu thêm một bản ghi, bản cũ giữ trong dữ liệu.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { type ScrollViewInstance, View } from 'react-native';

import { QuestionList } from '@/components/assessment/QuestionList';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Header, Muted, Screen, TextLink } from '@/components/ui';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { latestForm, outcomeQuestions, patientQuestions, problemsOf, sessionContext, sessionQuestions, woundQuestions, type Answers, type FormKind } from '@/lib/clinicalQuestions';
import { notify, success } from '@/lib/dialog';
import { fmtDateTime } from '@/lib/format';
import { patientTitle } from '@/lib/patientIdentity';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { doctorWoundName } from '@/lib/woundIdentity';
import { C, T } from '@/theme';

const TITLE: Record<FormKind, string> = { patient: 'Yếu tố liền vết', wound: 'Phân loại vết', outcome: 'Kết cục của vết', session: 'Sau phiên plasma' };
const SAVED: Record<FormKind, string> = { patient: 'Đã lưu yếu tố của bệnh nhân', wound: 'Đã lưu phân loại vết', outcome: 'Đã lưu kết cục', session: 'Đã lưu ghi nhận sau phiên' };

export default function ClinicalFormScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: FormKind; id: string }>();
  const { data, me, server, saveClinicalForm } = useStore();
  const { patient, wound } = useLookups();
  const session = kind === 'session' ? data.sessions.find((s) => s.sessionId === id) : undefined;
  const context = session ? sessionContext(data, session) : undefined;
  const w = wound(kind === 'session' ? session?.woundId : kind === 'patient' ? undefined : id);
  const p = patient(kind === 'patient' ? id : kind === 'session' ? context?.patientId : w?.patientId);
  const canManage = useCanManage(p);
  const target = { kind, patientId: p?.id ?? '', ...(w ? { woundId: w.id } : {}), ...(session ? { sessionId: session.sessionId } : {}) };
  const saved = latestForm(data, target);
  const [answers, setAnswers] = useState<Answers>(saved?.answers ?? {});
  const [initial] = useState(() => JSON.stringify(saved?.answers ?? {}));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const allowLeave = useDiscardGuard(JSON.stringify(answers) !== initial);
  if (!TITLE[kind] || !p || (kind !== 'patient' && kind !== 'session' && !w)) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage || p.archivedAt || server) return <NoAccess />;

  const questions = kind === 'patient' ? patientQuestions() : kind === 'wound' ? woundQuestions(w!) : kind === 'outcome' ? outcomeQuestions() : sessionQuestions(session!, context!.hasEarlier);
  const found = problemsOf(questions, answers, todayIso());
  const problems = tried ? found : {};
  const left = Object.keys(problems).length;
  const save = async () => {
    if (lock.current) return;
    setTried(true);
    if (Object.keys(found).length) { scroll.current?.scrollTo({ y: 0, animated: true }); return; }
    lock.current = true; setBusy(true);
    try { await saveClinicalForm({ ...target, answers }); allowLeave(); success(SAVED[kind]); router.back(); }
    catch (e) { lock.current = false; notify('Chưa lưu được', e instanceof Error ? e.message : undefined, save); }
    finally { setBusy(false); }
  };
  return <Screen scrollRef={scroll} header={<Header back title={TITLE[kind]} rightInline
    context={<Text style={{ textAlign: 'center', color: C.textSoft, fontSize: T.caption }}>{[session ? fmtDateTime(session.start) : null, w ? doctorWoundName(w, data) : null, patientTitle(p)].filter(Boolean).join(' · ')}</Text>} />}
    footer={<View style={{ gap: 8 }}>
      {left ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{`Còn ${left} câu cần trả lời.`}</Text> : null}
      <Button label="Lưu" icon="save-outline" loading={busy} onPress={() => void save()} />
    </View>}>
    <QuestionList questions={questions} answers={answers} onChange={setAnswers} problems={problems} />
    {kind === 'wound' && !w!.cause ? <View><Muted>Chưa ghi nguyên nhân nên chưa có câu theo loại vết.</Muted>
      <TextLink label="Ghi nguyên nhân" onPress={() => router.push({ pathname: '/wound-cause/[id]', params: { id: w!.id } })} /></View> : null}
    {saved ? <Muted>{`Lưu gần nhất ${fmtDateTime(saved.at)}`}</Muted> : null}
  </Screen>;
}
