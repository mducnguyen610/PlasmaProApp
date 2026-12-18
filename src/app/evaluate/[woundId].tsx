import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, View, type ScrollViewInstance } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { AssessPhoto, CriterionField, Options, PercentInput, SelectField, StepBar, type StepMark } from '@/components/assessment/CriteriaParts';
import { NoAccess, useCanManage } from '@/components/Guard';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Disclosure, Header, Muted, Notice, Screen, SwitchRow, TextLink } from '@/components/ui';
import { FOLLOW_UP_PLANS, SYMPTOM_SOURCES, type FollowUpCode, type SymptomSourceCode } from '@/lib/clinicalCatalog';
import {
  aiArea, compositionOf, criteriaDraftsOf, draftFromAssessment, draftProblems, effective, groupProgress, imageAt, linkedValue, measureVersionOf, newCriteriaDraft, previousOf,
  resultText, SOURCE_LABEL, STATUS_LABEL, tissueVersionOf, type CriteriaDraft, type DraftEntry, type FormUsage, type Problem,
} from '@/lib/criteriaAssessment';
import { assessmentSourceProblem, representativeOf, setDraft, setImages, setOf } from '@/lib/captureSet';
import {
  assessmentPages, catalogAt, catalogName, CRITERIA_GROUPS, currentCatalog, GROUP_TITLE, groupCriteria, isTiered, tierCriteria, type CatalogCriterion, type GroupCode, type LinkKey,
} from '@/lib/criteriaCatalog';
import { confirm } from '@/lib/dialog';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { DEMO_ASSETS } from '@/lib/seed';
import { todayIso, useLookups, useStore } from '@/lib/store';
import { REGION_TISSUES, TISSUE_COLOR, tissueState } from '@/lib/tissueRegions';
import type { EvaluationDraftRecord, WoundImage } from '@/lib/types';
import { imageSourceLine, woundImagesNewest } from '@/lib/woundImages';
import { woundShortName } from '@/lib/woundLocation';
import { C, numeric, radius, T } from '@/theme';

/**
 * 14/12/2026: "Đánh giá vết thương" theo danh mục tiêu chí dùng chung, từng bước: 6 màn (mỗi màn một nhóm) và màn Xem lại.
 * 15/12/2026 (tối ưu giao diện và đồng bộ dữ liệu):
 * - Đầu màn gọn: thanh 6 đoạn, "N/6 Tên nhóm", trạng thái "Đã lưu HH:MM" (chỉ sau khi lưu thành công), "Bỏ phiếu nháp" vào menu ba chấm.
 * - Quay lại (nút trên đầu màn, nút Back Android, nút lùi trình duyệt) về bước trước; từ Xem lại về bước vừa sửa hoặc 6/6; từ 1/6 rời màn
 *   (có thay đổi thì tự lưu nháp trước). Chuyển bước đưa nội dung về đầu màn.
 * - Nháp theo ảnh: mở phiếu cho ảnh A không tự thay bằng nháp của ảnh B; có nháp khác thì hỏi Tiếp tục nháp / Tạo đánh giá cho ảnh này / Hủy.
 * - Lần trước: phiếu đã xác nhận TRƯỚC mốc ảnh đang đánh giá (khác ảnh, khác lần khám); ảnh và diện tích lấy cùng một nguồn.
 * - Vùng mô chưa xác nhận: tỷ lệ chỉ "Tạm tính", không thành kết quả và không tính là đã nhập.
 * - Đổi ảnh: ảnh, lần khám đổi cùng lúc; bỏ mục của ảnh cũ (chưa đánh giá được, ước lượng tỷ lệ mô, xác nhận đã xem); đổi sang lần khám khác thì hỏi trước.
 * Tham số: imageId (ảnh vừa chụp, ảnh đã có, ảnh bệnh nhân gửi), visitId, nhap (tiếp tục đúng nháp).
 * 16/12/2026 (bộ tiêu chí V1.0): danh mục có phân tầng dùng 3 màn gộp nhóm; mỗi nhóm hiện tiêu chí cốt lõi, tiêu chí bổ sung nằm trong
 * "Đánh giá bổ sung" thu gọn mặc định, không bắt buộc. Danh mục cũ giữ 6 màn. Phiếu ghi tiêu chí đã hiện, số lần mở phần bổ sung và
 * thời gian thao tác (không tính lúc ứng dụng chạy nền) để thống kê khảo sát. Ảnh thuộc bộ ảnh: hiện cả bộ (chỉ ảnh đại diện có số đo).
 */
const MEASURE_LINKS: LinkKey[] = ['measure.length', 'measure.width', 'measure.area'];
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const vn = (iso: string) => new Date(new Date(iso).getTime() + 420 * 60000).toISOString();
const comma = (n: number) => String(n).replace('.', ',');
const f0 = (focus: string | null) => (focus ? 150 : 0);
/** "Đã lưu 16:30" (cùng ngày) hoặc "Đã lưu 10/12 · 16:30". */
function savedLabel(at: string, now = new Date().toISOString()): string {
  const a = vn(at), b = vn(now);
  return a.slice(0, 10) === b.slice(0, 10) ? `Đã lưu ${a.slice(11, 16)}` : `Đã lưu ${a.slice(8, 10)}/${a.slice(5, 7)} · ${a.slice(11, 16)}`;
}

