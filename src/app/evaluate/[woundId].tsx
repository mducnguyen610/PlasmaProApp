import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { View } from 'react-native';

import { AssessmentReview, AssessmentStep, previousOf, useAssessmentWizard } from '@/components/assessment/AssessmentForm';
import { ReferencePhoto } from '@/components/assessment/ReferencePhoto';
import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Choices, Disclosure, Header, Muted, Screen, SectionHeader, TextLink, WoundPhoto } from '@/components/ui';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { VERIFICATION_LABEL } from '@/lib/captureRecord';
import { assessmentProblems, causeText, toLabels, type AssessmentDraft } from '@/lib/clinicalCatalog';
import { fmtDate } from '@/lib/format';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { C, T } from '@/theme';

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
  const [imgOpen, setImgOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const lock = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const allowLeave = useDiscardGuard(Object.keys(draft).length > 0 && !done);
  const prev = w ? data.evaluations.filter((e) => e.woundId === w.id).sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date))[0] : undefined;
  const hasPrevious = !!prev;
  // 02/12/2026 (đánh giá từng bước): cùng wizard với Bước 6 của quy trình chụp; màn này có màn Xem lại riêng trước khi lưu.
  const wizard = useAssessmentWizard({ value: draft, hasPrevious, withReview: true });
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [wizard.index]);
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage) return <NoAccess />;
  const today = todayIso();
  const chosen = images.find((i) => i.id === img);
  // 02/12/2026 (revPWAT): số đo của ảnh tham chiếu đã chọn, chỉ để tham khảo ở tiêu chí Kích thước; không có ảnh thì không có số đo.
  const measurement = chosen ? {
    referenceAreaCm2: chosen.verification ? chosen.verification.referenceAreaCm2 : chosen.areaCm2,
    referenceMethod: chosen.verification ? chosen.verification.referenceMethod : chosen.areaCm2 !== null ? chosen.measureMethod ?? null : null,
    aiAreaCm2: chosen.capture?.automaticMeasurement.areaCm2 ?? null,
  } : undefined;
  const imagePicker = <Disclosure icon="image-outline" title={chosen ? 'Đổi ảnh tham chiếu' : 'Chọn ảnh tham chiếu'} summary={`${images.length} ảnh của vết thương`}
    open={imgOpen} onToggle={setImgOpen}>
    <View style={{ paddingBottom: 10 }}>
      <Choices value={img} onChange={setImg} options={[{ value: '', label: 'Không gắn ảnh' }, ...images.slice(0, 8).map((i) => ({ value: i.id, label: `${i.id} · ${fmtDate(i.captureDate)}` }))]} />
    </View>
  </Disclosure>;
  // Chọn hoặc đổi ảnh ngay ở tiêu chí đầu (liên kết nhỏ cạnh chú thích ảnh); không tự gắn ảnh mới nhất.
  const photo = <View style={{ gap: 6 }}>
    <ReferencePhoto image={chosen} caption={chosen ? `Ảnh tham chiếu ${chosen.id} · ${fmtDate(chosen.captureDate)}` : undefined}
      action={wizard.index === 0 && images.length ? <TextLink label={imgOpen ? 'Đóng' : chosen ? 'Đổi ảnh' : 'Chọn ảnh'} onPress={() => setImgOpen(!imgOpen)} /> : undefined} />
    {wizard.index === 0 && imgOpen ? <Card style={{ paddingVertical: 10 }} testID="chon-anh-tham-chieu">
      <Choices value={img} onChange={(v) => { setImg(v); setImgOpen(false); }} options={[{ value: '', label: 'Không gắn ảnh' }, ...images.slice(0, 8).map((i) => ({ value: i.id, label: `${i.id} · ${fmtDate(i.captureDate)}` }))]} />
    </Card> : null}
  </View>;

  const save = async () => {
    if (lock.current) return;
    const problems = assessmentProblems(draft, today, { hasPrevious });
    if (problems.length) {
      // Còn thiếu: mở đúng tiêu chí đầu tiên còn lỗi; các giá trị đã chọn giữ nguyên.
      wizard.showFirstProblem();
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

  const onNext = () => {
    const r = wizard.next();
    setError(r === 'blocked' ? 'Chọn mục này trước khi sang bước sau.' : '');
  };
  const onBack = () => { setError(''); if (!wizard.back()) router.back(); };
  const backFromReview = () => { setError(''); wizard.start('last'); };

  return (
    <Screen scrollRef={scrollRef} header={<Header back title="Đánh giá vết thương" />}
      footer={<View style={{ gap: 8 }}>
        {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
        {wizard.isReview
          ? <View style={{ gap: 10 }}>
            <Button label="Lưu đánh giá" icon="save-outline" loading={busy} onPress={() => void save()} />
            <Button label="Quay lại" icon="chevron-back" variant="secondary" disabled={busy} onPress={backFromReview} />
          </View>
          : <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Quay lại" icon="chevron-back" variant="secondary" onPress={onBack} style={{ flexShrink: 0 }} />
            <Button label={wizard.fromReview ? 'Xong, về Xem lại' : 'Tiếp'} icon="chevron-forward" onPress={onNext} style={{ flex: 1 }} />
          </View>}
      </View>}>
      {/* 02/12/2026 (đánh giá từng bước): mỗi màn một tiêu chí (AssessmentStep), sau tiêu chí 11 là màn Xem lại.
          Thanh ngữ cảnh luôn hiện. Nguyên nhân và ảnh tham chiếu (imageId) không phải tiêu chí lâm sàng nên đặt ở màn Xem lại. */}
      <ClinicalContext patient={p} wound={w} />
      {wizard.isReview ? <>
        <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleL, fontWeight: '700' }}>Xem lại đánh giá</Text>
        {/* 02/12/2026: ảnh tham chiếu hiện ngay trên kết quả sẽ lưu (nếu có); đổi ảnh trong mục thu gọn bên dưới. */}
        <Card testID="anh-tham-chieu-xem-lai" style={{ gap: 8 }}>
          <SectionHeader icon="image-outline">Ảnh tham chiếu</SectionHeader>
          {chosen ? <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <WoundPhoto image={chosen} style={{ width: 120, height: 90, borderRadius: 10 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: C.text, fontWeight: '700' }}>{`${chosen.id} · ${fmtDate(chosen.captureDate)}`}</Text>
              <Muted>{chosen.verification ? VERIFICATION_LABEL[chosen.verification.status] : 'Chưa kiểm chứng'}</Muted>
            </View>
          </View> : <Muted>Không gắn ảnh tham chiếu.</Muted>}
          {imagePicker}
        </Card>
        <AssessmentReview value={draft} onEdit={(f) => { setError(''); wizard.edit(f); }} />
        <Muted>{`Nguyên nhân: ${causeText(w.cause)}`}</Muted>
      </> : <AssessmentStep wizard={wizard} value={draft} onChange={setDraft} hasPrevious={hasPrevious} previous={previousOf(prev)} photo={photo} measurement={measurement} />}
    </Screen>
  );
}
