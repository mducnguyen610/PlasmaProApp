/**
 * Câu hỏi một lần của bệnh nhân (kind=patient), của vết (wound), kết cục (outcome) và sau phiên (session).
 * Mở lại để sửa thì hiện câu trả lời đang có; mỗi lần lưu thêm một bản ghi, bản cũ giữ trong dữ liệu.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { type ScrollViewInstance, View } from 'react-native';

import { QuestionList } from '@/components/assessment/QuestionList';
import { NoAccess, useCanManage } from '@/components/roles/Guard';
import { Text } from '@/components/base/Text';
import { Button, Header, Muted, Screen, TextLink } from '@/components/base/ui';
import { useDiscardGuard } from '@/components/base/useDiscardGuard';
import {
  FACTORS,
  latestForm,
  problemsOf,
  questionsFor,
  sessionContext,
  type Answers,
  type FormKind,
} from '@/lib/assessment/clinicalQuestions';
import { notify, success } from '@/lib/dialog';
import { fmtDateTime } from '@/lib/format';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { C, space } from '@/theme';

const TITLE: Record<FormKind, string> = {
  patient: FACTORS,
  wound: 'Phân loại vết',
  outcome: 'Kết cục',
  session: 'Sau phiên plasma',
};
const SAVED: Record<FormKind, string> = {
  patient: 'Đã lưu bệnh nền và thuốc',
  wound: 'Đã lưu phân loại vết',
  outcome: 'Đã lưu kết cục',
  session: 'Đã lưu ghi nhận sau phiên',
};

export default function ClinicalFormScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: FormKind; id: string }>();
  const { data, me, saveClinicalForm } = useStore();
  const { patient, wound } = useLookups();
  const session = kind === 'session' ? data.sessions.find((s) => s.sessionId === id) : undefined;
  const context = session ? sessionContext(data, session) : undefined;
  const w = wound(kind === 'session' ? session?.woundId : kind === 'patient' ? undefined : id);
  const p = patient(kind === 'patient' ? id : kind === 'session' ? context?.patientId : w?.patientId);
  const canManage = useCanManage(p);
  const target = {
    kind,
    patientId: p?.id ?? '',
    ...(w ? { woundId: w.id } : {}),
    ...(session ? { sessionId: session.sessionId } : {}),
  };
  const saved = latestForm(data, target);
  const [answers, setAnswers] = useState<Answers>(saved?.answers ?? {});
  const [initial] = useState(() => JSON.stringify(saved?.answers ?? {}));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const allowLeave = useDiscardGuard(JSON.stringify(answers) !== initial);
  if (!TITLE[kind] || !p || (kind !== 'patient' && kind !== 'session' && !w)) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage || p.archivedAt) return <NoAccess />;

  const questions = questionsFor(kind, { cause: w?.cause, session, hasEarlier: context?.hasEarlier });
  const found = problemsOf(questions, answers, todayIso());
  const problems = tried ? found : {};
  const left = Object.keys(problems).length;
  const save = async () => {
    if (lock.current) return;
    setTried(true);
    if (Object.keys(found).length) {
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      await saveClinicalForm({ ...target, answers });
      allowLeave();
      success(SAVED[kind]);
      router.back();
    } catch (e) {
      lock.current = false;
      notify('Chưa lưu được', e instanceof Error ? e.message : undefined, save);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen
      scrollRef={scroll}
      header={
        <Header
          back
          title={TITLE[kind]}
          rightInline
          identity={{
            patient: p,
            location:
              [w ? doctorWoundName(w, data) : null, session ? fmtDateTime(session.start) : null]
                .filter(Boolean)
                .join(' · ') || undefined,
          }}
        />
      }
      footer={
        <View style={{ gap: space.s }}>
          {left ? (
            <Text
              accessibilityRole="alert"
              style={{ color: C.red, fontWeight: '600' }}
            >{`Còn ${left} câu cần trả lời.`}</Text>
          ) : null}
          <Button label="Lưu" icon="save-outline" loading={busy} onPress={() => void save()} />
        </View>
      }
    >
      <QuestionList questions={questions} answers={answers} onChange={setAnswers} problems={problems} />
      {kind === 'wound' && !w!.cause ? (
        <View>
          <Muted>
            {w!.group
              ? `Hồ sơ ghi nhóm “${w!.group}”. Xác nhận nguyên nhân để có câu hỏi theo loại vết.`
              : 'Chưa ghi nguyên nhân nên chưa có câu theo loại vết.'}
          </Muted>
          <TextLink
            label={w!.group ? 'Xác nhận nguyên nhân' : 'Ghi nguyên nhân'}
            onPress={() => router.push({ pathname: '/wound-cause/[id]', params: { id: w!.id } })}
          />
        </View>
      ) : null}
      {saved ? <Muted>{`Lưu gần nhất ${fmtDateTime(saved.at)}`}</Muted> : null}
    </Screen>
  );
}