export default function Evaluate() {
  const { woundId, imageId: imageParam, visitId, nhap, sua } = useLocalSearchParams<{ woundId: string; imageId?: string; nhap?: string; visitId?: string; sua?: string }>();
  const { data, me, saveCriteriaDraft, finalizeCriteria, discardEvaluationDraft } = useStore();
  const { wound, patient, imagesOf } = useLookups();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canManage = useCanManage(p);
  const records = data.visits ?? [];
  // 16/12/2026 (review PR 101, P0-02): ảnh bổ sung của bộ chỉ để xem tham khảo, không vào danh sách chọn nguồn đánh giá.
  const images = w ? woundImagesNewest(imagesOf(w.id), w.id, records).filter((i) => i.setRole !== 'supporting' && i.status !== 'excluded') : [];
  // Mở bằng ảnh bổ sung (đường dẫn cũ): dùng ảnh đại diện hiện hành của bộ đó.
  const imageId = (() => {
    const im = imageParam ? data.images.find((i) => i.id === imageParam) : undefined;
    const st = im?.setRole === 'supporting' ? setOf(data, im.captureSetId) : undefined;
    return st ? st.representativeImageId : imageParam;
  })();
  const fromDraft = (r: EvaluationDraftRecord) => ({ draftId: r.id as string | null, cd: r.criteria ? stripUsage(r.criteria) : newCriteriaDraft(currentCatalog(data)), usage: r.criteria?.usage ?? null, img: r.imageId ?? null, visit: r.visitId ?? null, savedAt: r.criteria ? r.updatedAt as string | null : null });
  const [init] = useState(() => {
    const mine = criteriaDraftsOf(data, woundId, me?.id);
    const byId = nhap ? (data.evaluationDrafts ?? []).find((x) => x.id === nhap && x.woundId === woundId && x.doctorId === me?.id) : undefined;
    if (byId) return { ...fromDraft(byId), conflict: null as EvaluationDraftRecord | null };
    // 16/12/2026 (review PR 101, P0-03): bộ ảnh đã có phiếu chính thức: mở phiếu đó để chỉnh sửa (một phiếu có hiệu lực), không tạo phiếu độc lập.
    const editEv = sua ? data.evaluations.find((e) => e.id === sua && e.woundId === woundId && !!e.criteria) : undefined;
    const askedIm = imageId ? data.images.find((i) => i.id === imageId) : undefined;
    const st = setOf(data, editEv ? data.images.find((i) => i.id === editEv.imageId)?.captureSetId ?? editEv.criteria?.captureSetId : askedIm?.captureSetId);
    const setActive = st?.assessmentId ? data.evaluations.find((e) => e.id === st.assessmentId) : undefined;
    const target = editEv ?? setActive;
    if (st) {
      const dr = setDraft(data, st);
      if (dr && dr.doctorId === me?.id) return { ...fromDraft(dr), conflict: null };
    }
    if (target?.criteria) {
      const repId = st ? st.representativeImageId : target.imageId ?? null;
      return { draftId: null as string | null, cd: draftFromAssessment(target.criteria, catalogAt(data, target.criteria.catalogVersion) ?? undefined), usage: null as FormUsage | null, img: repId, visit: st?.visitId ?? target.visitId ?? null, savedAt: null as string | null, conflict: null };
    }
    const asked = imageId && images.some((i) => i.id === imageId) ? imageId : null;
    const fresh = (img: string | null) => {
      const im = images.find((i) => i.id === img);
      return { draftId: null as string | null, cd: newCriteriaDraft(currentCatalog(data)), usage: null as FormUsage | null, img, visit: im ? im.visitId ?? null : visitId ?? null, savedAt: null as string | null };
    };
    if (asked) {
      // Ảnh được chỉ định (vừa chụp, vừa chọn) luôn được dùng. Nháp của chính ảnh đó thì tiếp tục; nháp của ảnh khác thì hỏi, không tự thay.
      const same = mine.find((x) => x.imageId === asked);
      if (same) return { ...fromDraft(same), conflict: null };
      return { ...fresh(asked), conflict: mine[0] ?? null };
    }
    if (mine[0]) return { ...fromDraft(mine[0]), conflict: null };
    const pick = visitId ? images.find((i) => i.visitId === visitId)?.id ?? null : null;
    return { ...fresh(pick), conflict: null };
  });
  const [conflict, setConflict] = useState<EvaluationDraftRecord | null>(init.conflict);
  const [cd, setCd] = useState<CriteriaDraft>(init.cd);
  const [imgId, setImgId] = useState<string | null>(init.img);
  const [visit, setVisit] = useState<string | null>(init.visit);
  const [draftId, setDraftId] = useState<string | null>(init.draftId);
  const [savedAt, setSavedAt] = useState<string | null>(init.savedAt);
  const [savedSnap, setSavedSnap] = useState(JSON.stringify([init.cd, init.img, init.visit]));
  const [fromReview, setFromReview] = useState(false);
  const [returnStep, setReturnStep] = useState<number | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [pickImage, setPickImage] = useState(false);
  const [menu, setMenu] = useState(false);
  const [missingSheet, setMissingSheet] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [openExtras, setOpenExtras] = useState<Record<string, boolean>>({});
  // Hộp đếm thời gian, tiêu chí đã hiện: đối tượng thay đổi tại chỗ, không cần vẽ lại màn.
  const [usage] = useState(() => ({ clock: usageStart(init.usage) }));
  const [showRegions, setShowRegions] = useState(true);
  const [error, setError] = useState('');
  const [viewer, setViewer] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const lock = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const cardY = useRef<Record<string, number>>({});
  const rowY = useRef<Record<string, { card: string; y: number }>>({});
  const dirty = JSON.stringify([cd, imgId, visit]) !== savedSnap;
  const image: WoundImage | undefined = imgId ? data.images.find((i) => i.id === imgId) : undefined;
  const comp = useMemo(() => compositionOf(image), [image]);
  // 16/12/2026 (review PR 101): phiếu đang chỉnh sửa (bản chính thức của bộ ảnh), nguồn ảnh còn hợp lệ không.
  const boundSetId = data.evaluationDrafts?.find(r => r.id === draftId)?.captureSetId ?? image?.captureSetId;
  const imgSet = setOf(data, boundSetId);
  const editing = imgSet?.assessmentId ? data.evaluations.find((e) => e.id === imgSet.assessmentId) : undefined;
  const srcProblem = boundSetId && image?.captureSetId !== boundSetId ? 'Ảnh đã chọn không thuộc bộ ảnh của phiếu.' : image && w ? assessmentSourceProblem(data, { woundId: w.id, imageId: image.id, visitId: visit }) : null;
  const currentRep = imgSet ? representativeOf(data, imgSet) : undefined;
  const cat = catalogAt(data, cd.version) ?? currentCatalog(data);
  const newerCatalog = currentCatalog(data).version !== cd.version;
  const pages = assessmentPages(cat);
  const REVIEW = pages.length;
  const tiered = isTiered(cat);
  const crit = (g: GroupCode) => (tiered ? tierCriteria(cat, g, 'core') : groupCriteria(cat, g));
  const pageOf = (g: GroupCode) => Math.max(0, pages.findIndex((x) => x.groups.includes(g)));
  const nowIso = new Date().toISOString();
  const prev = w ? previousOf(data, w.id, image, nowIso) : { evaluation: undefined, image: undefined, area: null, at: null };
  const prevEval = prev.evaluation;
  const hasPrevious = !!prevEval;
  const step = Math.min(Math.max(cd.step, 0), REVIEW);
  const stepBack = !conflict && step > 0;
  // Nút quay lại (đầu màn, Back Android, lùi trình duyệt): ghi yêu cầu, xử lý ở hiệu ứng bên dưới.
  const repeatRef = useRef<(() => void) | null>(null);
  const [backReq, setBackReq] = useState(0);
  const [scrollReq, setScrollReq] = useState<{ focus: string | null; n: number } | null>(null);
  const allowLeave = usePreventRemove(!!w && !done && !leaving && (stepBack || dirty), ({ repeat }) => { repeatRef.current = repeat; setBackReq((n) => n + 1); });
  const today = todayIso();
  const ctx = { image, hasPrevious, comp };
  const measureNow = measureVersionOf(image), tissueNow = tissueVersionOf(image);
  const problems = draftProblems(cat, cd, { ...ctx, today, measureNow, tissueNow });
  // Đoạn cam "còn thiếu" chỉ khi đang ở Xem lại hoặc sau khi bấm Xác nhận; khi đang nhập không báo hàng loạt.
  const warn = showErrors || step === REVIEW;
  const marks: StepMark[] = pages.map((pg, i) => {
    const miss = problems.some((x) => x.group !== 'review' && pg.groups.includes(x.group));
    if (miss && warn) return 'missing';
    const done = pg.groups.reduce((n, g) => n + groupProgress(cat, g, cd, ctx).done, 0);
    return !miss && done > 0 && (i < step || step === REVIEW) ? 'done' : 'todo';
  });
  const errOf = (id: string) => (showErrors ? problems.find((x) => x.criterionId === id)?.message.replace(/^[^:]+: /, '') : undefined);
  const prevText = (c: CatalogCriterion) => {
    const r = prevEval?.criteria?.results.find((x) => x.criterionId === c.id);
    if (!r || r.status === 'empty') return null;
    return resultText(r, catalogAt(data, r.catalogVersion)?.criteria.find((x) => x.id === c.id));
  };

  async function persist(next: CriteriaDraft, img = imgId, vis = visit) {
    try {
      const id = await saveCriteriaDraft({ woundId: w!.id, criteria: { ...next, usage: usageCommit(usage.clock) }, imageId: img, visitId: vis, draftId });
      setDraftId(id); setSavedAt(new Date().toISOString()); setSavedSnap(JSON.stringify([next, img, vis])); setSaveFailed(false);
      return id;
    } catch (e) { setSaveFailed(true); setError(`Chưa lưu được nháp${e instanceof Error && e.message ? `: ${e.message.replace(/[.\s]+$/, '')}` : ''}.`); throw e; }
  }
  const withAck = (d: CriteriaDraft, leavingStep: number): CriteriaDraft => {
    if (!image) return d;
    const ack = { measure: d.ack?.measure ?? null, tissue: d.ack?.tissue ?? null };
    // Lần đầu rời bước thì ghi nhận số đo, vùng mô đã xem. Đã ghi nhận mà dữ liệu đổi thì chỉ nút "Đã kiểm tra, xác nhận lại" mới cập nhật.
    const left = leavingStep < REVIEW ? pages[leavingStep].groups : [];
    if (left.includes('size') && ack.measure === null) ack.measure = measureNow;
    if (left.includes('bed') && ack.tissue === null) ack.tissue = tissueNow;
    return { ...d, ack };
  };
  async function goTo(next: number, focus?: string) {
    const d = withAck({ ...cd, step: next }, step);
    setCd(d); setError('');
    if (next === REVIEW) { setFromReview(false); if (step !== REVIEW) setReturnStep(step); }
    else if (step === REVIEW) setFromReview(true);
    setScrollReq((r) => ({ focus: focus ?? null, n: (r?.n ?? 0) + 1 }));
    try { await persist(d); } catch { /* lỗi hiện ở chân màn, có nút Thử lại */ }
  }
  const setEntry = (id: string, e: DraftEntry | null) => {
    const entries = { ...cd.entries };
    if (e) entries[id] = e; else delete entries[id];
    setCd({ ...cd, entries });
  };
  const saveDraftOnly = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await persist(withAck(cd, step)); } catch { /* đã báo */ } finally { lock.current = false; setBusy(false); }
  };
  const openTool = async (buoc: 'outline' | 'tissue') => {
    if (!image) return;
    try { await persist(cd); } catch { /* vẫn mở công cụ; nháp trong bộ nhớ còn nguyên */ }
    router.push({ pathname: '/guided-capture', params: { woundId: w!.id, anh: image.id, buoc } });
  };
  const changeImage = (id: string | null) => {
    setPickImage(false);
    if (id === imgId || (boundSetId && id !== currentRep?.id)) return;
    const im = data.images.find((i) => i.id === id);
    // Lần khám đi theo ảnh: ảnh không thuộc lần khám nào thì bỏ lần khám cũ. Không ảnh: giữ ngữ cảnh lần khám đang mở.
    const nextVisit = im ? im.visitId ?? null : visit;
    const apply = () => {
      // Mục gắn với ảnh cũ (chưa đánh giá được số đo, ước lượng hay "không có" tỷ lệ mô, dấu đã xem) không mang sang ảnh mới.
      const entries = Object.fromEntries(Object.entries(cd.entries).filter(([cid]) => cat.criteria.find((c) => c.id === cid)?.kind !== 'linked'));
      const d: CriteriaDraft = { ...cd, entries, ack: { measure: null, tissue: null } };
      setCd(d); setImgId(id); setVisit(nextVisit);
      void persist(d, id, nextVisit).catch(() => undefined);
    };
    const clinical = Object.keys(cd.entries).some((cid) => cat.criteria.find((c) => c.id === cid)?.kind !== 'linked');
    if (clinical && nextVisit !== visit) {
      const code = (v: string | null) => (v ? records.find((x) => x.id === v)?.code ?? 'lần khám khác' : 'không thuộc lần khám nào');
      confirm('Đổi sang ảnh của lần khám khác?', `Các mục đã nhập sẽ gắn với ảnh ${id} (${code(nextVisit)}) thay vì ${code(visit)}. Số đo và tỷ lệ mô lấy lại từ ảnh mới.`, apply, 'Đổi ảnh', 'Giữ ảnh cũ');
    } else apply();
  };
  const dropDraft = () => {
    setMenu(false);
    if (!draftId) { setLeaving(true); allowLeave(); router.back(); return; }
    confirm('Bỏ phiếu nháp?', `Phiếu đánh giá nháp của ${w!.code} sẽ bị xóa. Ảnh, số đo, vùng mô không bị xóa.`, async () => {
      try { await discardEvaluationDraft(draftId); setDone(true); allowLeave(); router.back(); }
      catch (e) { setError(e instanceof Error ? e.message : 'Chưa bỏ được nháp.'); }
    }, 'Bỏ nháp', 'Giữ nháp');
  };
  const finish = async () => {
    if (lock.current) return;
    if (problems.length) { setShowErrors(true); setMissingSheet(true); return; }
    lock.current = true; setBusy(true); setError('');
    try {
      const id = await persist(cd);
      const r = await finalizeCriteria(id);
      setDone(true); allowLeave();
      router.replace({ pathname: '/evaluations/[id]', params: { id: r.evaluationId } });
    } catch (e) { setError(`${e instanceof Error ? e.message : 'Chưa lưu được.'} Nháp vẫn được giữ.`); lock.current = false; }
    finally { setBusy(false); }
  };

  // Quay lại: từ bước 2..6 về bước trước, từ Xem lại về bước vừa sửa hoặc 6/6; từ 1/6 có thay đổi thì tự lưu nháp rồi rời màn, lưu lỗi thì hỏi.
  useEffect(() => {
    if (!backReq) return;
    const t = setTimeout(() => {
      const repeat = () => { setLeaving(true); setTimeout(() => repeatRef.current?.(), 0); };
      if (stepBack) { void goTo(step === REVIEW ? returnStep ?? REVIEW - 1 : step - 1); return; }
      void persist(cd).then(repeat).catch(() => confirm('Chưa lưu được nháp', 'Rời màn thì mất dữ liệu vừa nhập.', repeat, 'Rời màn', 'Ở lại'));
    }, 0);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backReq]);
  // Chuyển bước: về đầu màn, hoặc tới đúng tiêu chí (từ danh sách mục còn thiếu).
  useEffect(() => {
    if (!scrollReq) return;
    const t = setTimeout(() => {
      const f = scrollReq.focus;
      const r = f && f !== '@ke_hoach' ? rowY.current[f] : undefined;
      const y = f === '@ke_hoach' ? cardY.current.ke_hoach ?? 0 : r ? (cardY.current[r.card] ?? 0) + r.y : 0;
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: false });
    }, f0(scrollReq.focus));
    return () => clearTimeout(t);
  }, [scrollReq]);
  // Tiêu chí đã hiện cho bác sĩ: cốt lõi của các màn đã mở (tiêu chí bổ sung chỉ khi mở "Đánh giá bổ sung").
  useEffect(() => {
    if (step < REVIEW) for (const g of pages[step].groups) for (const c of crit(g)) usage.clock.shown.add(c.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, cat.version]);
  // Thời gian thao tác: dừng khi ứng dụng chạy nền.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      const u = usage.clock;
      if (st === 'active') { if (u.since === null) u.since = Date.now(); } else usageCommit(u, true);
    });
    return () => sub.remove();
  }, [usage]);
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage) return <NoAccess />;

  // ---- Nháp khác khi mở phiếu cho ảnh vừa chọn ----
  if (conflict) {
    const cn = conflict.criteria ? assessmentPages(catalogAt(data, conflict.criteria.version) ?? currentCatalog(data)).length : 0;
    const st = conflict.criteria ? (conflict.criteria.step >= cn ? 'màn Xem lại' : `bước ${conflict.criteria.step + 1}/${cn}`) : 'phiếu revPWAT cũ';
    const cv = conflict.visitId ? records.find((v) => v.id === conflict.visitId)?.code : undefined;
    return <Screen header={<Header back title="Đánh giá vết thương" subtitle={`${woundShortName(w)} · ${w.code} · ${p.code}`} />}>
      <Card testID="nhap-khac" style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Đang có phiếu nháp khác</Text>
        <Text style={[{ color: C.textBody }, numeric]}>{`${savedLabel(conflict.updatedAt, nowIso)} · ${conflict.imageId ?? 'chưa gắn ảnh'}${cv ? ` · ${cv}` : ''} · đang ở ${st}.`}</Text>
        {image ? <AssessPhoto image={image} initiallyCollapsed caption={`Ảnh vừa chọn · ${compactCaption(image, records)}`} /> : null}
        <View testID="chon-tao-moi"><Button label="Tạo đánh giá cho ảnh vừa chọn" icon="add" onPress={() => setConflict(null)} /></View>
        <View testID="chon-tiep-tuc-nhap"><Button label="Tiếp tục phiếu nháp" icon="create-outline" variant="secondary" onPress={() => {
          const r = fromDraft(conflict);
          usageReset(usage.clock, r.usage);
          setCd(r.cd); setImgId(r.img); setVisit(r.visit); setDraftId(r.draftId); setSavedAt(r.savedAt); setSavedSnap(JSON.stringify([r.cd, r.img, r.visit])); setConflict(null);
        }} /></View>
        <View testID="chon-huy"><Button label="Hủy" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace({ pathname: '/wound-assessments/[woundId]', params: { woundId: w.id } }))} /></View>
        <Muted>Phiếu nháp cũ được giữ nguyên.</Muted>
      </Card>
    </Screen>;
  }

  const page = step < REVIEW ? pages[step] : null;
  const track = (card: string, id: string) => ({ onLayout: (e: { nativeEvent: { layout: { y: number } } }) => { rowY.current[id] = { card, y: e.nativeEvent.layout.y }; } });
  const field = (c: CatalogCriterion, extraNote?: string | null) => {
    const ef = effective(c, cd, ctx);
    if (ef.auto === 'condition') return <View key={c.id} testID={`tieu-chi-${c.id}`} style={{ paddingVertical: 12, gap: 2 }}>
      <Text style={{ color: C.text, fontWeight: '700', fontSize: T.label }}>{c.name}</Text>
      <Text testID={`tc-${c.id}-trang-thai`} style={{ color: C.textBody }}>{`${STATUS_LABEL.not_applicable} (theo ${cat.criteria.find((x) => x.id === c.applyIf?.criterionId)?.name.toLowerCase() ?? 'tiêu chí khác'})`}</Text>
    </View>;
    return <CriterionField key={c.id} c={c} ef={ef} onChange={(e) => setEntry(c.id, e)} error={errOf(c.id)} previous={prevText(c)} extraNote={extraNote}
      locked={ef.auto === 'first'} lockedNote={ef.auto === 'first' ? 'Chưa có lần trước để so sánh.' : undefined} />;
  };
  /** Một thẻ cho các tiêu chí của nhóm (không thẻ lồng), có thể mở đầu bằng ảnh thu gọn. */
  const listCard = (key: string, items: CatalogCriterion[], top?: ReactNode, notes?: Record<string, string | null>) => <View key={key} onLayout={(e) => { cardY.current[key] = e.nativeEvent.layout.y; }}>
    <Card style={{ paddingVertical: 4, gap: 0 }}>
      {top ? <View style={{ paddingTop: 8, paddingBottom: 4 }}>{top}</View> : null}
      {items.map((c, i) => <View key={c.id} {...track(key, c.id)} style={{ borderTopWidth: i || top ? 1 : 0, borderTopColor: C.divider }}>{field(c, notes?.[c.id])}</View>)}
    </Card>
  </View>;

  const noImage = <Card testID="chua-co-anh" style={{ gap: 10 }}>
    <Text style={{ color: C.text, fontWeight: '700' }}>Chưa gắn ảnh đánh giá</Text>
    <Button label="Chụp và đánh dấu ảnh mới" icon="camera-outline" onPress={() => { void persist(cd).catch(() => undefined); router.push({ pathname: '/guided-capture', params: { woundId: w.id, ...(visit ? { visitId: visit } : {}), tu: 'ho-so' } }); }} />
    {images.length ? <Button label="Chọn ảnh đã có" variant="secondary" icon="images-outline" onPress={() => setPickImage(true)} /> : null}
  </Card>;

  const ackBanner = (kind: 'measure' | 'tissue') => {
    const changed = kind === 'measure' ? cd.ack?.measure != null && cd.ack.measure !== measureNow : cd.ack?.tissue != null && cd.ack.tissue !== tissueNow;
    if (!changed || !image) return null;
    return <View testID={`xac-nhan-lai-${kind}`} style={{ gap: 8, padding: 12, borderRadius: radius.m, borderWidth: 1, borderColor: C.amber, backgroundColor: C.amberSoft }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Ionicons name="refresh-outline" size={20} color={C.amber} />
        <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{kind === 'measure' ? 'Vùng đo đã thay đổi, số đo đã tính lại. Kiểm tra rồi xác nhận lại.' : 'Vùng mô đã thay đổi, tỷ lệ đã tính lại. Kiểm tra rồi xác nhận lại.'}</Text>
      </View>
      <Button label="Đã kiểm tra, xác nhận lại" icon="checkmark" variant="secondary" onPress={() => setCd({ ...cd, ack: { measure: kind === 'measure' ? measureNow : cd.ack?.measure ?? null, tissue: kind === 'tissue' ? tissueNow : cd.ack?.tissue ?? null } })} />
    </View>;
  };

  const photoCaption = (im: WoundImage) => compactCaption(im, records);
  const photo = (regions: boolean, collapsed = false) => image ? <AssessPhoto image={image} showRegions={regions && showRegions} caption={photoCaption(image)} initiallyCollapsed={collapsed}
    right={boundSetId ? undefined : <TextLink label="Đổi ảnh" onPress={() => setPickImage(true)} />} /> : null;

  // ---- 1/6: số đo ba cột, nguồn chung một dòng ----
  const measureBlock = () => {
    const cols = MEASURE_LINKS.map((link) => ({ link, c: cat.criteria.find((x) => x.link === link && x.active), lv: linkedValue(link, image, comp) })).filter((x) => x.c);
    const srcs = [...new Set(cols.filter((x) => x.lv.value !== null).map((x) => `${SOURCE_LABEL[x.lv.source!]} · ${x.lv.note}`))];
    const common = srcs.length === 1 ? srcs[0] : null;
    const notes = [...new Set(cols.filter((x) => x.lv.value === null).map((x) => x.lv.note))];
    return <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, columnGap: 8 }}>
        {cols.map(({ link, c, lv }) => {
          const ef = effective(c!, cd, ctx);
          return <View key={link} testID={`do-${link.split('.')[1]}`} style={{ flexGrow: 1, flexBasis: 92, gap: 2 }}>
            <Text style={{ color: errOf(c!.id) ? C.red : C.textBody, fontSize: T.small }}>{c!.name}</Text>
            {lv.value !== null
              ? <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleL }, numeric]}>{`${comma(lv.value)} ${lv.unit}`}</Text>
              : ef.status === 'unable'
                ? <Pressable testID={`tc-${c!.id}-bo`} accessibilityRole="button" accessibilityLabel={`${c!.name}: Chưa đánh giá được. Chạm để bỏ`} onPress={() => setEntry(c!.id, null)} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={{ color: C.text, fontWeight: '600' }}>Chưa đánh giá được</Text>
                </Pressable>
                : <Pressable testID={`tc-${c!.id}-unable`} accessibilityRole="button" accessibilityLabel={`${c!.name}: chưa có số đo. Ghi Chưa đánh giá được`} onPress={() => setEntry(c!.id, { status: 'unable', value: null })} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={[{ color: C.textSoft, fontWeight: '700', fontSize: T.titleL }, numeric]}>–</Text>
                  <Text style={{ color: errOf(c!.id) ? C.red : C.primary, fontWeight: '600', fontSize: T.small }}>Chưa đánh giá được</Text>
                </Pressable>}
            {!common && lv.value !== null ? <Text style={{ color: C.textBody, fontSize: T.small }}>{`${SOURCE_LABEL[lv.source!]} · ${lv.note}`}</Text> : null}
          </View>;
        })}
      </View>
      {common ? <View testID="nguon-do" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="checkmark-circle" size={18} color={C.green} />
        <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>{common.replace(SOURCE_LABEL.measure_confirmed, 'Đã xác nhận')}</Text>
      </View> : null}
      {notes.map((n) => <Text key={n} testID="ghi-chu-do" style={{ color: C.textBody, fontSize: T.small }}>{`${cols.filter((x) => x.lv.value === null && x.lv.note === n).map((x) => x.c!.name).join(', ')}: ${n.charAt(0).toLowerCase()}${n.slice(1)}`}</Text>)}
    </>;
  };

  // ---- 2/6: danh sách loại mô (chấm màu, tên, tỷ lệ), độ phủ, một cảnh báo gộp ----
  const tissueRow = (c: CatalogCriterion) => {
    const code = c.link!.slice('tissue.'.length) as (typeof REGION_TISSUES)[number]['code'];
    const lv = linkedValue(c.link!, image, comp);
    const ef = effective(c, cd, ctx);
    const label = REGION_TISSUES.find((t) => t.code === code)?.label ?? c.name;
    const val = lv.value !== null ? `${comma(lv.value)}%`
      : ef.status === 'assessed' && typeof ef.value === 'number' ? `≈${ef.value}%`
      : ef.status === 'assessed' ? 'Ước lượng' : ef.status === 'no_sign' ? 'Không ghi nhận' : ef.status === 'unable' ? 'Chưa đánh giá được'
      : lv.provisional != null ? `${comma(lv.provisional)}%` : image && comp ? 'Chưa gán' : '–';
    const sub = lv.value !== null ? null : ef.status === 'assessed' ? SOURCE_LABEL.estimate : ef.status === 'empty' && lv.provisional != null ? 'Tạm tính · chưa xác nhận' : null;
    const manual = lv.value === null;
    return <View key={c.id} testID={`tieu-chi-${c.id}`} {...track('mo', c.id)} style={{ gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.divider }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 }}>
        <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: TISSUE_COLOR[code] }} />
        <Text style={{ flex: 1, color: errOf(c.id) ? C.red : C.text, fontWeight: '600' }}>{label}{c.required ? '' : <Text style={{ color: C.textSoft, fontWeight: '400', fontSize: T.small }}> (không bắt buộc)</Text>}</Text>
        <View style={{ alignItems: 'flex-end' }}>
          <Text testID={`tc-${c.id}-gia-tri`} style={[{ color: lv.value !== null || ef.status === 'assessed' ? C.text : C.textBody, fontWeight: '700', fontSize: lv.value !== null ? T.titleM : T.label }, numeric]}>{val}</Text>
          {sub ? <Text testID={`tc-${c.id}-nguon`} style={{ color: lv.provisional != null && ef.status === 'empty' ? C.amber : C.textBody, fontSize: T.caption }}>{sub}</Text> : <Text testID={`tc-${c.id}-nguon`} style={{ display: 'none' }}>{lv.value !== null ? SOURCE_LABEL.tissue_label : ''}</Text>}
        </View>
      </View>
      {/* Loại mô đã có vùng (tạm tính): xác nhận vùng mô thay vì nhập tay, tránh hai nguồn cho cùng một tỷ lệ. */}
      {manual && ef.status === 'empty' && lv.provisional == null ? <Options testID={`tc-${c.id}`} items={[{ code: 'none', label: 'Không ghi nhận' }, { code: 'estimate', label: 'Ước lượng' }, { code: 'unable', label: STATUS_LABEL.unable }]} columns={3} weights={[1.3, 1, 1.6]}
        value={null} onPick={(k) => setEntry(c.id, k === 'none' ? { status: 'no_sign', value: null, source: 'manual' } : k === 'unable' ? { status: 'unable', value: null } : { status: 'assessed', value: null, source: 'estimate' })} /> : null}
      {manual && ef.status === 'assessed' ? <PercentInput label={`Ước lượng ${label.toLowerCase()}`} testID={`tc-${c.id}-uoc-luong`} value={typeof ef.value === 'number' ? ef.value : null}
        onChange={(v) => setEntry(c.id, { status: 'assessed', value: v, source: 'estimate' })} /> : null}
      {manual && ef.status !== 'empty' ? <View style={{ flexDirection: 'row' }}><TextLink label="Đổi" accessibilityLabel={`Đổi kết quả ${label.toLowerCase()}`} onPress={() => setEntry(c.id, null)} /></View> : null}
      {prevText(c) ? <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`Lần trước: ${prevText(c)}`}</Text> : null}
      {errOf(c.id) ? <Text style={{ color: C.red, fontWeight: '600', fontSize: T.small }}>{errOf(c.id)}</Text> : null}
    </View>;
  };

  const groupBody = (code: GroupCode): ReactNode => {
    switch (code) {
      case 'size': {
        const ai = aiArea(image);
        return <>
          {ackBanner('measure')}
          {image ? <Card testID="ket-qua-do" style={{ gap: 10 }}>
            {photo(false)}
            {measureBlock()}
            {ai !== null ? <Text testID="ai-de-xuat" style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`AI đề xuất ${formatAreaDisplay(ai)} · chưa xác nhận, không dùng làm kết quả`}</Text> : null}
            <Button label="Chỉnh sửa vùng đo" icon="create-outline" variant="secondary" onPress={() => void openTool('outline')} />
          </Card> : <>{noImage}<Card style={{ gap: 10 }}>{measureBlock()}</Card></>}
          {listCard('size', crit('size').filter((c) => !c.link))}
        </>;
      }
      case 'bed': {
        const st = tissueState(image?.tissue);
        const linked = crit('bed').filter((c) => c.link);
        const left = comp ? Math.round((100 - comp.coverage) * 10) / 10 : 0;
        return <>
          {ackBanner('tissue')}
          {image ? <View onLayout={(e) => { cardY.current.mo = e.nativeEvent.layout.y; }}><Card testID="thanh-phan-nen" style={{ gap: 8 }}>
            {photo(true)}
            <SwitchRow label="Hiện vùng mô" value={showRegions} onChange={setShowRegions} />
            {st === 'draft' ? <View testID="vung-mo-chua-xac-nhan" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Chip label="Vùng mô chưa xác nhận" tone="amber" icon="alert-circle-outline" />
              <Text style={{ flex: 1, minWidth: 140, color: C.textBody, fontSize: T.small }}>Tỷ lệ là tạm tính, chưa dùng làm kết quả.</Text>
            </View> : st === 'confirmed' ? <View style={{ flexDirection: 'row' }}><Chip label="Vùng mô đã xác nhận" tone="green" icon="checkmark-circle" /></View> : null}
            {comp && st !== 'none' ? <View style={{ gap: 4 }}>
              <View accessible accessibilityLabel={`Đã gán nhãn ${comma(comp.coverage)}% diện tích vết`} style={{ height: 8, borderRadius: 4, backgroundColor: C.border, overflow: 'hidden' }}>
                <View style={{ width: `${Math.min(100, comp.coverage)}%`, height: 8, backgroundColor: st === 'confirmed' ? C.green : C.amber }} />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
                <Text testID="ty-le-da-gan" style={[{ color: C.text, fontWeight: '600' }, numeric]}>{`Đã gán nhãn ${comma(comp.coverage)}%`}</Text>
                {left >= 0.5 ? <Text testID="gan-nhan-chua-du" style={[{ color: C.textBody }, numeric]}>{`Còn ${comma(left)}% chưa gán nhãn`}</Text> : null}
              </View>
            </View> : null}
            {comp && (comp.overlap > 0 || comp.outside > 0) ? <Notice icon="layers-outline">
              {comp.overlap > 0 ? <Text testID="vung-chong-lan">{`${comma(comp.overlap)}% diện tích có hai loại mô chồng nhau (mỗi loại tính riêng).`}</Text> : null}
              {comp.overlap > 0 && comp.outside > 0 ? ' ' : null}
              {comp.outside > 0 ? <Text testID="vung-ngoai-bao">{`${comma(comp.outside)}% vùng mô nằm ngoài đường bao, không tính.`}</Text> : null}
            </Notice> : null}
            {!comp ? <Notice tone="gray">{`${linkedValue('tissue.granulation', image, comp).note}: chưa tính được tỷ lệ mô.`}</Notice> : null}
            {comp ? linked.map(tissueRow) : null}
            {st === 'none'
              ? <Button label="Gán nhãn vùng mô" icon="color-palette-outline" onPress={() => void openTool('tissue')} />
              : <Button label={st === 'draft' ? 'Kiểm tra và xác nhận vùng mô' : 'Chỉnh sửa vùng mô'} icon="create-outline" variant="secondary" onPress={() => void openTool('tissue')} />}
          </Card></View> : noImage}
          {!image || !comp ? <View onLayout={(e) => { cardY.current.mo = e.nativeEvent.layout.y; }}><Card style={{ paddingVertical: 4, gap: 0 }}>{linked.map(tissueRow)}</Card></View> : null}
          {listCard('bed', crit('bed').filter((c) => !c.link))}
        </>;
      }
      case 'exudate': case 'periwound':
        // Màn gộp (V1.0): một ảnh thu gọn ở đầu màn, không lặp lại cho nhóm thứ hai.
        return listCard(code, crit(code), !tiered || code === 'exudate' ? photo(false, true) : undefined);
      case 'symptom': {
        // Dấu hiệu đã ghi ở bước 3, 4: chỉ để tham khảo khi chọn dấu hiệu nghi nhiễm trùng, không tự điền.
        const seen = ['peri-erythema', 'peri-edema', 'peri-warmth', 'exu-type', 'exu-odor'].map((id) => {
          const c = cat.criteria.find((x) => x.id === id && x.active);
          if (!c) return null;
          const ef = effective(c, cd, ctx);
          return ef.status === 'assessed' || ef.status === 'no_sign' ? `${c.name}: ${resultText({ status: ef.status, value: ef.value, unit: ef.unit }, c)}` : null;
        }).filter(Boolean);
        const srcErr = showErrors && problems.some((x) => x.group === 'symptom' && !x.criterionId);
        return listCard('symptom', crit('symptom'), <View testID="nguon-trieu-chung" style={{ gap: 6 }}>
          <Text style={{ color: srcErr ? C.red : C.text, fontWeight: '700', fontSize: T.label }}>Nguồn thông tin</Text>
          <SelectField testID="nguon" label="Nguồn thông tin" error={srcErr} items={SYMPTOM_SOURCES.filter((s) => s.code !== 'source_unknown').map((s) => ({ code: s.code, label: s.label }))}
            value={cd.symptomSource ?? null} onPick={(k) => setCd({ ...cd, symptomSource: k as SymptomSourceCode })} />
        </View>, { 'sym-pain': '0: Không đau · 10: Đau nhất có thể', 'sym-infection': seen.length ? `Đã ghi ở bước trước: ${seen.join(' · ')}` : null });
      }
      case 'course': {
        const now = image ? linkedValue('measure.area', image).value : null;
        const nowAt = imageAt(image, records);
        const ok = prev.at && nowAt && now !== null && prev.area !== null && prev.area > 0;
        const raw = ok ? ((now! - prev.area!) / prev.area!) * 100 : null;
        const changeText = raw === null ? 'Chưa đủ dữ liệu để tính thay đổi diện tích' : Math.abs(raw) < 0.05 ? 'Diện tích không đổi' : `Diện tích ${raw < 0 ? 'giảm' : 'tăng'} ${comma(Math.round(Math.abs(raw) * 10) / 10)}%`;
        return <>
          <Card testID="so-sanh-dien-bien" style={{ gap: 10 }}>
            <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>So sánh với lần trước</Text>
            {!prev.image || !image ? <Text testID="lan-dau" style={{ color: C.textBody }}>Chưa có dữ liệu để so sánh.</Text> : <>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <CompareCol testID="so-sanh-truoc" title="Lần trước" image={prev.image} at={prev.at} area={prev.area} />
                <CompareCol testID="so-sanh-nay" title="Hiện tại" image={image} at={nowAt} area={now} />
              </View>
              <Text testID="thay-doi-dien-tich" style={[{ color: C.text, fontWeight: '700' }, numeric]}>{changeText}</Text>
            </>}
          </Card>
          {listCard('course', crit('course'))}
        </>;
      }
      default:
        return listCard(code, crit(code));
    }
  };

  /** "Đánh giá bổ sung" của một nhóm: thu gọn mặc định, không bắt buộc; mở tự động khi có giá trị sai cần sửa. */
  const extrasBlock = (g: GroupCode): ReactNode => {
    const ex = tierCriteria(cat, g, 'extra');
    if (!ex.length) return null;
    const filled = ex.filter((c) => effective(c, cd, ctx).status !== 'empty').length;
    const bad = showErrors && problems.some((x) => ex.some((c) => c.id === x.criterionId));
    const open = !!openExtras[g] || bad;
    const key = `bo-sung-${g}`;
    return <View key={key} testID={key} onLayout={(e) => { cardY.current[key] = e.nativeEvent.layout.y; }}>
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        <Disclosure icon="add-circle-outline" title="Đánh giá bổ sung" open={open}
          summary={`${ex.length} tiêu chí, không bắt buộc${filled ? ` · đã nhập ${filled}` : ''}`}
          onToggle={(next) => {
            setOpenExtras({ ...openExtras, [g]: next });
            if (next) { usage.clock.extrasOpened += 1; for (const c of ex) usage.clock.shown.add(c.id); }
          }}>
          <View style={{ gap: 0 }}>
            {ex.map((c) => c.link?.startsWith('tissue.') ? tissueRow(c)
              : <View key={c.id} {...track(key, c.id)} style={{ borderTopWidth: 1, borderTopColor: C.divider }}>{field(c)}</View>)}
          </View>
        </Disclosure>
      </Card>
    </View>;
  };

  /** Bộ ảnh của lần khám (3 đến 5 ảnh): xem cả bộ; chỉ ảnh đại diện có số đo, vùng mô. */
  const setBlock = (): ReactNode => {
    const set = setOf(data, image?.captureSetId);
    if (!set || !image) return null;
    const list = setImages(data, set);
    return <Card testID="bo-anh-phieu" style={{ gap: 8 }}>
      <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`Bộ ảnh của lần khám · ${list.length} ảnh`}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {list.map(({ image: im, seq, representative }) => <Pressable key={im.id} testID={`bo-anh-phieu-${seq}`} accessibilityRole="imagebutton"
          accessibilityLabel={`Ảnh ${seq}${representative ? ', ảnh đại diện' : ', ảnh hỗ trợ'}, xem ảnh tham khảo`} onPress={() => setViewer(list.findIndex((x) => x.image.id === im.id))}
          style={{ width: 76, gap: 2 }}>
          <View style={{ width: 76, height: 64, borderRadius: 8, overflow: 'hidden', borderWidth: representative ? 3 : 1, borderColor: representative ? C.primary : C.border, backgroundColor: C.photoPlaceholder }}>
            <Image source={im.uri ? { uri: im.uri } : DEMO_ASSETS[im.demoAsset ?? 1]} style={{ width: '100%', height: '100%' }} contentFit="cover" />
          </View>
          <Text style={[{ color: representative ? C.primary : C.textBody, fontSize: T.caption, fontWeight: representative ? '700' : '400' }, numeric]}>{representative ? `${seq} Đại diện` : `${seq} Hỗ trợ`}</Text>
        </Pressable>)}
      </View>
      <Muted>Số đo và vùng mô lấy từ ảnh đại diện. Chạm ảnh để xem tham khảo; xem ảnh bổ sung không đổi nguồn đánh giá.</Muted>
      {set.needsReconfirm ? <Notice icon="alert-circle-outline">Ảnh đại diện vừa được đổi. Kiểm tra lại số đo và vùng mô trước khi lưu.</Notice> : null}
      <Sheet visible={viewer !== null} title={viewer !== null && list[viewer] ? `Ảnh ${list[viewer].seq} · ${list[viewer].representative ? 'Ảnh đại diện' : 'Ảnh bổ sung, chỉ xem'}` : 'Ảnh tham khảo'} testID="xem-anh-tham-khao" onClose={() => { setViewer(null); setZoom(false); }}>
        {viewer !== null && list[viewer] ? <View style={{ gap: 10 }}>
          <Pressable testID="anh-tham-khao" accessibilityRole="imagebutton" accessibilityLabel={zoom ? 'Thu nhỏ ảnh' : 'Phóng to ảnh'} onPress={() => setZoom(!zoom)}
            style={{ height: 320, borderRadius: radius.m, overflow: 'hidden', backgroundColor: C.photoPlaceholder }}>
            <Image source={list[viewer].image.uri ? { uri: list[viewer].image.uri! } : DEMO_ASSETS[list[viewer].image.demoAsset ?? 1]} style={{ width: '100%', height: '100%', transform: [{ scale: zoom ? 2 : 1 }] }} contentFit="contain" />
          </Pressable>
          <Muted>{zoom ? 'Chạm ảnh để thu nhỏ.' : 'Chạm ảnh để phóng to.'} Ảnh này chỉ để tham khảo: không đổi ảnh đại diện, số đo hay mục đang nhập.</Muted>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View testID="anh-tham-khao-truoc" style={{ flex: 1 }}><Button label="Ảnh trước" icon="chevron-back" variant="secondary" disabled={viewer <= 0} onPress={() => { setViewer(viewer - 1); setZoom(false); }} /></View>
            <View testID="anh-tham-khao-sau" style={{ flex: 1 }}><Button label="Ảnh sau" icon="chevron-forward" variant="secondary" disabled={viewer >= list.length - 1} onPress={() => { setViewer(viewer + 1); setZoom(false); }} /></View>
          </View>
        </View> : null}
      </Sheet>
    </Card>;
  };

  const stepBody = (): ReactNode => {
    if (!page) return null;
    if (!tiered) return <>{step === 0 ? setBlock() : null}{groupBody(page.groups[0])}</>;
    return <>
      {step === 0 ? setBlock() : null}
      {page.groups.map((g) => <View key={g} testID={`nhom-${g}`} style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM, marginTop: 4 }}>{GROUP_TITLE[g]}</Text>
        {groupBody(g)}
        {extrasBlock(g)}
      </View>)}
    </>;
  };

  const groupIndex = (g: GroupCode | 'review') => CRITERIA_GROUPS.findIndex((x) => x.code === g);
  const jumpTo = (x: Problem) => {
    setMissingSheet(false); setShowErrors(true);
    if (x.group === 'review') { setScrollReq((r) => ({ focus: '@ke_hoach', n: (r?.n ?? 0) + 1 })); return; }
    if (x.criterionId && tiered && tierCriteria(cat, x.group, 'extra').some((c) => c.id === x.criterionId)) setOpenExtras((o) => ({ ...o, [x.group]: true }));
    void goTo(pageOf(x.group), x.criterionId ?? undefined);
  };
  const review = () => {
    const general = problems.filter((x) => x.group === 'review');
    const dates = [3, 7, 14].map((n) => ({ code: addDays(today, n), label: `${n} ngày (${fmtDate(addDays(today, n)).slice(0, 5)})` }));
    const m = (l: LinkKey) => linkedValue(l, image, comp).value;
    const dims = image ? [m('measure.length'), m('measure.width')] : [null, null];
    const area = image ? m('measure.area') : null;
    return <>
      {problems.length ? <View testID="con-thieu" style={{ gap: 8, padding: 12, borderRadius: radius.m, borderWidth: 1, borderColor: C.amber, backgroundColor: C.amberSoft }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="alert-circle" size={20} color={C.amber} />
          <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{`Còn ${problems.length} mục cần hoàn thành`}</Text>
        </View>
        <View testID="mo-con-thieu"><Button label="Kiểm tra các mục còn thiếu" variant="secondary" icon="list-outline" onPress={() => setMissingSheet(true)} /></View>
      </View> : <View testID="du-tieu-chi" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Ionicons name="checkmark-circle" size={20} color={C.green} /><Text style={{ color: C.text, fontWeight: '600' }}>Đã đủ mục bắt buộc.</Text>
      </View>}
      <Card testID="xem-lai-thong-tin" style={{ gap: 8 }}>
        <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`${p.code} · ${w.code} · ${woundShortName(w)}`}</Text>
        {image ? <AssessPhoto image={image} showRegions initiallyCollapsed caption={photoCaption(image)} /> : <Muted>Không gắn ảnh.</Muted>}
        <Text style={[{ color: C.text }, numeric]}>{`Kích thước: ${dims[0] !== null ? `${comma(dims[0])} cm` : '–'} × ${dims[1] !== null ? `${comma(dims[1])} cm` : '–'} · Diện tích: ${area !== null ? formatAreaDisplay(area) : '–'}`}</Text>
      </Card>
      {CRITERIA_GROUPS.map((g, gi) => {
        // V1.0: cốt lõi luôn hiện; tiêu chí bổ sung chỉ hiện khi đã nhập.
        const extras = tiered ? tierCriteria(cat, g.code, 'extra') : [];
        const extraFilled = extras.filter((c) => effective(c, cd, ctx).status !== 'empty');
        const items = [...crit(g.code), ...extraFilled];
        const miss = problems.filter((x) => x.group === g.code);
                const pr = groupProgress(cat, g.code, cd, ctx);
        const open = openGroups[g.code] ?? miss.length > 0;
        return <Card key={g.code} testID={`xem-lai-nhom-${gi + 1}`} style={{ gap: 0, paddingVertical: 4 }}>
          {/* Tên nhóm dùng cả bề ngang; số mục và "Chỉnh sửa" ở dòng dưới để tên không bị ép xuống ba dòng ở màn 360. */}
          <Pressable testID={`mo-nhom-${gi + 1}`} accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open} accessibilityLabel={`${g.title}, ${pr.done}/${pr.total} mục${miss.length ? `, còn thiếu ${miss.length}` : ', đủ'}. ${open ? 'Thu gọn' : 'Mở rộng'}`}
            onPress={() => setOpenGroups({ ...openGroups, [g.code]: !open })} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 }}>
            <Ionicons name={miss.length ? 'alert-circle' : 'checkmark-circle'} size={20} color={miss.length ? C.amber : C.green} />
            <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.label }}>{`${gi + 1}. ${g.title}`}</Text>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.textSoft} />
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 28 }}>
            <Text style={[{ flex: 1, color: miss.length ? C.amber : C.textBody, fontSize: T.small }, numeric]}>{`${pr.done}/${pr.total} mục${miss.length ? ` · còn thiếu ${miss.length}` : ''}`}</Text>
            <Pressable testID={`sua-nhom-${gi + 1}`} accessibilityRole="button" accessibilityLabel={`Chỉnh sửa nhóm ${g.title}`} onPress={() => void goTo(pageOf(g.code))} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}>
              <Text style={{ color: C.primary, fontWeight: '700' }}>Chỉnh sửa</Text>
            </Pressable>
          </View>
          {open ? <>
            {g.code === 'symptom' ? <ReviewRow label="Nguồn thông tin" value={cd.symptomSource ? SYMPTOM_SOURCES.find((s) => s.code === cd.symptomSource)!.label : STATUS_LABEL.empty} warn={!cd.symptomSource && miss.some((x) => !x.criterionId)} /> : null}
            {items.map((c) => {
              const ef = effective(c, cd, ctx);
              const lv = c.link ? linkedValue(c.link, image, comp) : null;
              const text = ef.status === 'empty' && lv?.provisional != null ? `Tạm tính ${comma(lv.provisional)}% · chưa xác nhận` : resultText({ status: ef.status, value: ef.value, unit: ef.unit }, c);
              return <ReviewRow key={c.id} label={c.name} value={ef.source && ef.status !== 'not_applicable' ? `${text} · ${SOURCE_LABEL[ef.source]}` : text} warn={miss.some((x) => x.criterionId === c.id)} />;
            })}
            {extras.length > extraFilled.length ? <Text testID={`bo-sung-trong-${g.code}`} style={[{ color: C.textSoft, fontSize: T.small, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.divider }, numeric]}>{`${extras.length - extraFilled.length} tiêu chí bổ sung chưa nhập (không bắt buộc)`}</Text> : null}
            {miss.filter((x) => !x.criterionId).map((x, i) => <Text key={i} style={{ color: C.amber, fontWeight: '600', fontSize: T.small, paddingVertical: 4 }}>{x.message}</Text>)}
          </> : null}
        </Card>;
      })}
      <View onLayout={(e) => { cardY.current.ke_hoach = e.nativeEvent.layout.y; }}><Card testID="ke-hoach-theo-doi" style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Theo dõi tiếp</Text>
        <Text style={{ color: general.some((x) => /hướng theo dõi/.test(x.message)) && showErrors ? C.red : C.text, fontWeight: '700' }}>Hướng theo dõi</Text>
        <Options testID="huong" items={FOLLOW_UP_PLANS.map((f) => ({ code: f.code, label: f.label }))} value={cd.followUp ?? null} onPick={(k) => setCd({ ...cd, followUp: k as FollowUpCode })} />
        <Text style={{ color: general.some((x) => /tái đánh giá/.test(x.message)) && showErrors ? C.red : C.text, fontWeight: '700' }}>Ngày tái đánh giá</Text>
        <Options testID="ngay" columns={2} items={[...dates, { code: 'undetermined', label: 'Chưa xác định' }]} value={cd.reviewDate ?? null} onPick={(k) => setCd({ ...cd, reviewDate: k })} />
        <Text style={{ color: general.some((x) => /bệnh nhân xem/.test(x.message)) && showErrors ? C.red : C.text, fontWeight: '700' }}>Cho bệnh nhân xem phiếu này</Text>
        <Options testID="chia-se" items={[{ code: 'yes', label: 'Có' }, { code: 'no', label: 'Không' }]} value={cd.visibleToPatient === undefined ? null : cd.visibleToPatient ? 'yes' : 'no'} onPick={(k) => setCd({ ...cd, visibleToPatient: k === 'yes' })} />
      </Card></View>
    </>;
  };

  const primary = step === REVIEW
    ? { label: 'Xác nhận và lưu', icon: undefined, onPress: () => void finish() }
    : fromReview ? { label: 'Về Xem lại', icon: 'arrow-forward' as const, onPress: () => void goTo(REVIEW) }
    : step === REVIEW - 1 ? { label: 'Xem lại', icon: 'eye-outline' as const, onPress: () => void goTo(REVIEW) }
    : { label: 'Tiếp tục', icon: 'chevron-forward' as const, onPress: () => void goTo(step + 1) };
  const missingByGroup = [...CRITERIA_GROUPS.map((g) => ({ code: g.code as GroupCode | 'review', title: g.title })), { code: 'review' as const, title: 'Theo dõi tiếp' }]
    .map((g) => ({ ...g, items: problems.filter((x) => x.group === g.code) })).filter((g) => g.items.length);

  return (
    <Screen scrollRef={scrollRef} header={<View>
      <Header back title="Đánh giá vết thương" subtitle={`${woundShortName(w)} · ${w.code} · ${p.code}`} />
      <View testID="dau-buoc" style={{ paddingHorizontal: 16, paddingTop: 2, paddingBottom: 4, gap: 2, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.divider }}>
        <StepBar current={step} marks={marks} onJump={(i) => void goTo(i)} items={pages} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {step < REVIEW ? <Text testID="so-buoc" style={[{ color: C.primary, fontWeight: '700', fontSize: T.label }, numeric]}>{`${step + 1}/${REVIEW}`}</Text> : <Ionicons name="eye-outline" size={18} color={C.primary} />}
          <View style={{ flex: 1 }}>
            <Text testID="ten-nhom" accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }} numberOfLines={2}>{page ? page.title : 'Xem lại đánh giá'}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 }}>
              {cat.label ? <Text testID="phien-ban-tieu-chi" style={{ color: C.textSoft, fontSize: T.caption }}>{`Bộ tiêu chí ${catalogName(cat)}`}</Text> : null}
              {savedAt && !saveFailed ? <Text testID="trang-thai-nhap" style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{savedLabel(savedAt, nowIso)}</Text> : null}
            </View>
          </View>
          <Pressable testID="menu-phieu" accessibilityRole="button" accessibilityLabel="Tùy chọn phiếu" onPress={() => setMenu(true)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="ellipsis-vertical" size={20} color={C.text} />
          </Pressable>
        </View>
      </View>
    </View>}
      footer={<View style={{ gap: 8 }}>
        {error ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text accessibilityRole="alert" testID="loi-phieu" style={{ flex: 1, color: C.red, fontWeight: '600' }}>{error}</Text>
          {saveFailed ? <TextLink label="Thử lại" onPress={() => void saveDraftOnly()} /> : null}
        </View> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Lưu nháp" variant="secondary" disabled={busy} onPress={() => void saveDraftOnly()} style={{ flexShrink: 0, paddingHorizontal: 14 }} />
          <Button key={`${step}-${fromReview}`} label={primary.label} icon={primary.icon} loading={busy && step === REVIEW} onPress={primary.onPress} style={{ flex: 1, paddingHorizontal: 10 }} />
        </View>
      </View>}>
      {editing ? <View testID="dang-sua-phieu"><Notice icon="create-outline" tone="gray">{`Đang chỉnh sửa phiếu đã lưu (phiên bản ${editing.revision ?? 1}). Lưu sẽ tạo phiên bản ${(editing.revision ?? 1) + 1}, phiên bản cũ giữ trong lịch sử.`}</Notice></View> : null}
      {srcProblem ? <View testID="nguon-anh-cu" style={{ gap: 8 }}>
        <Notice icon="alert-circle-outline">{srcProblem}</Notice>
        {currentRep && currentRep.id !== imgId ? <View testID="dung-anh-dai-dien"><Button label="Dùng ảnh đại diện hiện hành" icon="swap-horizontal" onPress={() => changeImage(currentRep.id)} /></View> : null}
      </View> : null}
      {newerCatalog ? <View testID="phien-ban-cu"><Notice icon="information-circle-outline" tone="gray">{`Danh mục đã có phiên bản ${currentCatalog(data).version}; phiếu nháp này giữ phiên bản ${cd.version}.`}</Notice></View> : null}
      {step === REVIEW ? review() : stepBody()}
      {page && problems.some((x) => x.group !== 'review' && page.groups.includes(x.group)) && showErrors ? <Text style={{ color: C.red, fontWeight: '600' }}>Nhóm này còn mục bắt buộc chưa nhập.</Text> : null}
      <Sheet visible={menu} title="Tùy chọn phiếu" testID="bang-menu" onClose={() => setMenu(false)}>
        {/* 15/12/2026: bỏ "Lưu nháp" trong menu vì chân màn đã có nút này. */}
        {image && !boundSetId ? <Button label="Đổi ảnh đánh giá" icon="images-outline" variant="secondary" onPress={() => { setMenu(false); setPickImage(true); }} /> : null}
        <View testID="bo-nhap"><Button label={draftId ? 'Bỏ phiếu nháp' : 'Bỏ phiếu này'} icon="trash-outline" variant="danger" onPress={dropDraft} /></View>
      </Sheet>
      <Sheet visible={missingSheet} title={`Còn ${problems.length} mục cần hoàn thành`} testID="bang-con-thieu" onClose={() => setMissingSheet(false)}>
        {missingByGroup.map((g) => <View key={g.code} style={{ gap: 2 }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>{g.code === 'review' ? g.title : `${groupIndex(g.code) + 1}. ${g.title}`}</Text>
          {g.items.map((x, i) => <Pressable key={i} testID={`thieu-${x.criterionId ?? `${g.code}-${i}`}`} accessibilityRole="button" accessibilityLabel={`${x.message} Chạm để mở`} onPress={() => jumpTo(x)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
            <Text style={{ flex: 1, color: C.textBody }}>{x.message}</Text>
            <Ionicons name="chevron-forward" size={16} color={C.textSoft} />
          </Pressable>)}
        </View>)}
      </Sheet>
      <Sheet visible={pickImage && !boundSetId} title="Chọn ảnh đánh giá" testID="bang-chon-anh" onClose={() => setPickImage(false)}>
        {images.slice(0, 12).map((im) => <Pressable key={im.id} testID={`chon-anh-${im.id}`} accessibilityRole="radio" accessibilityState={{ checked: im.id === imgId }} accessibilityLabel={`${im.id}, ${imageSourceLine(im, records)}${im.id === imgId ? ', đang chọn' : ''}`}
          onPress={() => changeImage(im.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderBottomWidth: 1, borderBottomColor: C.divider }}>
          <Ionicons name={im.id === imgId ? 'radio-button-on' : 'radio-button-off'} size={20} color={im.id === imgId ? C.primary : C.textSoft} />
          <View style={{ flex: 1 }}>
            <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{imageSourceLine(im, records)}</Text>
            <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{im.id}</Text>
          </View>
        </Pressable>)}
        {imgSet ? null : <Button label="Không gắn ảnh" variant="secondary" onPress={() => changeImage(null)} />}
      </Sheet>
    </Screen>
  );
}

/** Một cột so sánh: tiêu đề, ảnh cùng cỡ (chạm mở ảnh), ngày, diện tích. */
function CompareCol({ title, image, at, area, testID }: { title: string; image: WoundImage; at: string | null; area: number | null; testID: string }) {
  const source = image.uri ? { uri: image.uri } : DEMO_ASSETS[image.demoAsset ?? 1];
  const outline = image.label?.outline && image.label.outline.length >= 3 ? image.label.outline : null;
  return <View testID={testID} style={{ flex: 1, gap: 4 }}>
    <Text style={{ color: C.textBody, fontWeight: '600' }}>{title}</Text>
    <Pressable onPress={() => router.push({ pathname: '/images/[id]', params: { id: image.id } })} accessibilityRole="imagebutton" accessibilityLabel={`${title}: ảnh ${image.id}, mở ảnh`}
      style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 10, overflow: 'hidden', backgroundColor: C.photoPlaceholder }}>
      <Image source={source} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} contentFit="fill" />
      {outline ? <Svg pointerEvents="none" width="100%" height="100%" style={{ position: 'absolute', left: 0, top: 0 }} viewBox="0 0 1 1" preserveAspectRatio="none">
        <Polygon points={outline.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="#FFFFFF" strokeWidth={0.008} strokeDasharray="0.02,0.012" />
      </Svg> : null}
    </Pressable>
    <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{at ? `${fmtDate(vn(at).slice(0, 10))} · ${vn(at).slice(11, 16)}` : 'Không rõ ngày'}</Text>
    <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>{area !== null ? formatAreaDisplay(area) : 'Chưa đo'}</Text>
  </View>;
}

