import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AssessPhoto, CriterionField, Options, PercentInput, StepBar, type StepMark } from '@/components/assessment/CriteriaParts';
import { NoAccess, useCanManage } from '@/components/Guard';
import { HistoryPhotoTile } from '@/components/history';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Header, Muted, Notice, Screen, SwitchRow, TextLink } from '@/components/ui';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { FOLLOW_UP_PLANS, SYMPTOM_SOURCES, type FollowUpCode, type SymptomSourceCode } from '@/lib/clinicalCatalog';
import {
  aiArea, compositionOf, draftProblems, effective, groupProgress, linkedValue, measureVersionOf, newCriteriaDraft, resultText, SOURCE_LABEL,
  STATUS_LABEL, tissueVersionOf, type CriteriaDraft, type DraftEntry, type Problem,
} from '@/lib/criteriaAssessment';
import { catalogAt, CRITERIA_GROUPS, currentCatalog, groupCriteria, type CatalogCriterion, type LinkKey } from '@/lib/criteriaCatalog';
import { confirm } from '@/lib/dialog';
import { draftOf } from '@/lib/evaluationDraft';
import { evaluationHeadline, evaluationsOf, evaluationWhen, latestEvaluation } from '@/lib/evaluationView';
import { fmtDate, fmtShortAt } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { REGION_TISSUES, TISSUE_COLOR, TISSUE_STATE, tissueState } from '@/lib/tissueRegions';
import type { WoundImage } from '@/lib/types';
import { compareArea, compareText } from '@/lib/visits';
import { imageSourceLine, woundImagesNewest } from '@/lib/woundImages';
import { woundShortName } from '@/lib/woundLocation';
import { C, numeric, radius, T } from '@/theme';

/**
 * 14/12/2026: "Đánh giá vết thương" theo danh mục tiêu chí dùng chung, từng bước: 6 màn (mỗi màn một nhóm) và màn Xem lại.
 * - Không còn chọn PUSH, revPWAT, Mẫu của khoa. Phiếu dùng phiên bản danh mục hiện hành lúc mở; nháp giữ phiên bản đó.
 * - Đồng bộ Scan & Marking: kích thước, diện tích, tỷ lệ mô đọc từ ảnh (một nguồn). Sửa bằng "Chỉnh sửa vùng đo", "Chỉnh sửa vùng mô"
 *   (mở công cụ gán nhãn của đúng ảnh, lưu xong quay về đúng bước, giữ mọi mục đã nhập, không tạo ảnh, lượt hay phiếu mới).
 * - Tự lưu nháp khi chuyển bước; mở lại tiếp tục đúng bước. Chuyển bước khi chưa đủ được; chỉ "Xác nhận và lưu" mới kiểm bắt buộc.
 * - Kết quả lần trước chỉ để xem, không tự điền. Không tính tổng điểm, không phân loại mức độ, không suy luận từ ảnh.
 * Tham số: imageId (ảnh vừa chụp, ảnh đã có, ảnh bệnh nhân gửi), visitId, nhap (tiếp tục nháp).
 */
