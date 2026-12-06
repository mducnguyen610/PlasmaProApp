import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { AssessmentForm, groupOfField, previousOf, type AssessmentGroup } from '@/components/assessment/AssessmentForm';
import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Choices, Disclosure, Header, Muted, Screen } from '@/components/ui';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { VERIFICATION_LABEL } from '@/lib/captureRecord';
import { assessmentProblems, causeText, toLabels, type AssessmentDraft, type AssessmentField } from '@/lib/clinicalCatalog';
import { fmtDate } from '@/lib/format';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { C } from '@/theme';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 9, 12.3): đánh giá mới cho vết thương có sẵn, chỉ bằng lựa chọn cố định (clinicalCatalog).
 * Bỏ các ô chữ tự do của biểu mẫu cũ (đặc điểm, triệu chứng, hướng dẫn). Đánh giá cũ vẫn đọc được ở lịch sử.
 * Vị trí và nguyên nhân lấy từ hồ sơ vết thương, không nhập lại. Có thể gắn một ảnh của chính vết này làm ảnh tham chiếu.
 */
export default function Evaluate() {
  const { woundId, imageId } = useLocalSearchParams<{ woundId: string; imageId?: string }>();
  const { data, me, addLabeledEvaluation } = useStore();
  const { wound, patient, imagesOf } = useLookups();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canManage = useCanManage(p);
  const images = w ? [...imagesOf(w.id)].reverse() : [];
  const [img, setImg] = useState<string>(imageId && images.some((i) => i.id === imageId) ? imageId : '');
  const [draft, setDraft] = useState<AssessmentDraft>({});
  const [errors, setErrors] = useState<Partial<Record<AssessmentField, string>>>({});
  const [openGroup, setOpenGroup] = useState<AssessmentGroup | null>('status');
  const [imgOpen, setImgOpen] = useState(!!imageId);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const lock = useRef(false);
  const allowLeave = useDiscardGuard(Object.keys(draft).length > 0 && !done);
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage) return <NoAccess />;
  const prev = data.evaluations.filter((e) => e.woundId === w.id).sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date))[0];
  const hasPrevious = !!prev;
  const today = todayIso();
  const chosen = images.find((i) => i.id === img);

  const save = async () => {
    if (lock.current) return;
    const problems = assessmentProblems(draft, today, { hasPrevious });
    if (problems.length) {
      setErrors(Object.fromEntries(problems.map((x) => [x.field, x.message])));
      setOpenGroup(groupOfField(problems[0].field) ?? null);
      setError(`Còn ${problems.length} mục cần chọn.`);
      return;
    }
    lock.current = true; setBusy(true); setError('');
    try {
      await addLabeledEvaluation({ woundId: w.id, ...(img ? { imageId: img } : {}), labels: toLabels(draft, today, { hasPrevious }) });
      setDone(true); allowLeave();
      router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa lưu được.'); lock.current = false; }
    finally { setBusy(false); }
  };

  return (
    <Screen header={<Header back title="Đánh giá mới" />}
      footer={<View style={{ gap: 8 }}>
        {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
        <Button label="Lưu đánh giá" icon="save-outline" loading={busy} onPress={() => void save()} />
      </View>}>
      {/* 02/12/2026 (tối ưu 22 màn, màn 17): vị trí đã ở thanh ngữ cảnh nên bỏ thẻ "Theo hồ sơ vết thương"; nguyên nhân thành một dòng phụ.
          Ảnh tham chiếu thu gọn (mặc định "Không gắn ảnh"), mở khi cần gắn. Biểu mẫu là cùng AssessmentForm với Bước 6 của quy trình chụp. */}
      <ClinicalContext patient={p} wound={w} />
      <Muted>{`Nguyên nhân: ${causeText(w.cause)}`}</Muted>
      <Card style={{ paddingVertical: 4 }}>
        <Disclosure icon="image-outline" title="Ảnh tham chiếu" summary={chosen ? `${chosen.id} · ${fmtDate(chosen.captureDate)} · ${chosen.verification ? VERIFICATION_LABEL[chosen.verification.status].toLowerCase() : 'chưa kiểm chứng'}` : 'Không gắn ảnh'}
          open={imgOpen} onToggle={setImgOpen}>
          <View style={{ paddingBottom: 10 }}>
            <Choices value={img} onChange={setImg} options={[{ value: '', label: 'Không gắn ảnh' }, ...images.slice(0, 8).map((i) => ({ value: i.id, label: `${i.id} · ${fmtDate(i.captureDate)}` }))]} />
          </View>
        </Disclosure>
      </Card>
      <AssessmentForm value={draft} onChange={setDraft} errors={errors} hasPrevious={hasPrevious} previous={previousOf(prev)} open={openGroup} onOpenChange={setOpenGroup} />
    </Screen>
  );
}
