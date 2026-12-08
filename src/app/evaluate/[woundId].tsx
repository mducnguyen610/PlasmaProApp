import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { fieldTitle, PreviousCard, previousOf } from '@/components/assessment/AssessmentForm';
import { AssessmentSheetForm } from '@/components/assessment/AssessmentSheetForm';
import { ReferencePhoto } from '@/components/assessment/ReferencePhoto';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Choices, Header, Muted, Screen, TextLink } from '@/components/ui';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { assessmentProblems, causeText, toLabels, type AssessmentDraft, type AssessmentField } from '@/lib/clinicalCatalog';
import { confirm } from '@/lib/dialog';
import { draftOf, prefillFrom, type Prefill } from '@/lib/evaluationDraft';
import { fmtDate, fmtShortAt } from '@/lib/format';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { visitTime } from '@/lib/visits';
import { woundShortName } from '@/lib/woundLocation';
import { C, numeric, radius, T } from '@/theme';

/**
 * 08/12/2026 (chỉnh UI ba nhóm): màn "Điền phiếu", trả lời "Cần ghi nhận gì cho vết này trong lượt khám này?".
 * - Đầu phiếu: vị trí, mã vết, lượt khám (mã, ngày, giờ) và mẫu đang dùng; ảnh liên quan thu nhỏ, chạm để phóng to.
 * - Các tiêu chí nhóm theo PWAT, lâm sàng bổ sung, kế hoạch theo dõi trên cùng một màn: mỗi dòng ghi tên và giá trị đã chọn
 *   ("Chọn mức" khi chưa chọn); chạm dòng mở bảng chọn với đủ mô tả, "Lần trước", hướng dẫn chấm (cùng thân tiêu chí với wizard cũ).
 * - Chân màn: "Lưu nháp" và "Hoàn tất đánh giá". Mở lại nháp khôi phục đúng dữ liệu, mẫu, vết, lượt và ảnh.
 * Cách tính tổng revPWAT giữ nguyên (chỉ khi đủ 8 tiêu chí); không tự suy nhãn nặng nhẹ. Vị trí, nguyên nhân lấy từ hồ sơ vết.
 */