const REVIEW = 6;
const MEASURE_LINKS: LinkKey[] = ['measure.length', 'measure.width', 'measure.area'];
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export default function Evaluate() {
  const { woundId, imageId, visitId } = useLocalSearchParams<{ woundId: string; imageId?: string; nhap?: string; visitId?: string }>();
  const { data, me, saveCriteriaDraft, finalizeCriteria, discardEvaluationDraft } = useStore();
  const { wound, patient, imagesOf } = useLookups();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canManage = useCanManage(p);
  const records = data.visits ?? [];
  const images = w ? woundImagesNewest(imagesOf(w.id), w.id, records) : [];
  const [init] = useState(() => {
    const saved = draftOf(data, woundId, me?.id);
    if (saved?.criteria) return { draftId: saved.id as string | null, cd: saved.criteria, img: saved.imageId ?? null, visit: saved.visitId ?? null, savedAt: saved.updatedAt as string | null, resumed: true };
    const all = w ? woundImagesNewest(imagesOf(w.id), w.id, records) : [];
    const pick = imageId && all.some((i) => i.id === imageId) ? imageId : visitId ? all.find((i) => i.visitId === visitId)?.id ?? null : null;
    const im = all.find((i) => i.id === pick);
    // Nháp cũ theo revPWAT (nếu có) giữ nguyên trong cùng bản ghi; phiếu 6 bước thêm vào bên cạnh, không ghi đè.
    return { draftId: saved?.id ?? null, cd: newCriteriaDraft(currentCatalog(data)), img: pick, visit: (visitId || im?.visitId) ?? null, savedAt: null as string | null, resumed: false };
  });
  const [cd, setCd] = useState<CriteriaDraft>(init.cd);
  const [imgId, setImgId] = useState<string | null>(init.img);
  const [visit, setVisit] = useState<string | null>(init.visit);
  const [draftId, setDraftId] = useState<string | null>(init.draftId);
  const [savedAt, setSavedAt] = useState<string | null>(init.savedAt);
  const [savedSnap, setSavedSnap] = useState(JSON.stringify([init.cd, init.img]));
  const [fromReview, setFromReview] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [pickImage, setPickImage] = useState(false);
  const [showRegions, setShowRegions] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const lock = useRef(false);
  const dirty = JSON.stringify([cd, imgId]) !== savedSnap;
  const allowLeave = useDiscardGuard(dirty && !done);
  const image: WoundImage | undefined = imgId ? data.images.find((i) => i.id === imgId) : undefined;
  const comp = useMemo(() => compositionOf(image), [image]);
  const cat = catalogAt(data, cd.version) ?? currentCatalog(data);
  const newerCatalog = currentCatalog(data).version !== cd.version;
  const hasPrevious = !!w && data.evaluations.some((e) => e.woundId === w.id);
  const prevEval = w ? latestEvaluation(data, w.id) : undefined;
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage) return <NoAccess />;
  const today = todayIso();
  const ctx = { image, hasPrevious, comp };
  const measureNow = measureVersionOf(image), tissueNow = tissueVersionOf(image);
  const problems = draftProblems(cat, cd, { ...ctx, today, measureNow, tissueNow });
  const step = Math.min(Math.max(cd.step, 0), REVIEW);
  // Dấu "còn thiếu" chỉ hiện cho nhóm đã đi qua (hoặc sau khi bấm Xác nhận), không báo trước nhóm chưa mở.
  const marks: StepMark[] = CRITERIA_GROUPS.map((g, i) => {
    const pr = groupProgress(cat, g.code, cd, ctx);
    return problems.some((x) => x.group === g.code) && (showErrors || i < step) ? 'missing' : pr.done === pr.total ? 'done' : 'todo';
  });
  const errOf = (id: string) => (showErrors ? problems.find((x) => x.criterionId === id)?.message.replace(/^[^:]+: /, '') : undefined);
  const prevText = (c: CatalogCriterion) => {
    const r = prevEval?.criteria?.results.find((x) => x.criterionId === c.id);
    if (!r || r.status === 'empty') return null;
    return resultText(r, catalogAt(data, r.catalogVersion)?.criteria.find((x) => x.id === c.id));
  };

  const persist = async (next: CriteriaDraft, img = imgId) => {
    const id = await saveCriteriaDraft({ woundId: w.id, criteria: next, imageId: img, visitId: visit });
    setDraftId(id); setSavedAt(new Date().toISOString()); setSavedSnap(JSON.stringify([next, img]));
    return id;
  };
  const withAck = (d: CriteriaDraft, leaving: number): CriteriaDraft => {
    if (!image) return d;
    const ack = { measure: d.ack?.measure ?? null, tissue: d.ack?.tissue ?? null };
    // Lần đầu rời bước thì ghi nhận số đo, vùng mô đã xem. Đã ghi nhận mà dữ liệu đổi thì chỉ nút "Đã kiểm tra, xác nhận lại" mới cập nhật.
    if (leaving === 0 && ack.measure === null) ack.measure = measureNow;
    if (leaving === 1 && ack.tissue === null) ack.tissue = tissueNow;
    return { ...d, ack };
  };
  const goTo = async (next: number) => {
    const d = withAck({ ...cd, step: next }, step);
    setCd(d); setError('');
    if (next !== REVIEW && step === REVIEW) setFromReview(true);
    if (next === REVIEW) setFromReview(false);
    try { await persist(d); } catch (e) { setError(`Chưa tự lưu được nháp: ${e instanceof Error ? e.message : ''}`); }
  };
  const setEntry = (id: string, e: DraftEntry | null) => {
    const entries = { ...cd.entries };
    if (e) entries[id] = e; else delete entries[id];
    setCd({ ...cd, entries });
  };
  const saveDraftOnly = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await persist(withAck(cd, step)); } catch (e) { setError(e instanceof Error ? e.message : 'Chưa lưu được nháp.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const openTool = async (buoc: 'outline' | 'tissue') => {
    if (!image) return;
    try { await persist(cd); } catch { /* vẫn mở công cụ; nháp trong bộ nhớ còn nguyên */ }
    router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: image.id, buoc } });
  };
  const changeImage = async (id: string | null) => {
    setPickImage(false);
    setImgId(id);
    const im = data.images.find((i) => i.id === id);
    if (im?.visitId) setVisit(im.visitId);
    // Đổi ảnh: số đo, vùng mô thuộc ảnh mới, phải xem lại.
    const d = { ...cd, ack: { measure: null, tissue: null } };
    setCd(d);
    try { await persist(d, id); } catch (e) { setError(e instanceof Error ? e.message : ''); }
  };
  const dropDraft = () => {
    if (!draftId) { allowLeave(); router.back(); return; }
    confirm('Bỏ phiếu nháp?', `Phiếu đánh giá nháp của ${w.code} sẽ bị xóa. Ảnh, số đo, vùng mô không bị xóa.`, async () => {
      try { await discardEvaluationDraft(draftId); setDone(true); allowLeave(); router.back(); }
      catch (e) { setError(e instanceof Error ? e.message : 'Chưa bỏ được nháp.'); }
    }, 'Bỏ nháp', 'Giữ nháp');
  };
  const finish = async () => {
    if (lock.current) return;
    if (problems.length) { setShowErrors(true); setError(`Còn ${problems.length} mục cần hoàn thành trước khi lưu.`); return; }
    lock.current = true; setBusy(true); setError('');
    try {
      const id = await persist(cd);
      const r = await finalizeCriteria(id);
      setDone(true); allowLeave();
      router.replace({ pathname: '/evaluations/[id]', params: { id: r.evaluationId } });
    } catch (e) { setError(`${e instanceof Error ? e.message : 'Chưa lưu được.'} Nháp vẫn được giữ.`); lock.current = false; }
    finally { setBusy(false); }
  };

  const group = step < REVIEW ? CRITERIA_GROUPS[step] : null;
  const crit = (g: (typeof CRITERIA_GROUPS)[number]['code']) => groupCriteria(cat, g);
  const field = (c: CatalogCriterion) => {
    const ef = effective(c, cd, ctx);
    if (ef.auto === 'condition') return <View key={c.id} testID={`tieu-chi-${c.id}`} style={{ paddingVertical: 10, gap: 4 }}>
      <Text style={{ color: C.text, fontWeight: '700', fontSize: T.label }}>{c.name}</Text>
      <Text testID={`tc-${c.id}-trang-thai`} style={{ color: C.textBody }}>{`${STATUS_LABEL.not_applicable} (theo ${cat.criteria.find((x) => x.id === c.applyIf?.criterionId)?.name.toLowerCase() ?? 'tiêu chí khác'})`}</Text>
    </View>;
    return <CriterionField key={c.id} c={c} ef={ef} onChange={(e) => setEntry(c.id, e)} error={errOf(c.id)} previous={prevText(c)}
      locked={ef.auto === 'first'} lockedNote={ef.auto === 'first' ? 'Lần đánh giá đầu tiên của vết: chưa có lần trước để so sánh.' : undefined} />;
  };
  const list = (items: CatalogCriterion[]) => <Card style={{ paddingVertical: 4, gap: 0 }}>
    {items.map((c, i) => <View key={c.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: C.divider }}>{field(c)}</View>)}
  </Card>;

  const noImage = <Card testID="chua-co-anh" style={{ gap: 10 }}>
    <Text style={{ color: C.text, fontWeight: '700' }}>Chưa gắn ảnh đánh giá</Text>
    <Muted>Số đo và tỷ lệ mô lấy từ ảnh đã đánh dấu. Chụp ảnh mới, chọn ảnh đã có hoặc ảnh bệnh nhân gửi; không có ảnh thì các mục đo ghi “Chưa đánh giá được”.</Muted>
    <Button label="Chụp và đánh dấu ảnh mới" icon="camera-outline" onPress={() => { void persist(cd).catch(() => undefined); router.push({ pathname: '/guided-capture', params: { woundId: w.id, ...(visit ? { visitId: visit } : {}), tu: 'ho-so' } }); }} />
    {images.length ? <Button label="Chọn ảnh đã có" variant="secondary" icon="images-outline" onPress={() => setPickImage(true)} /> : null}
  </Card>;

  const ackBanner = (kind: 'measure' | 'tissue') => {
    const changed = kind === 'measure' ? cd.ack?.measure != null && cd.ack.measure !== measureNow : cd.ack?.tissue != null && cd.ack.tissue !== tissueNow;
    if (!changed || !image) return null;
    return <View testID={`xac-nhan-lai-${kind}`} style={{ gap: 8, padding: 12, borderRadius: radius.m, borderWidth: 1, borderColor: C.amber, backgroundColor: C.amberSoft }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Ionicons name="refresh-outline" size={20} color={C.amber} />
        <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{kind === 'measure' ? 'Vùng đo đã thay đổi sau lần xem trước. Các giá trị đã được tính lại, kiểm tra rồi xác nhận lại.' : 'Vùng mô đã thay đổi sau lần xem trước. Tỷ lệ mô đã được tính lại, kiểm tra rồi xác nhận lại.'}</Text>
      </View>
      <Button label="Đã kiểm tra, xác nhận lại" icon="checkmark" variant="secondary" onPress={() => setCd({ ...cd, ack: { measure: kind === 'measure' ? measureNow : cd.ack?.measure ?? null, tissue: kind === 'tissue' ? tissueNow : cd.ack?.tissue ?? null } })} />
    </View>;
  };

  const measureRow = (link: LinkKey) => {
    const c = cat.criteria.find((x) => x.link === link && x.active);
    if (!c) return null;
    const lv = linkedValue(link, image, comp);
    const ef = effective(c, cd, ctx);
    return <View key={link} testID={`do-${link.split('.')[1]}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderTopWidth: 1, borderTopColor: C.divider }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>{c.name}</Text>
        <Text style={{ color: C.textBody, fontSize: T.small }}>{lv.value !== null ? `${SOURCE_LABEL[lv.source!]} · ${lv.note}` : lv.note}</Text>
      </View>
      {lv.value !== null
        ? <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{`${String(lv.value).replace('.', ',')} ${lv.unit}`}</Text>
        : ef.status === 'unable'
          ? <Pressable testID={`tc-${c.id}-bo`} accessibilityRole="button" accessibilityLabel={`${c.name}: Chưa đánh giá được. Chạm để bỏ`} onPress={() => setEntry(c.id, null)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: C.text, fontWeight: '600' }}>Chưa đánh giá được</Text>
          </Pressable>
          : <Pressable testID={`tc-${c.id}-unable`} accessibilityRole="button" accessibilityLabel={`${c.name}: ghi Chưa đánh giá được`} onPress={() => setEntry(c.id, { status: 'unable', value: null })}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text style={{ color: errOf(c.id) ? C.red : C.primary, fontWeight: '600', fontSize: T.small }}>Ghi “Chưa đánh giá được”</Text>
          </Pressable>}
    </View>;
  };

  const tissueRow = (c: CatalogCriterion) => {
    const code = c.link!.slice('tissue.'.length) as (typeof REGION_TISSUES)[number]['code'];
    const lv = linkedValue(c.link!, image, comp);
    const ef = effective(c, cd, ctx);
    const label = REGION_TISSUES.find((t) => t.code === code)?.label ?? c.name;
    return <View key={c.id} testID={`tieu-chi-${c.id}`} style={{ gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.divider }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: TISSUE_COLOR[code], borderWidth: 1, borderColor: C.cardBorder }} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: errOf(c.id) ? C.red : C.text, fontWeight: '700' }}>{c.name}{c.required ? '' : <Text style={{ color: C.textSoft, fontWeight: '400', fontSize: T.small }}> (không bắt buộc)</Text>}</Text>
          <Text testID={`tc-${c.id}-nguon`} style={{ color: C.textBody, fontSize: T.small }}>{lv.value !== null ? `${SOURCE_LABEL.tissue_label} · vùng ${label.toLowerCase()} trong đường bao` : ef.status === 'empty' ? `Chưa gán vùng ${label.toLowerCase()}` : ef.source === 'estimate' ? `${SOURCE_LABEL.estimate} (không tạo vùng mô)` : STATUS_LABEL[ef.status]}</Text>
        </View>
        <Text testID={`tc-${c.id}-gia-tri`} style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{lv.value !== null ? `${String(lv.value).replace('.', ',')}%` : ef.status === 'assessed' && typeof ef.value === 'number' ? `≈${ef.value}%` : ef.status === 'no_sign' ? 'Không có' : '–'}</Text>
      </View>
      {lv.value === null ? <>
        <Options testID={`tc-${c.id}`} items={[{ code: 'none', label: 'Không có' }, { code: 'estimate', label: 'Ước lượng' }, { code: 'unable', label: 'Chưa đánh giá được' }]}
          value={ef.status === 'no_sign' ? 'none' : ef.status === 'unable' ? 'unable' : ef.status === 'assessed' ? 'estimate' : null}
          onPick={(k) => setEntry(c.id, k === 'none' ? { status: 'no_sign', value: null, source: 'manual' } : k === 'unable' ? { status: 'unable', value: null } : { status: 'assessed', value: typeof ef.value === 'number' ? ef.value : null, source: 'estimate' })} />
        {ef.status === 'assessed' ? <PercentInput label={`Ước lượng ${label.toLowerCase()}`} testID={`tc-${c.id}-uoc-luong`} value={typeof ef.value === 'number' ? ef.value : null}
          onChange={(v) => setEntry(c.id, { status: 'assessed', value: v, source: 'estimate' })} /> : null}
      </> : null}
      {prevText(c) ? <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`Lần trước: ${prevText(c)}`}</Text> : null}
      {errOf(c.id) ? <Text style={{ color: C.red, fontWeight: '600', fontSize: T.small }}>{errOf(c.id)}</Text> : null}
    </View>;
  };

  const photoCard = (regions: boolean) => image ? <AssessPhoto image={image} showRegions={regions && showRegions} caption={`${image.id} · ${imageSourceLine(image, records)}`}
    right={<TextLink label="Đổi ảnh" onPress={() => setPickImage(true)} />} /> : null;

  const stepBody = (): ReactNode => {
    if (!group) return null;
    switch (group.code) {
      case 'size': {
        const ai = aiArea(image);
        return <>
          {ackBanner('measure')}
          {image ? <Card testID="ket-qua-do" style={{ gap: 8 }}>
            <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Kết quả đo</Text>
            {photoCard(false)}
            {MEASURE_LINKS.map(measureRow)}
            {ai !== null ? <Text testID="ai-de-xuat" style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`AI đề xuất diện tích ${formatAreaDisplay(ai)}: chưa xác nhận, không dùng làm kết quả.`}</Text> : null}
            <Button label="Chỉnh sửa vùng đo" icon="create-outline" variant="secondary" onPress={() => void openTool('outline')} />
          </Card> : noImage}
          {!image ? <Card style={{ paddingVertical: 4, gap: 0 }}>{MEASURE_LINKS.map(measureRow)}</Card> : null}
          {list(crit('size').filter((c) => !c.link))}
        </>;
      }
      case 'bed': {
        const st = tissueState(image?.tissue);
        const linked = crit('bed').filter((c) => c.link);
        return <>
          {ackBanner('tissue')}
          {image ? <Card testID="thanh-phan-nen" style={{ gap: 8 }}>
            {photoCard(true)}
            <SwitchRow label="Hiện vùng mô trên ảnh" value={showRegions} onChange={setShowRegions} />
            <View testID="chu-thich-mau" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {REGION_TISSUES.map((t) => <View key={t.code} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: TISSUE_COLOR[t.code] }} />
                <Text style={{ color: C.textBody, fontSize: T.small }}>{t.label}</Text>
              </View>)}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Chip label={TISSUE_STATE[st].label} tone={TISSUE_STATE[st].tone} />
              {comp ? <Text testID="ty-le-da-gan" style={[{ color: C.text, fontWeight: '600' }, numeric]}>{`Đã gán ${String(comp.coverage).replace('.', ',')}% diện tích vết`}</Text> : null}
            </View>
            {comp && comp.coverage < 99.5 && st !== 'none' ? <View testID="gan-nhan-chua-du"><Notice>{`Gán nhãn chưa đủ: còn ${String(Math.round((100 - comp.coverage) * 10) / 10).replace('.', ',')}% diện tích vết chưa gán. Tỷ lệ chỉ tính phần đã gán; phần chưa gán không tính là 0%.`}</Notice></View> : null}
            {comp && comp.overlap > 0 ? <View testID="vung-chong-lan"><Notice icon="layers-outline">{`Có ${String(comp.overlap).replace('.', ',')}% diện tích vết có hai loại mô chồng nhau: mỗi loại vẫn tính phần của mình, tổng có thể quá 100%.`}</Notice></View> : null}
            {comp && comp.outside > 0 ? <View testID="vung-ngoai-bao"><Notice icon="scan-outline">{`${String(comp.outside).replace('.', ',')}% diện tích vùng mô nằm ngoài đường bao, không tính vào tỷ lệ.`}</Notice></View> : null}
            {!comp ? <Notice tone="gray">{linkedValue('tissue.granulation', image, comp).note}. Tỷ lệ mô cần đường bao vết.</Notice> : null}
            {st === 'none'
              ? <Button label="Gán nhãn vùng mô" icon="color-palette-outline" onPress={() => void openTool('tissue')} />
              : <Button label="Chỉnh sửa vùng mô" icon="create-outline" variant="secondary" onPress={() => void openTool('tissue')} />}
            {st === 'none' ? <Muted>Hoặc ước lượng tỷ lệ từng loại bên dưới (ô số hoặc thanh trượt); ước lượng không tạo vùng mô.</Muted> : null}
          </Card> : noImage}
          <Card style={{ paddingVertical: 4, gap: 0 }}>{linked.map(tissueRow)}</Card>
          {list(crit('bed').filter((c) => !c.link))}
        </>;
      }
      case 'symptom': {
        return <>
          <Card testID="nguon-trieu-chung" style={{ gap: 8 }}>
            <Text style={{ color: showErrors && problems.some((x) => x.group === 'symptom' && !x.criterionId) ? C.red : C.text, fontWeight: '700', fontSize: T.label }}>Nguồn thông tin triệu chứng</Text>
            <Options testID="nguon" items={SYMPTOM_SOURCES.filter((s) => s.code !== 'source_unknown').map((s) => ({ code: s.code, label: s.label }))} value={cd.symptomSource ?? null}
              onPick={(k) => setCd({ ...cd, symptomSource: k as SymptomSourceCode })} />
          </Card>
          {list(crit('symptom'))}
          <Muted>Chỉ ghi nhận triệu chứng, không phải chẩn đoán.</Muted>
        </>;
      }
      case 'course': {
        // Ảnh "trước": ảnh của phiếu gần nhất dùng ảnh khác ảnh đang đánh giá (đánh giá lại cùng ảnh thì lùi tiếp), không có thì ảnh cũ hơn của vết.
        const prevImgId = (w ? evaluationsOf(data, w.id) : []).map((e) => e.imageId).find((id) => !!id && id !== image?.id);
        const prevImg = (prevImgId ? data.images.find((i) => i.id === prevImgId) : undefined) ?? images.find((i) => i.id !== image?.id);
        const now = image ? linkedValue('measure.area', image).value : null;
        const before = prevImg ? linkedValue('measure.area', prevImg).value : null;
        return <>
          <Card testID="so-sanh-dien-bien" style={{ gap: 10 }}>
            <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>So sánh với lần trước</Text>
            {!hasPrevious || !prevImg ? <Text testID="lan-dau" style={{ color: C.textBody }}>Lần đánh giá đầu tiên hoặc chưa có ảnh lần trước: chưa đủ dữ liệu để so sánh.</Text> : <>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1, gap: 4 }}><Text style={{ color: C.textBody, fontWeight: '600' }}>Trước</Text>
                  <HistoryPhotoTile image={prevImg} width={150} onPress={() => router.push({ pathname: '/images/[id]', params: { id: prevImg.id } })} /></View>
                <View style={{ flex: 1, gap: 4 }}><Text style={{ color: C.textBody, fontWeight: '600' }}>Nay</Text>
                  {image ? <HistoryPhotoTile image={image} width={150} onPress={() => router.push({ pathname: '/images/[id]', params: { id: image.id } })} /> : <Muted>Chưa gắn ảnh</Muted>}</View>
              </View>
              <View style={{ gap: 2 }}>
                <Text style={[{ color: C.text }, numeric]}>{`Diện tích trước: ${before !== null ? formatAreaDisplay(before) : 'chưa đo'}`}</Text>
                <Text style={[{ color: C.text }, numeric]}>{`Diện tích nay: ${now !== null ? formatAreaDisplay(now) : 'chưa đo'}`}</Text>
                <Text testID="thay-doi-dien-tich" style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`Thay đổi: ${compareText(compareArea(now, before))}`}</Text>
              </View>
            </>}
            <Muted>Tiến triển do bác sĩ chọn; ứng dụng không tự suy luận.</Muted>
          </Card>
          {list(crit('course'))}
        </>;
      }
      default:
        return list(crit(group.code));
    }
  };

  const review = () => {
    const general = problems.filter((x) => x.group === 'review');
    const dates = [3, 7, 14].map((n) => ({ code: addDays(today, n), label: `${n} ngày (${fmtDate(addDays(today, n)).slice(0, 5)})` }));
    return <>
      {problems.length ? <View testID="con-thieu" style={{ gap: 6, padding: 12, borderRadius: radius.m, borderWidth: 1, borderColor: C.amber, backgroundColor: C.amberSoft }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>{`Còn ${problems.length} mục cần hoàn thành`}</Text>
        {problems.slice(0, 8).map((x, i) => <Text key={i} style={{ color: C.textBody, fontSize: T.small }}>{`• ${x.message}`}</Text>)}
        {problems.length > 8 ? <Text style={{ color: C.textBody, fontSize: T.small }}>{`và ${problems.length - 8} mục khác (xem các dòng "còn thiếu" bên dưới).`}</Text> : null}
      </View> : <View testID="du-tieu-chi" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Ionicons name="checkmark-circle" size={20} color={C.green} /><Text style={{ color: C.text, fontWeight: '600' }}>Đã đủ mục bắt buộc.</Text>
      </View>}
      <Card testID="xem-lai-thong-tin" style={{ gap: 6 }}>
        <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`${p.code} · ${w.code} · ${woundShortName(w)}`}</Text>
        {image ? <AssessPhoto image={image} showRegions caption={`${image.id} · ${imageSourceLine(image, records)}`} /> : <Muted>Không gắn ảnh.</Muted>}
        <Text style={{ color: C.textBody, fontSize: T.small }}>{`Danh mục chung, phiên bản ${cat.version}`}</Text>
      </Card>
      {CRITERIA_GROUPS.map((g, gi) => {
        const items = crit(g.code);
        const miss = problems.filter((x) => x.group === g.code);
        return <Card key={g.code} testID={`xem-lai-nhom-${gi + 1}`} style={{ gap: 0, paddingVertical: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
            <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.label }}>{`${gi + 1}. ${g.title}`}</Text>
            <Pressable testID={`sua-nhom-${gi + 1}`} accessibilityRole="button" accessibilityLabel={`Chỉnh sửa nhóm ${g.title}`} onPress={() => void goTo(gi)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}>
              <Text style={{ color: C.primary, fontWeight: '700' }}>Chỉnh sửa</Text>
            </Pressable>
          </View>
          {g.code === 'symptom' ? <ReviewRow label="Nguồn triệu chứng" value={cd.symptomSource ? SYMPTOM_SOURCES.find((s) => s.code === cd.symptomSource)!.label : STATUS_LABEL.empty} warn={!cd.symptomSource} /> : null}
          {items.map((c) => {
            const ef = effective(c, cd, ctx);
            const text = resultText({ status: ef.status, value: ef.value, unit: ef.unit }, c);
            return <ReviewRow key={c.id} label={c.name} value={ef.source && ef.status !== 'not_applicable' ? `${text} · ${SOURCE_LABEL[ef.source]}` : text} warn={miss.some((x) => x.criterionId === c.id)} />;
          })}
          {miss.filter((x) => !x.criterionId).map((x, i) => <Text key={i} style={{ color: C.amber, fontWeight: '600', fontSize: T.small, paddingTop: 4 }}>{x.message}</Text>)}
        </Card>;
      })}
      <Card testID="ke-hoach-theo-doi" style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Theo dõi tiếp</Text>
        <Text style={{ color: general.some((x) => /hướng theo dõi/.test(x.message)) && showErrors ? C.red : C.text, fontWeight: '700' }}>Hướng theo dõi</Text>
        <Options testID="huong" items={FOLLOW_UP_PLANS.map((f) => ({ code: f.code, label: f.label }))} value={cd.followUp ?? null} onPick={(k) => setCd({ ...cd, followUp: k as FollowUpCode })} />
        <Text style={{ color: general.some((x) => /tái đánh giá/.test(x.message)) && showErrors ? C.red : C.text, fontWeight: '700' }}>Ngày tái đánh giá</Text>
        <Options testID="ngay" items={[...dates, { code: 'undetermined', label: 'Chưa xác định' }]} value={cd.reviewDate ?? null} onPick={(k) => setCd({ ...cd, reviewDate: k })} />
        <Text style={{ color: general.some((x) => /bệnh nhân xem/.test(x.message)) && showErrors ? C.red : C.text, fontWeight: '700' }}>Cho bệnh nhân xem phiếu này</Text>
        <Options testID="chia-se" items={[{ code: 'yes', label: 'Có' }, { code: 'no', label: 'Không' }]} value={cd.visibleToPatient === undefined ? null : cd.visibleToPatient ? 'yes' : 'no'} onPick={(k) => setCd({ ...cd, visibleToPatient: k === 'yes' })} />
      </Card>
    </>;
  };

  const primary = step === REVIEW
    ? { label: 'Xác nhận và lưu', icon: 'checkmark-done' as const, onPress: () => void finish() }
    : fromReview ? { label: 'Về Xem lại', icon: 'arrow-forward' as const, onPress: () => void goTo(REVIEW) }
    : step === 5 ? { label: 'Xem lại', icon: 'eye-outline' as const, onPress: () => void goTo(REVIEW) }
    : { label: 'Tiếp tục', icon: 'chevron-forward' as const, onPress: () => void goTo(step + 1) };

  return (
    <Screen header={<View>
      <Header back title="Đánh giá vết thương" subtitle={`${woundShortName(w)} · ${w.code} · ${p.code}`} />
      <View testID="dau-buoc" style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6, gap: 4, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.divider }}>
        <StepBar current={step} marks={marks} onJump={(i) => void goTo(i)} />
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          {step < REVIEW ? <Text testID="so-buoc" style={[{ color: C.primary, fontWeight: '700' }, numeric]}>{`${step + 1}/6`}</Text> : <Ionicons name="eye-outline" size={18} color={C.primary} />}
          <Text testID="ten-nhom" accessibilityRole="header" style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.titleM }} numberOfLines={2}>{group ? group.title : 'Xem lại đánh giá'}</Text>
        </View>
      </View>
    </View>}
      footer={<View style={{ gap: 8 }}>
        {error ? <Text accessibilityRole="alert" testID="loi-phieu" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Lưu nháp" variant="secondary" disabled={busy} onPress={() => void saveDraftOnly()} style={{ flexShrink: 0, paddingHorizontal: 14 }} />
          <Button key={`${step}-${fromReview}`} label={primary.label} icon={primary.icon} loading={busy && step === REVIEW} onPress={primary.onPress} style={{ flex: 1 }} />
        </View>
      </View>}>
      {draftId && (savedAt || dirty) ? <View testID="trang-thai-nhap" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="document-text-outline" size={18} color={C.amber} />
        <Text style={[{ flex: 1, color: C.textBody, fontSize: T.small }, numeric]}>{`Nháp${savedAt ? ` lưu ${fmtShortAt(savedAt)}` : ''}${dirty ? ' · có thay đổi chưa lưu' : ''}`}</Text>
        <TextLink label="Bỏ nháp" tone={C.red} onPress={dropDraft} accessibilityLabel="Bỏ phiếu nháp" />
      </View> : null}
      {init.resumed && step === init.cd.step && !dirty ? <Muted>{`Tiếp tục phiếu nháp ở ${step === REVIEW ? 'màn Xem lại' : `bước ${step + 1}/6`}.`}</Muted> : null}
      {newerCatalog ? <View testID="phien-ban-cu"><Notice icon="information-circle-outline" tone="gray">{`Danh mục đã có phiên bản ${currentCatalog(data).version}. Phiếu nháp này giữ phiên bản ${cd.version} lúc mở để không đổi nghĩa dữ liệu đã nhập.`}</Notice></View> : null}
      {step === 0 && prevEval && !prevEval.criteria ? <Muted>{`Lần trước (${evaluationWhen(data, prevEval)}): ${evaluationHeadline(prevEval)}. Phiếu cũ đọc ở lịch sử đánh giá, không chuyển sang danh mục mới.`}</Muted> : null}
      {step === REVIEW ? review() : stepBody()}
      {step < REVIEW && group && problems.some((x) => x.group === group.code) && showErrors ? <Text style={{ color: C.red, fontWeight: '600' }}>Nhóm này còn mục bắt buộc chưa nhập.</Text> : null}
      <Sheet visible={pickImage} title="Chọn ảnh đánh giá" testID="bang-chon-anh" onClose={() => setPickImage(false)}>
        <Muted>Ảnh lần khám, ảnh đã có và ảnh bệnh nhân gửi của vết này.</Muted>
        {images.slice(0, 12).map((im) => <Pressable key={im.id} testID={`chon-anh-${im.id}`} accessibilityRole="radio" accessibilityState={{ checked: im.id === imgId }} accessibilityLabel={`${im.id}, ${imageSourceLine(im, records)}${im.id === imgId ? ', đang chọn' : ''}`}
          onPress={() => void changeImage(im.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderBottomWidth: 1, borderBottomColor: C.divider }}>
          <Ionicons name={im.id === imgId ? 'radio-button-on' : 'radio-button-off'} size={20} color={im.id === imgId ? C.primary : C.textSoft} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontWeight: '700' }}>{im.id}</Text>
            <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{imageSourceLine(im, records)}</Text>
          </View>
        </Pressable>)}
        <Button label="Không gắn ảnh" variant="secondary" onPress={() => void changeImage(null)} />
      </Sheet>
    </Screen>
  );
}

function ReviewRow({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.divider }}>
    <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>{label}</Text>
    <Text style={[{ flex: 1.3, color: warn ? C.amber : C.text, fontWeight: '600', fontSize: T.small }, numeric]}>{warn ? `${value} (còn thiếu)` : value}</Text>
  </View>;
}

export type { Problem };