function ReviewRow({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.divider }}>
    <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>{label}</Text>
    <Text style={[{ flex: 1.3, color: warn ? C.amber : C.text, fontWeight: '600', fontSize: T.small }, numeric]}>{warn ? `${value} (còn thiếu)` : value}</Text>
  </View>;
}

export type { Problem };

type UsageClock = { shown: Set<string>; extrasOpened: number; activeMs: number; since: number | null };
const usageStart = (u: FormUsage | null | undefined): UsageClock => ({ shown: new Set(u?.shown ?? []), extrasOpened: u?.extrasOpened ?? 0, activeMs: u?.activeMs ?? 0, since: Date.now() });
/** Cộng dồn thời gian thao tác tới lúc này; pause = true khi ứng dụng chạy nền. */
function usageCommit(u: UsageClock, pause = false): FormUsage {
  const t = Date.now();
  if (u.since !== null) u.activeMs += Math.max(0, t - u.since);
  u.since = pause ? null : t;
  return { shown: [...u.shown], extrasOpened: u.extrasOpened, activeMs: Math.round(u.activeMs) };
}
const usageReset = (u: UsageClock, from: FormUsage | null) => { Object.assign(u, usageStart(from)); };
const stripUsage = (c: CriteriaDraft): CriteriaDraft => { const { usage: _u, ...rest } = c; void _u; return rest; };

/** Chú thích ảnh gọn: mã lần khám đứng trước ngày giờ, bỏ tiền tố "Ảnh lần khám" để không xuống ba dòng ở màn 360. */
function compactCaption(im: WoundImage, records: NonNullable<Parameters<typeof imageSourceLine>[1]>): string {
  const line = imageSourceLine(im, records);
  const code = im.visitId ? records.find((r) => r.id === im.visitId)?.code : undefined;
  const prefix = 'Ảnh lần khám · ';
  return code && line.startsWith(prefix) && line.endsWith(` · ${code}`) ? `${code} · ${line.slice(prefix.length, line.length - code.length - 3)}` : line;
}