export default function Evaluate() {
  const { woundId, imageId, visitId } = useLocalSearchParams<{ woundId: string; imageId?: string; nhap?: string; visitId?: string }>();
  const { data, me, saveEvaluationDraft, finalizeEvaluationDraft, discardEvaluationDraft } = useStore();
  const { wound, patient, imagesOf } = useLookups();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canManage = useCanManage(p);
  const images = w ? [...imagesOf(w.id)].reverse() : [];
  // Mở lại nháp của chính bác sĩ cho vết này nếu có; không có thì điền sẵn từ phiếu đã xác nhận gần nhất.
  const [init] = useState(() => {
    const saved = draftOf(data, woundId, me?.id);
    if (saved) return { draftId: saved.id as string | null, draft: saved.draft, prefill: saved.prefill, imageId: saved.imageId ?? '', visitId: saved.visitId ?? '', savedAt: saved.updatedAt as string | null };
    const pf = prefillFrom(data.evaluations, woundId);
    return { draftId: null, draft: pf?.draft ?? {}, prefill: pf?.prefill ?? null, imageId: '', visitId: '', savedAt: null };
  });
  const [img, setImg] = useState<string>(imageId && images.some((i) => i.id === imageId) ? imageId : init.imageId);
  // Lượt của phiếu: nháp đã lưu, rồi lượt truyền vào, rồi lượt của ảnh đã chọn.
  const chosenImg = images.find((i) => i.id === img);
  const visit = (data.visits ?? []).find((v) => v.id === (init.visitId || visitId || chosenImg?.visitId));
  const [draft, setDraftState] = useState<AssessmentDraft>(init.draft);
  const [prefill, setPrefill] = useState<Prefill | null>(init.prefill);
  const [draftId, setDraftId] = useState<string | null>(init.draftId);
  const [savedAt, setSavedAt] = useState<string | null>(init.savedAt);
  const [savedSnap, setSavedSnap] = useState<string>(JSON.stringify([init.draft, init.imageId]));
  const [pickImage, setPickImage] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const setDraft = (v: AssessmentDraft) => {
    setDraftState(v);
    if (prefill) {
      const changed = prefill.fields.filter((f) => JSON.stringify(v[f]) !== JSON.stringify(draft[f]));
      if (changed.length) setPrefill({ ...prefill, fields: prefill.fields.filter((f) => !changed.includes(f)) });
    }
  };
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const lock = useRef(false);
  const dirty = JSON.stringify([draft, img]) !== savedSnap;
  const allowLeave = useDiscardGuard(dirty && !done);
  const prev = w ? data.evaluations.filter((e) => e.woundId === w.id).sort((a, b) => (b.evaluatedAt ?? b.date).localeCompare(a.evaluatedAt ?? a.date))[0] : undefined;
  const hasPrevious = !!prev;
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage) return <NoAccess />;
  const today = todayIso();
  const problems = assessmentProblems(draft, today, { hasPrevious });
  const measurement = chosenImg ? {
    referenceAreaCm2: chosenImg.verification ? chosenImg.verification.referenceAreaCm2 : chosenImg.areaCm2,
    referenceMethod: chosenImg.verification ? chosenImg.verification.referenceMethod : chosenImg.areaCm2 !== null ? chosenImg.measureMethod ?? null : null,
    aiAreaCm2: chosenImg.capture?.automaticMeasurement.areaCm2 ?? null,
  } : undefined;
  const prefillNote = (f: AssessmentField) => prefill?.fields.includes(f) ? `Từ lần khám ngày ${fmtDate(prefill.fromDate)}` : undefined;
  const clearPrefill = () => {
    if (!prefill) return;
    const next = { ...draft };
    for (const f of prefill.fields) delete (next as Record<string, unknown>)[f];
    setDraftState(next); setPrefill({ ...prefill, fields: [] });
  };
  const storeDraft = async () => {
    const id = await saveEvaluationDraft({ woundId: w.id, draft, imageId: img || null, visitId: visit?.id ?? null, prefill });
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
    confirm('Bỏ phiếu nháp?', `Phiếu đánh giá nháp của ${w.code} sẽ bị xóa. Không hoàn tác được.`, async () => {
      try { await discardEvaluationDraft(draftId); setDone(true); allowLeave(); router.back(); }
      catch (e) { setError(e instanceof Error ? e.message : 'Chưa bỏ được nháp.'); }
    }, 'Bỏ nháp', 'Giữ nháp');
  };
  const save = async () => {
    if (lock.current) return;
    if (problems.length) {
      // Còn thiếu: tô đỏ các dòng còn thiếu, giữ nguyên giá trị đã chọn.
      setShowProblems(true);
      setError(`Còn ${problems.length} mục cần chọn: ${problems.slice(0, 3).map((x) => fieldTitle(x.field)).join(', ')}${problems.length > 3 ? '…' : ''}.`);
      return;
    }
    lock.current = true; setBusy(true); setError('');
    try {
      // Ghi nháp trước (lỗi ở bước sau vẫn còn nháp), rồi tạo đúng một phiếu chính thức với mã cấp sẵn của nháp.
      const id = await storeDraft();
      await finalizeEvaluationDraft(id, { labels: toLabels(draft, today, { hasPrevious }), ...(img ? { imageId: img } : {}) });
      setDone(true); allowLeave();
      router.replace({ pathname: '/wound-assessments/[woundId]', params: { woundId: w.id } });
    } catch (e) { setError(`${e instanceof Error ? e.message : 'Chưa lưu được.'} Nháp vẫn được giữ.`); lock.current = false; }
    finally { setBusy(false); }
  };
  const vday = visit ? new Date(Date.parse(visit.startedAt) + 7 * 3600e3).toISOString().slice(0, 10) : today;
  const whenText = visit ? `${visit.code} · ${fmtDate(vday).slice(0, 5)} · ${visitTime(visit.startedAt)}` : `Chưa gắn lượt khám · ${fmtDate(today)}`;

  return (
    <Screen header={<Header back title="Điền phiếu" subtitle={`${woundShortName(w)} · ${w.code}`} />}
      footer={<View style={{ gap: 8 }}>
        {error ? <Text accessibilityRole="alert" testID="loi-phieu" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Lưu nháp" variant="secondary" disabled={busy} onPress={() => void saveDraftOnly()} style={{ flexShrink: 0, paddingHorizontal: 18 }} />
          <Button label="Hoàn tất đánh giá" loading={busy} onPress={() => void save()} style={{ flex: 1 }} />
        </View>
      </View>}>
      <View testID="dau-phieu" style={{ gap: 2 }}>
        <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{whenText}</Text>
        <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${p.code} · Nguyên nhân: ${causeText(w.cause)}`}</Text>
      </View>
      {draftId ? <View testID="trang-thai-nhap" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: radius.s, backgroundColor: C.amberSoft }}>
        <Ionicons name="document-text-outline" size={18} color={C.amber} />
        <Text style={[{ flex: 1, color: C.text, fontSize: T.small }, numeric]}>{`Phiếu đánh giá nháp${savedAt ? `, lưu ${fmtShortAt(savedAt)}` : ''}${dirty ? ' · có thay đổi chưa lưu' : ''}`}</Text>
        <TextLink label="Bỏ nháp" tone={C.red} onPress={dropDraft} accessibilityLabel="Bỏ phiếu nháp" />
      </View> : null}
      <Card style={{ gap: 8 }}>
        <ReferencePhoto image={chosenImg} caption={chosenImg ? `Ảnh đối chiếu ${chosenImg.id}${chosenImg.visitId && visit && chosenImg.visitId === visit.id ? ` · ${visit.code}` : ` · ${fmtDate(chosenImg.captureDate)}`}` : undefined}
          action={images.length ? <TextLink label={pickImage ? 'Đóng' : chosenImg ? 'Đổi ảnh' : 'Chọn ảnh'} onPress={() => setPickImage(!pickImage)} /> : undefined} />
        {pickImage ? <View testID="chon-anh-tham-chieu"><Choices value={img} onChange={(v) => { setImg(v); setPickImage(false); }}
          options={[{ value: '', label: 'Không gắn ảnh' }, ...images.slice(0, 8).map((i) => ({ value: i.id, label: `${i.id} · ${fmtDate(i.captureDate)}` }))]} /></View> : null}
        <View testID="mau-dang-dung" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderTopWidth: 1, borderTopColor: C.divider }}>
          <Text style={{ color: C.textSoft, fontWeight: '600' }}>Mẫu đánh giá</Text>
          <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>revPWAT</Text>
          {!draftId ? <TextLink label="Đổi mẫu" onPress={() => router.replace({ pathname: '/new-evaluation/[woundId]', params: { woundId: w.id } })} /> : null}
        </View>
      </Card>
      {prefill && prefill.fields.length ? <View testID="dien-san" style={{ gap: 2 }}>
        <Muted>{`Một số mục điền sẵn từ lần khám ngày ${fmtDate(prefill.fromDate)}; điểm revPWAT, ảnh, số đo và ngày khám luôn của lần này.`}</Muted>
        <View style={{ flexDirection: 'row' }}><TextLink label="Xóa phần điền sẵn" onPress={clearPrefill} /></View>
      </View> : null}
      <AssessmentSheetForm value={draft} onChange={setDraft} hasPrevious={hasPrevious} previous={previousOf(prev)} measurement={measurement} prefillNote={prefillNote} showProblems={showProblems} />
      {prev ? <PreviousCard previous={previousOf(prev)!} /> : null}
    </Screen>
  );
}
