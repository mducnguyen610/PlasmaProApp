import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { View } from 'react-native';

import { AssessmentReview, AssessmentStep, previousOf, useAssessmentWizard } from '@/components/assessment/AssessmentForm';
import { ReferencePhoto } from '@/components/assessment/ReferencePhoto';
import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Choices, Disclosure, Header, Muted, Notice, Screen, SectionHeader, TextLink, WoundPhoto } from '@/components/ui';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { VERIFICATION_LABEL } from '@/lib/captureRecord';
import { ASSESSMENT_FIELD_LABEL, assessmentProblems, causeText, toLabels, type AssessmentDraft, type AssessmentField } from '@/lib/clinicalCatalog';
import { confirm } from '@/lib/dialog';
import { draftOf, prefillFrom, type Prefill } from '@/lib/evaluationDraft';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { C, T } from '@/theme';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 9, 12.3): đánh giá mới cho vết thương có sẵn, chỉ bằng lựa chọn cố định (clinicalCatalog).
 * Bỏ các ô chữ tự do của biểu mẫu cũ (đặc điểm, triệu chứng, hướng dẫn). Đánh giá cũ vẫn đọc được ở lịch sử.
 * Vị trí và nguyên nhân lấy từ hồ sơ vết thương, không nhập lại. Có thể gắn một ảnh của chính vết này làm ảnh tham chiếu.
 */
