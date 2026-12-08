import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { ResultRow, UnusedGroup } from '@/components/assessment/DeptTemplate';
import { useDept } from '@/components/assessment/useDept';
import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, Muted, Screen } from '@/components/ui';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { assessedCount, customProblems, openForm, type ItemResult } from '@/lib/deptTemplate';
import { useLookups, useStore } from '@/lib/store';
import { C, T } from '@/theme';

/**
 * 08/12/2026: phiếu đánh giá theo mẫu của khoa. Hiện tên mẫu, mã bệnh nhân, mã vết thương. Chỉ tiêu chí đã chọn trong mẫu có ô kết quả;
 * các tiêu chí còn lại nằm trong nhóm thu gọn "Tiêu chí chưa sử dụng (n)", chỉ có tên chữ xám.
 * Phiếu chụp lại phiên bản mẫu lúc mở (useState khởi tạo một lần): mẫu được sửa trong lúc nhập thì phiếu này vẫn giữ phiên bản đã mở.
 * "Lưu đánh giá" chỉ lưu kết quả của lần khám này; muốn thêm, bỏ tiêu chí cho cả khoa thì vào Mẫu của khoa, Chỉnh sửa.
 */
export default function DeptAssess() {
  const { woundId, templateId } = useLocalSearchParams<{ woundId: string; templateId: string }>();
  const { me, data, addCustomEvaluation } = useStore();
  const { wound, patient } = useLookups();
  const dept = useDept();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canManage = useCanManage(p);
  const tpl = dept.templates.find((t) => t.id === templateId);
  const [form, setForm] = useState(() => (tpl ? openForm(tpl, data.deptCriteria ?? []) : null));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const lock = useRef(false);
  const allowLeave = useDiscardGuard(!!form && assessedCount(form) > 0 && !done);
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage || !dept.canUse) return <NoAccess />;
  if (!form) return <NoAccess notFound />;
  const setResult = (id: string, r: ItemResult) => { setError(''); setForm({ ...form, results: { ...form.results, [id]: r } }); };
  const save = async () => {
    if (lock.current) return;
    const problems = customProblems({ ...form, recordedBy: '', recordedAt: '' }, dept.catalog);
    if (problems.length) { setError(problems.join(' ')); return; }
    lock.current = true; setBusy(true); setError('');
    try {
      const id = await addCustomEvaluation({ woundId: w.id, custom: form });
      setDone(true); allowLeave();
      router.replace({ pathname: '/evaluations/[id]', params: { id } });
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa lưu được.'); lock.current = false; }
    finally { setBusy(false); }
  };
  const newer = tpl && tpl.version !== form.templateVersion;
  return (
    <Screen header={<Header back title="Đánh giá mới" subtitle={`${p.code} · ${w.code}`} />}
      footer={<View style={{ gap: 8 }}>
        {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
        <Button label="Lưu đánh giá" icon="save-outline" loading={busy} onPress={() => void save()} />
      </View>}>
      <ClinicalContext patient={p} wound={w} />
      <Card testID="phieu-mau-khoa" style={{ gap: 0 }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{form.templateName}</Text>
        <Muted>{`${dept.name} · phiên bản ${form.templateVersion} · đã ghi ${assessedCount(form)}/${form.applied.length} tiêu chí`}</Muted>
        {newer ? <Muted>{`Mẫu vừa được cập nhật lên phiên bản ${tpl!.version}; phiếu này giữ phiên bản ${form.templateVersion} đã mở.`}</Muted> : null}
        <View style={{ height: 6 }} />
        {form.applied.map((a, i) => {
          const c = dept.catalog.find((x) => x.id === a.id);
          return c ? <ResultRow key={a.id} first={i === 0} criterion={c} value={form.results[a.id] ?? { state: 'not_assessed' }} onChange={(r) => setResult(a.id, r)} /> : null;
        })}
      </Card>
      <UnusedGroup names={form.notInTemplate.map((n) => n.label)} />
      <Muted>Kết quả lưu theo từng mục, không cộng thành tổng điểm. Muốn thêm hoặc bỏ tiêu chí cho cả khoa: Mẫu của khoa, Chỉnh sửa.</Muted>
    </Screen>
  );
}