export default function Evaluate() {
  const { woundId, imageId } = useLocalSearchParams<{ woundId: string; imageId?: string; nhap?: string }>();
  const { data, me, saveEvaluationDraft, finalizeEvaluationDraft, discardEvaluationDraft } = useStore();
  const { wound, patient, imagesOf } = useLookups();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canManage = useCanManage(p);
  const images = w ? [...imagesOf(w.id)].reverse() : [];
  // 08/12/2026 (phiếu nháp): mở lại nháp của chính bác sĩ cho vết này nếu có; không có thì điền sẵn từ phiếu đã xác nhận gần nhất.
  // Khởi tạo một lần (useState initializer), nên dữ liệu đổi về sau không ghi đè phần bác sĩ đã sửa.
  const [init] = useState(() => {
    const saved = draftOf(data, woundId, me?.id);
    if (saved) return { draftId: saved.id as string | null, draft: saved.draft, prefill: saved.prefill, imageId: saved.imageId ?? '', savedAt: saved.updatedAt as string | null };
    const pf = prefillFrom(data.evaluations, woundId);
    return { draftId: null, draft: pf?.draft ?? {}, prefill: pf?.prefill ?? null, imageId: '', savedAt: null };
  });
  const [img, setImg] = useState<string>(imageId && images.some((i) => i.id === imageId) ? imageId : init.imageId);
  const [draft, setDraftState] = useState<AssessmentDraft>(init.draft);
  const [prefill, setPrefill] = useState<Prefill | null>(init.prefill);
  const [draftId, setDraftId] = useState<string | null>(init.draftId);
  const [savedAt, setSavedAt] = useState<string | null>(init.savedAt);
  const [savedSnap, setSavedSnap] = useState<string>(init.draftId ? JSON.stringify([init.draft, init.imageId]) : JSON.stringify([init.draft, '']));
  // Trường bác sĩ sửa thì không còn là phần điền sẵn: bỏ ghi chú "Từ lần khám ngày …" của trường đó.
  const setDraft = (v: AssessmentDraft) => {
    setDraftState(v);
    if (prefill) {
      const changed = prefill.fields.filter((f) => JSON.stringify(v[f]) !== JSON.stringify(draft[f]));
      if (changed.length) setPrefill({ ...prefill, fields: prefill.fields.filter((f) => !changed.includes(f)) });
    }
  };
  const [imgOpen, setImgOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const lock = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const dirty = JSON.stringify([draft, img]) !== savedSnap;
  const allowLeave = useDiscardGuard(dirty && !done);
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

  const prefillNote = (f: AssessmentField) => prefill?.fields.includes(f) ? `Từ lần khám ngày ${fmtDate(prefill.fromDate)}` : undefined;
  const clearPrefill = () => {
    if (!prefill) return;
    const next = { ...draft };
    for (const f of prefill.fields) delete (next as Record<string, unknown>)[f];
    setDraftState(next); setPrefill({ ...prefill, fields: [] });
  };
  /** Lưu nháp: cho phép thiếu trường. Trả về mã nháp (dùng cho Hoàn tất). */
  const storeDraft = async () => {
    const id = await saveEvaluationDraft({ woundId: w.id, draft, imageId: img || null, prefill });
    setDraftId(id); setSavedAt(new Date().toISOString()); setSavedSnap(JSON.stringify([draft, img]));
    return id;
  };
  const saveDraftOnly = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await storeDraft(); } catch (e) { setError(e instanceof Error ? e.message : 'Chưa lưu được nháp.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const dropDraft = () => {
    if (!draftId) { allowLeave(); router.back(); return; }
    confirm('Bỏ phiếu nháp?', `Phiếu nháp của ${w.code} sẽ bị xóa. Không hoàn tác được.`, async () => {
      try { await discardEvaluationDraft(draftId); setDone(true); allowLeave(); router.back(); }
      catch (e) { setError(e instanceof Error ? e.message : 'Chưa bỏ được nháp.'); }
    }, 'Bỏ nháp', 'Giữ nháp');
  };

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
      // Hoàn tất: ghi nháp trước (để lỗi ở bước sau vẫn còn nháp), rồi tạo đúng một phiếu chính thức với mã cấp sẵn của nháp.
      const id = await storeDraft();
      await finalizeEvaluationDraft(id, { labels: toLabels(draft, today, { hasPrevious }), ...(img ? { imageId: img } : {}) });
      setDone(true); allowLeave();
      router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
    } catch (e) { setError(`${e instanceof Error ? e.message : 'Chưa lưu được.'} Nháp vẫn được giữ.`); lock.current = false; }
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
            <Button label="Hoàn tất" icon="checkmark-done-outline" loading={busy} onPress={() => void save()} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Quay lại" icon="chevron-back" variant="secondary" disabled={busy} onPress={backFromReview} style={{ flex: 1 }} />
              <Button label="Lưu nháp" icon="document-outline" variant="secondary" disabled={busy} onPress={() => void saveDraftOnly()} style={{ flex: 1 }} />
            </View>
          </View>
          : <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Quay lại" icon="chevron-back" variant="secondary" onPress={onBack} style={{ flexShrink: 0 }} />
            <Button label={wizard.fromReview ? 'Xong, về Xem lại' : 'Tiếp'} icon="chevron-forward" onPress={onNext} style={{ flex: 1 }} />
          </View>}
        {!wizard.isReview ? <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center' }}>
          <TextLink label="Lưu nháp" onPress={() => void saveDraftOnly()} accessibilityLabel="Lưu nháp phiếu đánh giá" />
          {draftId ? <TextLink label="Bỏ nháp" tone={C.red} onPress={dropDraft} accessibilityLabel="Bỏ phiếu nháp" /> : null}
        </View> : null}
      </View>}>
      {/* 02/12/2026 (đánh giá từng bước): mỗi màn một tiêu chí (AssessmentStep), sau tiêu chí 11 là màn Xem lại.
          Thanh ngữ cảnh luôn hiện. Nguyên nhân và ảnh tham chiếu (imageId) không phải tiêu chí lâm sàng nên đặt ở màn Xem lại. */}
      <ClinicalContext patient={p} wound={w} />
      {/* 08/12/2026: trạng thái nháp và phần điền sẵn. Nháp không tính là lần khám cho tới khi bấm Hoàn tất. */}
      {draftId ? <View testID="trang-thai-nhap"><Notice tone="blue" icon="document-outline">
        {`Phiếu nháp${savedAt ? `, lưu lúc ${fmtDateTime(savedAt)}` : ''}${dirty ? ' · có thay đổi chưa lưu' : ''}. Chưa tính là lần khám cho tới khi bấm Hoàn tất.`}
      </Notice></View> : null}
      {prefill && prefill.fields.length && wizard.index === 0 && !wizard.isReview ? <Card testID="dien-san" style={{ gap: 6 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>{`Điền sẵn từ lần khám ngày ${fmtDate(prefill.fromDate)}`}</Text>
        <Muted>{`${prefill.fields.map((f) => ASSESSMENT_FIELD_LABEL[f]).join(', ')}. Sửa được ở từng mục. Điểm revPWAT, ảnh, số đo, ngày khám luôn của lần này.`}</Muted>
        <TextLink label="Xóa phần điền sẵn" onPress={clearPrefill} />
      </Card> : null}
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
      </> : <AssessmentStep wizard={wizard} value={draft} onChange={setDraft} hasPrevious={hasPrevious} previous={previousOf(prev)} photo={photo} measurement={measurement} prefillNote={prefillNote} />}
    </Screen>
  );
}
