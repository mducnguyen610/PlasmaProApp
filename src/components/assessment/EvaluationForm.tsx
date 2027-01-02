import { AreaMethod } from '@/components/wound/AreaMethod';
import { methodOfArea } from '@/lib/wound/visits';
import { areaMethodText, isStampMethod, stampLabel } from '@/lib/wound/areaLabel';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { PhotoQualitySheet, type PhotoAnswer } from '@/components/capture/PhotoQualitySheet';
import { WoundContextLine, usePairHeading } from './WoundContextLine';
import { ExpandBadge, WoundPhotoPreview } from '@/components/images/PhotoViewer';
import { confirm, confirmDanger, notify } from '@/lib/dialog';
import { LEAVE_VISIT } from '@/lib/roles/inProgress';
import { AppIcon } from '@/components/base/AppIcon';
import { ServerDraftNotice, useDraftState } from '@/components/server/ServerDrafts';
import { OverlayPhoto } from '@/components/images/OverlayPhoto';
import { FullWoundPhoto } from '@/components/images/PhotoGallery';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AppState,
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native';

import { TissueDonut } from '@/components/wound/TissueDonut';
import { slicesOfComposition } from '@/lib/measure/tissueChart';
import { ReportPhoto, ReportResults } from '@/components/assessment/AssessmentReport';
import {
  AssessPhoto,
  CriterionField,
  PercentInput,
  SelectField,
  StepBar,
  type StepMark,
} from '@/components/assessment/CriteriaParts';
import {
  cardError,
  ChoiceGrid,
  CriterionCard,
  QuestionCard,
  QuestionSheet,
} from '@/components/assessment/QuestionCard';
import { PhotoStrip } from '@/components/assessment/PhotoStrip';
import { Guide } from '@/components/roles/HelpGuide';
import { NoAccess, useCanManage } from '@/components/roles/Guard';
import { LastPhotoCompare } from '@/components/patient/PatientCheck';
import { areaWarning } from '@/lib/assessment/plausibility';
import { Sheet } from '@/components/base/Sheet';
import { CheckRow } from '@/components/capture/CheckRow';
import { readIndependent } from '@/lib/capture/captureAssessment';
import { MEASURE_METHODS } from '@/lib/measure/measureMethod';
import { missingMeasure, confirmedArea } from '@/lib/assessment/assessmentMeasurement';
import { SetThumbnail } from '@/components/images/SetThumbnail';
import { Text } from '@/components/base/Text';
import { MenuRows } from '@/components/base/MoreMenu';
import {
  BottomActionBar,
  boxText,
  Button,
  Card,
  Chip,
  Choices,
  Field,
  Disclosure,
  Header,
  Muted,
  Notice,
  Screen,
  SwitchRow,
  TextLink,
  IdentityLine,
  TextPill,
} from '@/components/base/ui';
import { CausePicker } from './AssessmentForm';
import { Onset } from '@/components/wound/Onset';
import { readOnset, onsetText } from '@/lib/wound/woundSites';
import { causeProblem, causeText, SYMPTOM_SOURCES, type SymptomSourceCode } from '@/lib/assessment/clinicalCatalog';
import {
  aiArea,
  conditionMet,
  compareCriterion,
  reuseDescription,
  courseComparison,
  compositionOf,
  criteriaDraftsOf,
  createDraftWriter,
  draftFromAssessment,
  draftProblems,
  effective,
  pusSeen,
  groupProgress,
  imageAt,
  linkedValue,
  measureVersionOf,
  sameMeasure,
  newCriteriaDraft,
  previousOf,
  mismatches,
  resultText,
  reviewValues,
  SOURCE_LABEL,
  STATUS_LABEL,
  tissueVersionOf,
  type CriteriaDraft,
  type DraftEntry,
  type FormUsage,
  type Problem,
} from '@/lib/assessment/criteriaAssessment';
import {
  isHistoricalSource,
  assessmentSourceProblem,
  representativeOf,
  setDraft,
  setImages,
  setOf,
} from '@/lib/capture/captureSet';
import {
  assessmentPages,
  formScreens,
  activeOptions,
  catalogAt,
  GROUP_TITLE,
  CRITERIA_GROUPS,
  currentCatalog,
  groupCriteria,
  isTiered,
  isV1,
  tierCriteria,
  type CatalogCriterion,
  type GroupCode,
} from '@/lib/assessment/criteriaCatalog';
import { fmtDate, imageCode } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';

import { todayIso, useLookups, useStore } from '@/lib/store';
import { REGION_TISSUES, TISSUE_COLOR, tissueState } from '@/lib/measure/tissueRegions';
import type { EvaluationDraftRecord, WoundImage } from '@/lib/types';
import { imageSourceLine, imageWhen, woundImagesNewest, coverImage } from '@/lib/images/woundImages';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { C, numeric, radius, size, space, T } from '@/theme';

/**
 * "Đánh giá vết thương" theo danh mục tiêu chí dùng chung, từng bước: 6 màn (mỗi màn một nhóm) và màn Xem lại.
 * 15/12/2026 (tối ưu giao diện và đồng bộ dữ liệu):
 * - Đầu màn gọn: thanh 6 đoạn, "N/6 Tên nhóm", trạng thái "Đã lưu HH:MM" (chỉ sau khi lưu thành công), "Bỏ phiếu nháp" vào menu ba chấm.
 * - Quay lại (nút trên đầu màn, nút Back Android, nút lùi trình duyệt) về bước trước; từ Xem lại về bước vừa sửa hoặc 6/6; từ 1/6 rời màn
 *   (có thay đổi thì tự lưu nháp trước). Chuyển bước đưa nội dung về đầu màn.
 * - Nháp theo ảnh: mở phiếu cho ảnh A không tự thay bằng nháp của ảnh B; có nháp khác thì hỏi Tiếp tục nháp / Tạo đánh giá cho ảnh này / Hủy.
 * - Lần trước: phiếu đã xác nhận TRƯỚC mốc ảnh đang đánh giá (khác ảnh, khác lần khám); ảnh và diện tích lấy cùng một nguồn.
 * - Vùng mô chưa xác nhận: tỷ lệ chỉ "Tạm tính", không thành kết quả và không tính là đã nhập.
 * - Đổi ảnh: ảnh, lần khám đổi cùng lúc; bỏ mục của ảnh cũ (chưa đánh giá được, ước lượng tỷ lệ mô, xác nhận đã xem); đổi sang lần khám khác thì hỏi trước.
 * Tham số: imageId (ảnh vừa chụp, ảnh đã có, ảnh bệnh nhân gửi), visitId, nhap (tiếp tục đúng nháp).
 * V1.0 ghi đè, isV1: 3 màn, mỗi câu một thẻ (QuestionCard), tên màn và vị trí vết nằm trên thanh đầu, trạng thái nháp, Lưu nháp,
 * Xem ảnh và hướng dẫn nằm trong menu ba chấm. Nháp dùng danh mục cũ vẫn hiện theo bố cục cũ.
 * Bộ tiêu chí V1.0: danh mục có phân tầng dùng 3 màn gộp nhóm; mỗi nhóm hiện tiêu chí cốt lõi, tiêu chí bổ sung nằm trong
 * "Đánh giá bổ sung" thu gọn mặc định, không bắt buộc. Danh mục cũ giữ 6 màn. Phiếu ghi tiêu chí đã hiện, số lần mở phần bổ sung và
 * thời gian thao tác (không tính lúc ứng dụng chạy nền) để thống kê khảo sát. Ảnh thuộc bộ ảnh: hiện cả bộ (chỉ ảnh đại diện có số đo).
 */
const vn = (iso: string) => new Date(new Date(iso).getTime() + 420 * 60000).toISOString();
const comma = (n: number) => String(n).replace('.', ',');
const f0 = (focus: string | null) => (focus ? 150 : 0);
/** "Đã lưu nháp 16:30" (cùng ngày) hoặc "Đã lưu nháp 10/12 · 16:30". */
function savedLabel(at: string, now = new Date().toISOString()): string {
  const a = vn(at),
    b = vn(now);
  return a.slice(0, 10) === b.slice(0, 10)
    ? `Đã lưu nháp ${a.slice(11, 16)}`
    : `Đã lưu nháp ${a.slice(8, 10)}/${a.slice(5, 7)} · ${a.slice(11, 16)}`;
}

export const SAVE_PHOTOS = 'Lưu ảnh, điền phiếu sau';

export interface PendingAssessment {
  /** Nháp bộ ảnh đang giữ phiếu này. */
  draftId?: string;
  preview: import('@/lib/capture/captureRecord').CaptureRecordResult;
  criteria?: CriteriaDraft;
  ready: boolean;
  reviewKey: string;
  missingReview: string;
  focusCoverageChoice: () => void;
  photoWarnings?: string[];
  reviewSet: (retake: (key: string) => void, measureCoverage: (height: number) => void) => ReactNode;
  retake: (key: string) => void;
  completeWound?: boolean;
  unmeasured?: boolean;
  persist: (criteria: CriteriaDraft) => Promise<string>;
  /** Câu trả lời về ảnh đo đã có từ màn viền. Thiếu thì hỏi lúc lưu. */
  answer?: PhotoAnswer;
  /** Ảnh đo để hỏi chất lượng. */
  measured: { key: string; uri: string };
  finish: (quality: PhotoAnswer) => Promise<{ evaluationId: string }>;
  /** Lưu bộ ảnh vào hồ sơ khi chưa điền xong phiếu. onSaved chạy trước khi rời màn. */
  savePhotos: (onSaved: () => void) => void;
  back: (step: 'outline' | 'tissue') => void;
  pause: () => void;
}

function useTissueComposition(image?: WoundImage) {
  return useMemo(() => compositionOf(image), [image]);
}

function PhotoSetSection({
  pending,
  retake,
  measureCoverage,
}: {
  pending: PendingAssessment;
  retake: (key: string) => void;
  measureCoverage: (height: number) => void;
}) {
  return pending.reviewSet(retake, measureCoverage);
}

export default function EvaluationForm({ pending }: { pending?: PendingAssessment }) {
  const { width, height, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 365;
  // Máy thấp: câu nhắc khi lưu nằm cuối phần cuộn để chân màn không lấn nội dung.
  const low = height < 640;
  const stacked = width < 360 || fontScale > 1.15;
  const headings = usePairHeading(stacked);
  const route = useLocalSearchParams<{
    tuChup?: string;
    woundId: string;
    imageId?: string;
    nhap?: string;
    visitId?: string;
    sua?: string;
  }>();
  const {
    woundId,
    imageId: imageParam,
    visitId,
    nhap,
    sua,
    tuChup,
  } = pending
    ? {
        woundId: pending.preview.woundId,
        imageId: pending.preview.imageId,
        tuChup: '1',
        visitId: undefined,
        nhap: undefined,
        sua: undefined,
      }
    : route;
  const { data: stored, me, server, saveCriteriaDraft, finalizeCriteria, discardEvaluationDraft } = useStore();
  const { wound, patient, imagesOf } = useLookups();
  const data = pending?.preview.data ?? stored;
  const w = pending ? data.wounds.find((x) => x.id === woundId) : wound(woundId);
  const p = pending ? data.patients.find((x) => x.id === w?.patientId) : patient(w?.patientId);
  const canManage = useCanManage(p);
  const records = data.visits ?? [];
  // Ảnh bổ sung của bộ chỉ để xem tham khảo, không vào danh sách chọn nguồn đánh giá.
  const images = w
    ? woundImagesNewest(pending ? data.images.filter((i) => i.woundId === w.id) : imagesOf(w.id), w.id, records).filter(
        (i) => i.setRole !== 'supporting' && i.status !== 'excluded',
      )
    : [];
  // Mở bằng ảnh bổ sung (đường dẫn cũ): dùng ảnh đại diện hiện hành của bộ đó.
  const imageId = (() => {
    const im = imageParam ? data.images.find((i) => i.id === imageParam) : undefined;
    const st = im?.setRole === 'supporting' ? setOf(data, im.captureSetId) : undefined;
    return st ? st.representativeImageId : imageParam;
  })();
  const fromDraft = (r: EvaluationDraftRecord) => ({
    draftId: r.id as string | null,
    cd: r.criteria ? stripUsage(r.criteria) : newCriteriaDraft(currentCatalog(data)),
    usage: r.criteria?.usage ?? null,
    img: r.imageId ?? null,
    visit: r.visitId ?? images.find((im) => im.id === r.imageId)?.visitId ?? null,
    savedAt: r.criteria ? (r.updatedAt as string | null) : null,
  });
  const [init] = useState(() => {
    if (pending)
      return {
        draftId: null,
        cd: pending.criteria ? stripUsage(pending.criteria) : newCriteriaDraft(currentCatalog(data)),
        usage: pending.criteria?.usage ?? null,
        img: imageId ?? null,
        visit: null,
        savedAt: null,
        conflict: null,
      };
    const mine = criteriaDraftsOf(data, woundId, me?.id).filter((d) => !isHistoricalSource(data, d));
    const byId = nhap
      ? (data.evaluationDrafts ?? []).find(
          (x) => x.id === nhap && x.woundId === woundId && x.patientId === p?.id && x.doctorId === me?.id,
        )
      : undefined;
    if (byId) return { ...fromDraft(byId), conflict: null as EvaluationDraftRecord | null };
    // Bộ ảnh đã có phiếu chính thức: mở phiếu đó để chỉnh sửa (một phiếu có hiệu lực), không tạo phiếu độc lập.
    const editEv = sua
      ? data.evaluations.find((e) => e.id === sua && e.woundId === woundId && !!e.criteria)
      : undefined;
    const askedIm = imageId ? data.images.find((i) => i.id === imageId) : undefined;
    const st = setOf(
      data,
      editEv
        ? (data.images.find((i) => i.id === editEv.imageId)?.captureSetId ?? editEv.criteria?.captureSetId)
        : askedIm?.captureSetId,
    );
    const setActive = st?.assessmentId ? data.evaluations.find((e) => e.id === st.assessmentId) : undefined;
    const target = editEv ?? setActive;
    if (st) {
      const dr = setDraft(data, st);
      if (dr && dr.doctorId === me?.id) return { ...fromDraft(dr), conflict: null };
    }
    if (target?.criteria) {
      const repId = st ? st.representativeImageId : (target.imageId ?? null);
      return {
        draftId: null as string | null,
        cd: draftFromAssessment(target.criteria, catalogAt(data, target.criteria.catalogVersion) ?? undefined),
        usage: null as FormUsage | null,
        img: repId,
        visit: st?.visitId ?? target.visitId ?? null,
        savedAt: null as string | null,
        conflict: null,
      };
    }
    const asked = imageId && images.some((i) => i.id === imageId) ? imageId : null;
    const fresh = (img: string | null) => {
      const im = images.find((i) => i.id === img);
      return {
        draftId: null as string | null,
        cd: newCriteriaDraft(currentCatalog(data)),
        usage: null as FormUsage | null,
        img,
        visit: im ? (im.visitId ?? null) : (visitId ?? null),
        savedAt: null as string | null,
      };
    };
    if (asked) {
      // Ảnh được chỉ định (vừa chụp, vừa chọn) luôn được dùng. Nháp của chính ảnh đó thì tiếp tục; nháp của ảnh khác thì hỏi, không tự thay.
      const same = mine.find((x) => x.imageId === asked);
      if (same) return { ...fromDraft(same), conflict: null };
      return {
        ...fresh(asked),
        conflict:
          st || tuChup === '1' ? null : visitId ? (mine.find((d) => d.visitId === visitId) ?? null) : (mine[0] ?? null),
      };
    }
    // Không có mã nháp, ảnh hay lần khám là yêu cầu tạo mới, kể cả khi vết đã có nháp.
    const matching = visitId ? mine.find((d) => d.visitId === visitId) : undefined;
    if (matching) return { ...fromDraft(matching), conflict: null };
    const pick = visitId ? (images.find((i) => i.visitId === visitId)?.id ?? null) : null;
    return { ...fresh(pick), conflict: null };
  });
  const [conflict, setConflict] = useState<EvaluationDraftRecord | null>(init.conflict);
  const [cd, setCd] = useState<CriteriaDraft>(() => {
    const { entries, ...rest } = init.cd;
    const clean = { ...rest, entries: { ...entries } };
    if (pending?.completeWound && !clean.newWound) {
      const w = pending.preview.data.wounds.find((x) => x.id === pending.preview.woundId);
      clean.newWound = {
        cause: w?.cause ? { group: w.cause.group, subtype: w.cause.subtype } : {},
        onset: w?.onsetDate?.length === 10 ? w.onsetDate.split('-').reverse().join('/') : '',
      };
    }
    delete clean.followUp;
    delete clean.reviewDate;
    const previous = pending?.preview.data.images.find((i) => i.id === pending.preview.imageId);
    if (previous?.tissue?.regions.length) delete clean.tissueReason;
    else clean.tissueReason ??= previous?.capture?.tissueUnavailableReason;
    if (previous?.capture?.framing?.whole === false) {
      // Nháp cũ ghi số đo ở buồng chụp. Ưu tiên lựa chọn mới trên phiếu.
      if (!clean.independent && !clean.entries['size-area']) {
        const old = previous.independentArea;
        if (old)
          clean.independent = {
            areaText: String(old.areaCm2).replace('.', ','),
            method: old.method,
            confirmedAt: old.confirmedAt,
          };
        else if (pending?.unmeasured) clean.entries['size-area'] = { status: 'unable', value: null };
      }
    } else if (pending?.unmeasured) clean.entries['size-area'] = { status: 'unable', value: null };
    else if (pending && clean.entries['size-area']?.status === 'unable') delete clean.entries['size-area'];
    return clean;
  });
  const [imgId, setImgId] = useState<string | null>(init.img);
  const [visit, setVisit] = useState<string | null>(init.visit);
  const [draftId, setDraftId] = useState<string | null>(init.draftId);
  const [writer] = useState(() => createDraftWriter(init.draftId));
  const [savedAt, setSavedAt] = useState<string | null>(init.savedAt);
  const reviewKey = pending?.reviewKey;
  const [savedSnap, setSavedSnap] = useState(
    tuChup === '1' && !init.draftId && init.img === imageId
      ? ''
      : JSON.stringify([cd, init.img, init.visit, reviewKey]),
  ); // So với cd đã làm sạch, không phải init.cd: nếu không, mở phiếu là đã tính có thay đổi.
  const [fromReview, setFromReview] = useState(!!cd.reviewAfterRetake);
  const [returnStep, setReturnStep] = useState<number | null>(null);
  const [editIntake, setEditIntake] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [pickImage, setPickImage] = useState(false);
  const [menu, setMenu] = useState(false);
  const [guide, setGuide] = useState(false);
  const [askQuality, setAskQuality] = useState(false);
  const [missingSheet, setMissingSheet] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [changesOnly, setChangesOnly] = useState(false);
  const [folded, setFolded] = useState<Partial<Record<GroupCode, boolean>>>({});
  const [openExtras, setOpenExtras] = useState<Record<string, boolean>>({});
  // Hộp đếm thời gian, tiêu chí đã hiện: đối tượng thay đổi tại chỗ, không cần vẽ lại màn.
  const [usage] = useState(() => ({ clock: usageStart(init.usage) }));
  const [showRegions, setShowRegions] = useState(true);
  const [error, setError] = useState('');
  const [viewer, setViewer] = useState<number | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const lock = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const groupY = useRef<Record<string, number>>({});
  const cardY = useRef<Record<string, number>>({});
  const rowY = useRef<Record<string, { card: string; y: number }>>({});
  const dirty = JSON.stringify([cd, imgId, visit, reviewKey]) !== savedSnap;
  const nowIso = new Date().toISOString();
  const original = imgId ? data.images.find((i) => i.id === imgId) : undefined;
  const sectioned = original?.capture?.framing?.whole === false;
  const collecting = !!pending && sectioned;
  const [showPercent, setShowPercent] = useState(false);
  const reading = readIndependent(collecting ? cd.independent : undefined, true);
  const image: WoundImage | undefined =
    collecting && original
      ? {
          ...original,
          independentArea:
            reading.value && me
              ? {
                  areaCm2: reading.value.areaCm2,
                  method: reading.value.method,
                  source: 'independent',
                  confirmedBy: me.id,
                  confirmedAt: cd.independent?.confirmedAt ?? nowIso,
                }
              : undefined,
        }
      : original;
  const comp = useTissueComposition(original);
  // Phiếu đang chỉnh sửa (bản chính thức của bộ ảnh), nguồn ảnh còn hợp lệ không.
  // Trong lúc chụp, phiếu nằm trong nháp bộ ảnh.
  const syncKind = pending ? 'capture' : 'evaluation',
    syncId = pending ? pending.draftId : draftId;
  const sync = useDraftState(syncKind, syncId);
  const record = data.evaluationDrafts?.find((r) => r.id === draftId);
  const boundSetId = record?.captureSetId ?? image?.captureSetId;
  const historical = isHistoricalSource(data, record ?? { imageId: imgId, captureSetId: boundSetId });
  const imgSet = setOf(data, boundSetId);
  const editing = imgSet?.assessmentId ? data.evaluations.find((e) => e.id === imgSet.assessmentId) : undefined;
  const srcProblem =
    boundSetId && image?.captureSetId !== boundSetId
      ? 'Ảnh đã chọn không thuộc bộ ảnh của phiếu.'
      : image && w
        ? assessmentSourceProblem(data, { woundId: w.id, imageId: image.id, visitId: visit })
        : null;
  const currentRep = imgSet ? representativeOf(data, imgSet) : undefined;
  const cat = catalogAt(data, cd.version) ?? currentCatalog(data);
  const newerCatalog = currentCatalog(data).version !== cd.version;
  const pages = formScreens(cat);
  const REVIEW = pages.length;
  const tiered = isTiered(cat);
  /** Bộ câu hỏi từ 26/12/2026: mỗi câu một thẻ. Nháp dùng danh mục cũ giữ bố cục cũ. */
  const cards = isV1(cat);
  const crit = (g: GroupCode) => (tiered ? tierCriteria(cat, g, 'core') : groupCriteria(cat, g));
  /** Màn chứa tiêu chí; mục thiếu không gắn tiêu chí thì về màn đầu của nhóm (nguồn triệu chứng ở màn có câu đau). */
  const pageOf = (g: GroupCode, id?: string | null) =>
    Math.max(
      0,
      pages.findIndex((x) => (id ? x.has({ id, group: g }) : x.groups.includes(g))),
    );
  const onPage = (i: number, x: Problem) => pageOf(x.group, x.criterionId) === i;
  const prev = w
    ? previousOf(data, w.id, image, nowIso, visit)
    : { evaluation: undefined, image: undefined, area: null, at: null };
  const prevEval = prev.evaluation;
  // Lần trước chưa có phiếu hay số đo thì vẫn lấy ảnh để đối chiếu.
  const lastPhoto =
    pending && w
      ? (prev.image ??
        coverImage(
          data.images.filter(
            (x) =>
              x.woundId === w.id &&
              x.id !== image?.id &&
              (!image?.captureSetId || x.captureSetId !== image.captureSetId),
          ),
          w.id,
          data.visits ?? [],
        ))
      : undefined;
  const nowArea = confirmedArea(image).value;
  const hasPrevious = !!prevEval;
  const step = Math.min(Math.max(cd.step, 0), REVIEW);
  const stepBack = !conflict && step > 0;
  // Nút quay lại (đầu màn, Back Android, lùi trình duyệt): ghi yêu cầu, xử lý ở hiệu ứng bên dưới.
  const repeatRef = useRef<(() => void) | null>(null);
  const [backReq, setBackReq] = useState(0);
  const [scrollReq, setScrollReq] = useState<{ focus: string | null; n: number } | null>(null);
  const allowLeave = usePreventRemove(
    !!w && !historical && !done && !leaving && (!!pending || stepBack || dirty),
    ({ repeat }) => {
      repeatRef.current = repeat;
      setBackReq((n) => n + 1);
    },
  );
  const today = todayIso();
  const ctx = { image, hasPrevious, comp };
  const measureNow = measureVersionOf(image),
    tissueNow = tissueVersionOf(image);
  const problems = draftProblems(cat, cd, { ...ctx, today, measureNow, tissueNow });
  // Đoạn cam "còn thiếu" chỉ khi đang ở Xem lại hoặc sau khi bấm Xác nhận; khi đang nhập không báo hàng loạt.
  if (
    pending &&
    !collecting &&
    image?.capture?.framing?.whole &&
    !image.tissue?.regions.length &&
    !cd.tissueReason?.trim()
  )
    problems.unshift({ criterionId: null, group: 'bed', message: 'Gán vùng mô hoặc ghi lý do không thể khoanh vùng.' });
  if (collecting && !reading.value && !['unable', 'not_measured'].includes(cd.entries['size-area']?.status ?? '')) {
    const message = reading.error ?? 'Chọn có hoặc chưa có số đo độc lập của toàn vết.';
    const missing = problems.find((x) => x.criterionId === 'size-area');
    if (missing) missing.message = message;
    else problems.unshift({ group: 'size', criterionId: 'size-area', message });
  }
  const intake = pending?.completeWound ? cd.newWound : undefined;
  const onset = readOnset(intake?.onset ?? '', today, intake?.onsetUnknown);
  const intakeError = intake ? (causeProblem(intake.cause) ?? onset.error) : null;
  if (intakeError) problems.unshift({ group: pages[0].groups[0], criterionId: null, message: intakeError });
  const warn = showErrors || step === REVIEW;
  const marks: StepMark[] = pages.map((pg, i) => {
    const miss = problems.some((x) => onPage(i, x));
    if (miss && warn) return 'missing';
    const done = cards
      ? cat.criteria.filter((c) => c.active && pg.has(c) && effective(c, cd, ctx).status !== 'empty').length
      : pg.groups.reduce((n, g) => n + groupProgress(cat, g, cd, ctx).done, 0);
    return !miss && done > 0 && (i < step || step === REVIEW) ? 'done' : 'todo';
  });
  const errOf = (id: string) =>
    showErrors ? problems.find((x) => x.criterionId === id)?.message.replace(/^[^:]+: /, '') : undefined;
  const prior = new Map(prevEval?.criteria?.results.map((r) => [r.criterionId, r]));
  const prevText = (c: CatalogCriterion) => {
    const r = prior.get(c.id);
    if (!r || r.status === 'empty') return null;
    const text = resultText(
      r,
      catalogAt(data, r.catalogVersion)?.criteria.find((x) => x.id === c.id),
    );
    // Điểm do bác sĩ ước lượng không cùng nghĩa với điểm bệnh nhân tự báo, nên ghi rõ nguồn của lần trước.
    return c.id === 'sym-pain' && prevEval?.criteria?.symptomSource === 'doctor_exam'
      ? `${text}, bác sĩ ước lượng`
      : text;
  };

  // Tự lưu, chuyển bước và lưu phiếu phải ghi theo thứ tự, dùng cùng mã nháp
  // kể cả khi lần ghi đầu tiên chưa trả về mã.
  async function persist(next: CriteriaDraft, img = imgId, vis = visit) {
    const criteria = { ...next, usage: usageCommit(usage.clock) };
    try {
      const id = await writer.write((current) =>
        pending
          ? pending.persist(criteria)
          : saveCriteriaDraft({ woundId: w!.id, criteria, imageId: img, visitId: vis, draftId: current }),
      );
      setDraftId(id);
      setSavedAt(new Date().toISOString());
      setSavedSnap(JSON.stringify([next, img, vis, reviewKey]));
      setSaveFailed(false);
      setError('');
      return id;
    } catch (e) {
      setSaveFailed(true);
      setError(`Chưa lưu được phiếu${e instanceof Error && e.message ? `: ${e.message.replace(/[.\s]+$/, '')}` : ''}.`);
      throw e;
    }
  }

  useEffect(() => {
    if (!dirty || !canManage || !w || historical || srcProblem || conflict || busy || leaving || done || saveFailed)
      return;
    let sent = false;
    const flush = () => {
      if (sent || lock.current) return;
      sent = true;
      void persist(cd).catch(() => undefined); // Hiện lỗi và nút Thử lại ở chân màn.
    };
    const timer = setTimeout(flush, 700);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') flush();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
    // Chỉ đặt lại bộ đếm khi nội dung hoặc điều kiện ghi thay đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dirty,
    reviewKey,
    cd,
    imgId,
    visit,
    canManage,
    w,
    historical,
    srcProblem,
    conflict,
    busy,
    leaving,
    done,
    saveFailed,
  ]);

  const withAck = (d: CriteriaDraft, leavingStep: number): CriteriaDraft => {
    if (!image) return d;
    const ack = { measure: d.ack?.measure ?? null, tissue: d.ack?.tissue ?? null };
    // Lần đầu rời bước thì ghi nhận số đo, vùng mô đã xem. Đã ghi nhận mà dữ liệu đổi thì chỉ nút "Xác nhận lại" mới cập nhật.
    const left = leavingStep < REVIEW ? pages[leavingStep].groups : [];
    if (left.includes('size') && ack.measure === null) ack.measure = measureNow;
    if (left.includes('bed') && ack.tissue === null) ack.tissue = tissueNow;
    return { ...d, ack };
  };
  async function goTo(next: number, focus?: string) {
    setFolded({});
    setChangesOnly(false);
    if (next !== 0) setEditIntake(false);
    const d = withAck({ ...cd, reviewAfterRetake: undefined, step: next }, step);
    setCd(d);
    setError('');
    if (next === REVIEW) {
      setFromReview(false);
      if (step !== REVIEW) setReturnStep(step);
    } else if (step === REVIEW) setFromReview(true);
    setScrollReq((r) => ({ focus: focus ?? null, n: (r?.n ?? 0) + 1 }));
    try {
      await persist(d);
    } catch {
      /* lỗi hiện ở chân màn, có nút Thử lại */
    }
  }
  const setEntry = (id: string, e: DraftEntry | null) => {
    const entries = { ...cd.entries };
    if (e) entries[id] = e;
    else delete entries[id];
    // Nếu câu phụ bị ẩn, không cho kết quả kế thừa tự trở lại khi mở lại.
    for (const item of cat.criteria) {
      if (
        (item.applyIf?.criterionId === id || item.applyAny?.some((rule) => rule.criterionId === id)) &&
        entries[item.id]?.reusedFrom &&
        !conditionMet(item, entries)
      )
        delete entries[item.id];
    }
    setCd({ ...cd, entries });
  };
  const saveDraftOnly = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    const next = withAck(cd, step);
    setCd(next);
    try {
      await persist(next);
    } catch {
      /* đã báo */
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const openTool = async (buoc: 'outline' | 'tissue') => {
    if (!image || lock.current) return;
    if (pending) {
      lock.current = true;
      try {
        await persist(cd);
        pending.back(buoc);
      } catch {
        lock.current = false;
      }
      return;
    }
    try {
      await persist(cd);
    } catch {
      /* vẫn mở công cụ; nháp trong bộ nhớ còn nguyên */
    }
    router.push({ pathname: '/guided-capture', params: { woundId: w!.id, anh: image.id, buoc } });
  };
  const pauseCapture = async () => {
    if (!pending || lock.current) return;
    lock.current = true;
    setMenu(false);
    try {
      await persist(cd);
      setLeaving(true);
      allowLeave();
      pending.pause();
    } catch {
      lock.current = false;
    }
  };
  const savePhotos = async () => {
    if (!pending || lock.current) return;
    lock.current = true;
    setMenu(false);
    try {
      await persist(cd);
      pending.savePhotos(() => {
        setDone(true);
        allowLeave();
      });
    } catch {
      /* Lỗi lưu nháp được hiển thị tại chân phiếu. */
    } finally {
      lock.current = false;
    }
  };
  const changeImage = (id: string | null) => {
    setPickImage(false);
    if (id === imgId || (boundSetId && id !== currentRep?.id)) return;
    const im = data.images.find((i) => i.id === id);
    // Chọn ảnh từ phiếu trống không được ghi đè nháp của bộ đã có.
    const targetSet = setOf(data, im?.captureSetId);
    const existing = targetSet ? setDraft(data, targetSet) : undefined;
    if (existing && existing.id !== draftId) {
      notify('Bộ ảnh đã có phiếu chưa hoàn tất', 'Chọn ảnh khác hoặc mở phiếu của bộ ảnh này trong mục “Đánh giá”.');
      return;
    }
    // Lần khám đi theo ảnh: ảnh không thuộc lần khám nào thì bỏ lần khám cũ. Không ảnh: giữ ngữ cảnh lần khám đang mở.
    const nextVisit = im ? (im.visitId ?? null) : visit;
    const apply = () => {
      // Mục gắn với ảnh cũ (chưa đánh giá được số đo, ước lượng hay "không có" tỷ lệ mô, dấu đã xem) không mang sang ảnh mới.
      const entries = Object.fromEntries(
        Object.entries(cd.entries).filter(([cid]) => cat.criteria.find((c) => c.id === cid)?.kind !== 'linked'),
      );
      const d: CriteriaDraft = { ...cd, entries, ack: { measure: null, tissue: null } };
      setCd(d);
      setImgId(id);
      setVisit(nextVisit);
      void persist(d, id, nextVisit).catch(() => undefined);
    };
    const clinical = Object.keys(cd.entries).some((cid) => cat.criteria.find((c) => c.id === cid)?.kind !== 'linked');
    if (clinical && id !== imgId) {
      confirm(
        'Đổi ảnh đánh giá?',
        `Các mục đã nhập sẽ chuyển sang ảnh ${id}. Số đo và tỷ lệ mô sẽ lấy từ ảnh mới.`,
        apply,
        'Đổi ảnh',
        'Giữ ảnh cũ',
      );
    } else apply();
  };
  const dropDraft = () => {
    setMenu(false);
    if (lock.current) return;
    if (!writer.hasDraft()) {
      lock.current = true;
      setLeaving(true);
      allowLeave();
      router.back();
      return;
    }
    confirmDanger(
      'Bỏ phiếu chưa hoàn tất?',
      `Phần đã điền trong phiếu của ${doctorWoundName(w!, data)} sẽ bị xóa. Ảnh, số đo và vùng mô được giữ nguyên.`,
      async () => {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        try {
          const saved = await writer.drain();
          if (saved) await discardEvaluationDraft(saved);
          setDone(true);
          allowLeave();
          router.back();
        } catch (e) {
          lock.current = false;
          setBusy(false);
          notify('Chưa xóa được phiếu', e instanceof Error ? e.message : undefined);
        }
      },
      'Bỏ phiếu',
      'Giữ lại',
    );
  };
  const retakePhoto = async (key: string) => {
    if (!pending || lock.current) return;
    lock.current = true;
    try {
      await persist(cd);
      pending.retake(key);
    } catch {
      /* Lỗi lưu nháp được hiển thị tại chân phiếu. */
    } finally {
      lock.current = false;
    }
  };
  const finish = async (asked?: PhotoAnswer) => {
    const quality = asked ?? pending?.answer;
    if (pending && !pending.ready) return;
    if (lock.current) return;
    if (problems.length) {
      setShowErrors(true);
      setMissingSheet(true);
      return;
    }
    // Nháp cũ và bộ ảnh từng phần chưa trả lời ở màn viền nên hỏi lúc lưu.
    if (pending && !quality) {
      setAskQuality(true);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const id = await persist(cd);
      const r = pending ? await pending.finish(quality!) : await finalizeCriteria(id);
      setDone(true);
      allowLeave();
      router.replace({ pathname: '/evaluations/[id]', params: { id: r.evaluationId, saved: '1' } });
    } catch (e) {
      lock.current = false;
      notify(
        'Chưa lưu được phiếu',
        e instanceof Error ? e.message : 'Phần đã điền vẫn được giữ.',
        () => void finish(quality),
      );
    } finally {
      setBusy(false);
    }
  };

  // Quay lại: từ bước 2..6 về bước trước, từ Xem lại về bước vừa sửa hoặc 6/6; từ 1/6 có thay đổi thì tự lưu nháp rồi rời màn, lưu lỗi thì hỏi.
  useEffect(() => {
    if (!backReq) return;
    const t = setTimeout(() => {
      if (lock.current) return;
      const repeat = () => {
        setLeaving(true);
        setTimeout(() => repeatRef.current?.(), 0);
      };
      if (stepBack) {
        void goTo(step === REVIEW ? (returnStep ?? REVIEW - 1) : step - 1);
        return;
      }
      if (pending) {
        void openTool('outline');
        return;
      }
      void persist(cd)
        .then(repeat)
        .catch(() =>
          confirmDanger('Chưa lưu được phiếu', 'Dữ liệu vừa nhập sẽ mất nếu rời đi.', repeat, 'Rời đi', 'Ở lại'),
        );
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backReq]);
  // Chuyển bước: về đầu màn, hoặc tới đúng tiêu chí (từ danh sách mục còn thiếu).
  useEffect(() => {
    if (!scrollReq) return;
    const t = setTimeout(() => {
      const f = scrollReq.focus;
      const r = f ? rowY.current[f] : undefined;
      const group = f?.startsWith('@group:') ? (f.slice(7) as GroupCode) : cat.criteria.find((c) => c.id === f)?.group;
      const origin = r?.card.startsWith('bo-sung-') || !group ? 0 : (groupY.current[group] ?? 0);
      const y = cards
        ? r
          ? (cardY.current['cau-hoi'] ?? 0) + r.y
          : 0
        : (tiered && group ? (cardY.current.page ?? 0) : 0) + origin + (r ? (cardY.current[r.card] ?? 0) + r.y : 0);
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: false });
    }, f0(scrollReq.focus));
    return () => clearTimeout(t);
  }, [scrollReq, cat.criteria, tiered, cards]);
  // Tiêu chí đã hiện cho bác sĩ: cốt lõi của các màn đã mở (tiêu chí bổ sung chỉ khi mở "Đánh giá bổ sung").
  useEffect(() => {
    if (step < REVIEW)
      for (const g of pages[step].groups)
        for (const c of crit(g)) {
          if (pages[step].has(c) && effective(c, cd, ctx).auto !== 'condition') usage.clock.shown.add(c.id);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, cat.version, cd.entries]);
  // Thời gian thao tác: dừng khi ứng dụng chạy nền.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      const u = usage.clock;
      if (st === 'active') {
        if (u.since === null) u.since = Date.now();
      } else usageCommit(u, true);
    });
    return () => sub.remove();
  }, [usage]);
  if (!w || !p) return <NoAccess notFound />;
  if (me?.role !== 'doctor' || !canManage) return <NoAccess />;

  const identity = { patient: p, location: doctorWoundName(w, data) };

  if (historical) {
    return (
      <Screen header={<Header back title="Phiếu chưa xong" identity={identity} />}>
        <View testID="nhap-chi-xem">
          <Notice tone="gray" icon="lock-closed-outline">
            Ảnh đã được thay hoặc bị loại. Phiếu này chỉ để xem lại.
          </Notice>
        </View>
        {image && (image.uri || image.demoAsset != null) ? <ReportPhoto image={image} /> : null}
        {record && !record.criteria ? (
          <Muted>Phiếu dùng mẫu revPWAT cũ.</Muted>
        ) : (
          <ReportResults
            data={data}
            a={{ catalogVersion: cat.version, tissueCoverage: comp?.coverage, results: reviewValues(cat, cd, ctx) }}
          />
        )}
      </Screen>
    );
  }

  // ---- Nháp khác khi mở phiếu cho ảnh vừa chọn ----
  if (conflict) {
    const cn = conflict.criteria
      ? formScreens(catalogAt(data, conflict.criteria.version) ?? currentCatalog(data)).length
      : 0;
    const st = conflict.criteria
      ? conflict.criteria.step >= cn
        ? 'màn Xem lại'
        : `bước ${conflict.criteria.step + 1}/${cn}`
      : 'phiếu revPWAT cũ';
    return (
      <Screen header={<Header back title="Phiếu đánh giá" identity={identity} />}>
        <Card testID="nhap-khac" style={{ gap: space.m }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>
            Đang có phiếu khác chưa hoàn tất
          </Text>
          <Text
            style={[{ color: C.textBody }, numeric]}
          >{`${savedLabel(conflict.updatedAt, nowIso)} · ${conflict.imageId ? 'có ảnh' : 'chưa gắn ảnh'} · đang ở ${st}.`}</Text>
          {image ? (
            <AssessPhoto
              image={image}
              initiallyCollapsed
              caption={`Ảnh vừa chọn · ${compactCaption(image, records)}`}
            />
          ) : null}
          <View testID="chon-tao-moi">
            <Button label="Tạo đánh giá cho ảnh vừa chọn" icon="add" onPress={() => setConflict(null)} />
          </View>
          <View testID="chon-tiep-tuc-nhap">
            <Button
              label="Điền tiếp phiếu cũ"
              icon="create-outline"
              variant="secondary"
              onPress={() => {
                const r = fromDraft(conflict);
                usageReset(usage.clock, r.usage);
                writer.select(r.draftId);
                setCd(r.cd);
                setImgId(r.img);
                setVisit(r.visit);
                setDraftId(r.draftId);
                setSavedAt(r.savedAt);
                setSavedSnap(JSON.stringify([r.cd, r.img, r.visit, reviewKey]));
                setConflict(null);
              }}
            />
          </View>
          <View testID="chon-huy">
            <Button
              label="Hủy"
              variant="ghost"
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace({ pathname: '/wounds/[id]', params: { id: w.id } })
              }
            />
          </View>
          <Muted>Phiếu cũ được giữ nguyên.</Muted>
        </Card>
      </Screen>
    );
  }

  const page = step < REVIEW ? pages[step] : null;
  const track = (card: string, id: string) => ({
    onLayout: (e: { nativeEvent: { layout: { y: number } } }) => {
      rowY.current[id] = { card, y: e.nativeEvent.layout.y };
    },
  });
  const comparison = courseComparison(prev, image, imageAt(image, records));
  const difference = (c: CatalogCriterion) => {
    if (c.link === 'measure.area' && (comparison.percent === null || prior.get(c.id)?.value !== prev.area)) return null;
    const ef = effective(c, cd, ctx);
    const old = prior.get(c.id);

    return compareCriterion(c, ef, old, cat.version);
  };
  const historyLine = (c: CatalogCriterion) => {
    const old = prior.get(c.id);
    const label = prevText(c);
    if (!label || !old || !prevEval) return null;
    if (cards)
      return (
        <Text testID={`tc-${c.id}-lan-truoc`} style={[{ color: C.textBody, fontSize: T.small }, numeric]}>
          Lần trước: {label}
        </Text>
      );
    const ef = effective(c, cd, ctx);
    const reuse = ef.status === 'empty' ? reuseDescription(c, old, cat.version, prevEval.id) : null;
    const state = difference(c);
    const kept = state === 'same' && cd.entries[c.id]?.reusedFrom === prevEval.id;
    const delta =
      c.link?.startsWith('tissue.') &&
      state === 'changed' &&
      ef.unit === '%' &&
      typeof ef.value === 'number' &&
      typeof old.value === 'number'
        ? Math.round((ef.value - old.value) * 100) / 100
        : null;
    const change = delta ? (delta > 0 ? '+' : '') + comma(delta) + ' điểm phần trăm' : 'Đã thay đổi';
    const status =
      old.catalogVersion !== cat.version
        ? 'Khác phiên bản phiếu'
        : c.link === 'measure.area' && comparison.warning
          ? comparison.warning
          : kept
            ? 'Đã xác nhận giữ nguyên'
            : state === 'same'
              ? 'Không đổi'
              : state === 'changed'
                ? change
                : ef.status === 'empty' && !reuse
                  ? 'Chưa đánh giá'
                  : null;
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.xs,
          width: '100%',
          ...(state === 'changed' && {
            borderLeftWidth: 3,
            borderLeftColor: C.primary,
            paddingLeft: space.s,
            backgroundColor: C.primarySoft,
            paddingVertical: space.s,
          }),
        }}
      >
        <Text testID={`tc-${c.id}-lan-truoc`} style={[{ flex: 1, color: C.textBody, fontSize: T.small }, numeric]}>
          Lần trước · {label}
          {status && (
            <Text style={{ fontWeight: '700', color: state === 'changed' ? C.primary : C.text }}> · {status}</Text>
          )}
        </Text>
        {reuse && (
          <Pressable
            testID={`giu-${c.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Giữ nguyên ${c.name}, ${label}`}
            onPress={() => setEntry(c.id, reuse)}
            style={{
              minHeight: size.touch,
              justifyContent: 'center',
              maxWidth: '48%',
            }}
          >
            <TextPill small label="Giữ nguyên" />
          </Pressable>
        )}
      </View>
    );
  };
  const field = (c: CatalogCriterion, extraNote?: string | null) => {
    const ef = effective(c, cd, ctx);
    if (ef.auto === 'condition' || ef.auto === 'first') return null;
    return (
      <CriterionField
        key={c.id}
        c={c}
        ef={ef}
        onChange={(e) => setEntry(c.id, e)}
        error={errOf(c.id)}
        previous={historyLine(c)}
        extraNote={extraNote}
      />
    );
  };
  /** Một thẻ cho các tiêu chí của nhóm (không thẻ lồng), có thể mở đầu bằng ảnh thu gọn. */
  const listCard = (key: string, items: CatalogCriterion[], top?: ReactNode, notes?: Record<string, string | null>) =>
    !items.length && !top ? null : (
      <View
        key={key}
        onLayout={(e) => {
          cardY.current[key] = e.nativeEvent.layout.y;
        }}
      >
        <Card style={{ paddingVertical: space.xs, paddingHorizontal: space.m, gap: 0 }}>
          {top ? <View style={{ paddingTop: space.s, paddingBottom: space.xs }}>{top}</View> : null}
          {items.map((c, i) => (
            <View
              key={c.id}
              {...track(key, c.id)}
              style={{ borderTopWidth: i || top ? 1 : 0, borderTopColor: C.divider }}
            >
              {field(c, notes?.[c.id])}
            </View>
          ))}
        </Card>
      </View>
    );

  const noImage = () => (
    <Card testID="chua-co-anh" style={{ gap: space.s }}>
      <Text style={{ color: C.text, fontWeight: '700' }}>Chưa gắn ảnh đánh giá</Text>
      <Button
        variant="secondary"
        label="Chụp ảnh mới"
        icon="camera-outline"
        onPress={() => {
          void persist(cd).catch(() => undefined);
          router.push({ pathname: '/guided-capture', params: { woundId: w.id, tu: 'ho-so' } });
        }}
      />
      {images.length ? (
        <Button label="Chọn ảnh đã có" variant="secondary" icon="images-outline" onPress={() => setPickImage(true)} />
      ) : null}
      {measureBlock()}
    </Card>
  );

  const ackBanner = (kind: 'measure' | 'tissue') => {
    const changed =
      kind === 'measure'
        ? cd.ack?.measure != null && !sameMeasure(cd.ack.measure, image)
        : cd.ack?.tissue != null && cd.ack.tissue !== tissueNow;
    if (!changed || !image) return null;
    return (
      <View
        testID={`xac-nhan-lai-${kind}`}
        style={{
          gap: space.s,
          padding: space.m,
          borderRadius: radius.m,
          borderWidth: 1,
          borderColor: C.amber,
          backgroundColor: C.amberSoft,
        }}
      >
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <AppIcon name="refresh-outline" size={20} color={C.amber} />
          <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>
            {kind === 'measure'
              ? 'Vùng đo đã thay đổi. Kiểm tra lại diện tích.'
              : 'Vùng mô đã thay đổi. Kiểm tra lại tỷ lệ.'}
          </Text>
        </View>
        <Button
          label="Xác nhận lại"
          icon="checkmark"
          variant="secondary"
          onPress={() =>
            setCd({
              ...cd,
              ack: {
                measure: kind === 'measure' ? measureNow : (cd.ack?.measure ?? null),
                tissue: kind === 'tissue' ? tissueNow : (cd.ack?.tissue ?? null),
              },
            })
          }
        />
      </View>
    );
  };

  const photoCaption = (im: WoundImage) => compactCaption(im, records);
  const photo = (regions: boolean, collapsed = false, summary?: ReactNode) =>
    image ? (
      <AssessPhoto
        image={image}
        showRegions={regions && showRegions}
        caption={photoCaption(image)}
        initiallyCollapsed={collapsed}
        summary={summary}
        right={boundSetId ? undefined : <TextLink label="Đổi ảnh" onPress={() => setPickImage(true)} />}
      />
    ) : null;

  const updateIndependent = (
    value: CriteriaDraft['independent'],
    status: 'not_measured' | 'unable' = 'not_measured',
  ) => {
    const entries = { ...cd.entries };
    if (value) delete entries['size-area'];
    else entries['size-area'] = { status, value: null };
    setCd({
      ...cd,
      entries,
      independent: value,
      independentReason: !value && status === 'unable' ? cd.independentReason : undefined,
      ack: { measure: null, tissue: cd.ack?.tissue ?? null },
    });
  };
  const independentQuestion = () => {
    const field = cd.independent;
    const absent = cd.entries['size-area']?.status;
    const chooseAbsent = (status: 'not_measured' | 'unable') => {
      const apply = () => updateIndependent(undefined, status);
      if (field?.areaText.trim())
        confirmDanger('Bỏ số đo độc lập?', 'Diện tích sẽ được để trống.', apply, 'Bỏ số đo', 'Giữ lại');
      else apply();
    };
    return (
      <View testID="so-do-doc-lap" style={{ gap: space.s }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>Số đo độc lập của toàn vết</Text>
        <Muted>Không cộng diện tích các phần.</Muted>
        <View
          style={{ flexDirection: 'row', gap: space.s }}
          accessibilityRole="radiogroup"
          accessibilityLabel="Số đo độc lập"
        >
          {(['measured', 'not_measured', 'unable'] as const).map((status) => {
            const label = status === 'measured' ? 'Có số đo' : status === 'unable' ? 'Không thể đo' : 'Chưa có số đo';
            const on = status === 'measured' ? !!field : !field && absent === status;
            return (
              <Pressable
                key={status}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={label}
                onPress={() => {
                  if (!on) {
                    if (status === 'measured') updateIndependent({ areaText: '', method: '' });
                    else chooseAbsent(status);
                  }
                }}
                style={{
                  flex: 1,
                  minHeight: 52,
                  paddingVertical: space.s,
                  paddingHorizontal: space.xs,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: on ? 2 : 1,
                  borderRadius: radius.s,
                  borderColor: on ? C.primary : C.border,
                  backgroundColor: on ? C.primarySoft : C.card,
                }}
              >
                {on && <AppIcon name="checkmark-circle" size={16} color={C.primary} />}
                <Text
                  style={{
                    color: on ? C.primary : C.text,
                    fontWeight: on ? '700' : '500',
                    fontSize: T.small,
                    textAlign: 'center',
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {!field && absent === 'unable' && (
          <Field
            label="Lý do không thể đo"
            optional
            value={cd.independentReason ?? ''}
            onChangeText={(independentReason) => setCd({ ...cd, independentReason })}
          />
        )}
        {field && (
          <>
            <Field
              label="Diện tích toàn vết (cm²)"
              keyboardType="decimal-pad"
              placeholder="Ví dụ 5,5"
              value={field.areaText}
              onChangeText={(areaText) => updateIndependent({ areaText, method: field.method })}
            />
            {prev.image?.independentArea && !field.method && (
              <Muted>Lần trước dùng {prev.image.independentArea.method}</Muted>
            )}
            <Text style={{ color: C.text, fontWeight: '600' }}>Phương pháp đo</Text>
            <Choices
              value={field.method}
              options={MEASURE_METHODS.map((value) => ({
                value,
                label: value === 'Phần mềm đo trên ảnh' ? 'Phần mềm đo trên ảnh toàn vết khác' : value,
              }))}
              onChange={(method) => updateIndependent({ areaText: field.areaText, method })}
            />
            <Muted>Khi lưu phiếu, bạn xác nhận đây là số đo độc lập của toàn vết.</Muted>
          </>
        )}
        {(errOf('size-area') || (field?.confirmedAt && reading.error)) && (
          <Text accessibilityRole="alert" style={{ color: C.red }}>
            {reading.error ?? errOf('size-area')}
          </Text>
        )}
      </View>
    );
  };
  const measureBlock = () => {
    const c = cat.criteria.find((x) => x.active && x.link === 'measure.area');
    if (!c) return null;
    if (collecting)
      return (
        <>
          {independentQuestion()}
          {historyLine(c)}
        </>
      );
    const lv = linkedValue('measure.area', image, comp);
    const unable = effective(c, cd, ctx).status === 'unable';
    const note = missingMeasure(image, 'measure.area');
    if (pending && lv.value !== null)
      return (
        <View testID="do-area" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>Diện tích {formatAreaDisplay(lv.value)}</Text>
          <View testID="nguon-do">
            <AreaMethod method={image && isStampMethod(methodOfArea(image)) ? methodOfArea(image) : 'Đo độc lập'} />
          </View>
          {historyLine(c)}
        </View>
      );
    const detail = ![
      'Chưa có ảnh đánh giá',
      'Chưa có số đo',
      'Chưa xác nhận diện tích',
      'Ảnh không dùng để đo',
    ].includes(lv.note);
    return (
      <>
        <View testID="do-area" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
          <Text
            accessibilityRole="header"
            style={{ color: errOf(c.id) ? C.red : C.text, fontSize: T.label, fontWeight: '700' }}
          >
            {c.name}
          </Text>
          {lv.value !== null ? (
            <Text style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM, flexShrink: 1 }, numeric]}>
              {formatAreaDisplay(lv.value)}
            </Text>
          ) : (
            <Pressable
              testID={`tc-${c.id}-${unable ? 'bo' : 'unable'}`}
              accessibilityRole="button"
              accessibilityLabel={
                unable ? `${c.name}: Không thể đo. Chạm để bỏ` : `${c.name}: ${note}. Ghi không thể đo`
              }
              onPress={() => setEntry(c.id, unable ? null : { status: 'unable', value: null })}
              style={{ minHeight: 48, alignItems: 'flex-start', gap: space.xs, justifyContent: 'center' }}
            >
              {(image || unable) && (
                <Text style={{ color: errOf(c.id) ? C.red : C.textBody, fontSize: T.small }}>
                  {unable ? 'Không thể đo' : note}
                </Text>
              )}
              <TextPill small label={unable ? 'Bỏ chọn' : 'Ghi nhận không thể đo'} />
            </Pressable>
          )}
        </View>
        {historyLine(c)}
        {lv.value !== null && lv.source ? (
          <View testID="nguon-do" style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <AppIcon
              name={isStampMethod(lv.note) ? 'information-circle-outline' : 'checkmark-circle'}
              size={20}
              color={isStampMethod(lv.note) ? C.amber : C.green}
            />
            <View style={{ flex: 1, gap: space.xs }}>
              <Text style={{ color: C.textBody, fontSize: T.small }}>
                {isStampMethod(lv.note)
                  ? stampLabel(lv.note)
                  : lv.source === 'measure_confirmed'
                    ? 'Đã xác nhận'
                    : SOURCE_LABEL[lv.source]}
              </Text>
              {lv.note && lv.note !== 'Đã xác nhận' && !isStampMethod(lv.note) ? (
                <Text style={{ color: C.textBody, fontSize: T.small }}>{lv.note}</Text>
              ) : null}
            </View>
          </View>
        ) : detail ? (
          <Text testID="ghi-chu-do" style={{ color: C.textBody, fontSize: T.small }}>
            {lv.note}
          </Text>
        ) : null}
        {low && saveNote}
      </>
    );
  };

  // ---- 2/6: danh sách loại mô (chấm màu, tên, tỷ lệ), độ phủ, một cảnh báo gộp ----
  const tissueCriteria = cat.criteria.filter((c) => c.active && c.link?.startsWith('tissue.'));
  // Chưa có vùng mô trên ảnh thì hỏi một lần "Thấy loại mô nào?". Đã vẽ vùng thì mỗi loại hiện tỷ lệ lấy từ vùng đó.
  const pickTissues =
    sectioned ||
    tissueCriteria.every((c) => {
      const lv = linkedValue(c.link!, image, comp);
      return lv.value === null && lv.provisional == null;
    });
  /** So tỷ lệ với lần trước, chỉ khi hai lần đều có số. */
  const tissueBars = (c: CatalogCriterion) => {
    const ef = effective(c, cd, ctx),
      old = prior.get(c.id);
    const code = c.link!.slice('tissue.'.length) as (typeof REGION_TISSUES)[number]['code'];
    if (
      !difference(c) ||
      ef.unit !== '%' ||
      typeof old?.value !== 'number' ||
      typeof ef.value !== 'number' ||
      Math.min(old.value, ef.value) < 0 ||
      Math.max(old.value, ef.value) > 100
    )
      return null;
    return (
      <View testID={`ty-le-${c.id}`} style={{ gap: space.xxs }}>
        {[old.value, ef.value].map((v, index) => (
          <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>{index ? 'Hiện tại' : 'Lần trước'}</Text>
            <Text style={[{ color: C.textBody, fontSize: T.small, fontWeight: '600' }, numeric]}>{comma(v)}%</Text>
            <View
              style={{
                flex: 2,
                height: space.s,
                backgroundColor: C.surfaceMuted,
                borderRadius: radius.s,
                overflow: 'hidden',
              }}
            >
              <View
                style={{ height: '100%', width: `${v}%`, backgroundColor: index ? TISSUE_COLOR[code] : C.textSoft }}
              />
            </View>
          </View>
        ))}
      </View>
    );
  };
  const tissuePicker = (container = 'mo') => {
    const items = tissueCriteria;
    const unable = items.every((c) => cd.entries[c.id]?.status === 'unable');
    const anyPicked = items.some((c) => cd.entries[c.id]?.status === 'assessed');
    // Từng phần cho phép chỉ ghi "có", toàn vết cần tỷ lệ ước lượng.
    const picked: DraftEntry = sectioned
      ? { status: 'assessed', value: true, source: 'manual' }
      : { status: 'assessed', value: null, source: 'estimate' };
    const toggle = (id?: string) => {
      const entries = { ...cd.entries };
      for (const c of items) {
        if (!id && !unable) entries[c.id] = { status: 'unable', value: null };
        else if (c.id === id && entries[id]?.status !== 'assessed') entries[id] = picked;
        else if (!id || c.id === id || entries[c.id]?.status === 'unable') delete entries[c.id];
      }
      const apply = () => setCd({ ...cd, entries });
      if (!id && !unable && anyPicked) {
        confirmDanger(
          'Bỏ đánh giá mô đã nhập?',
          'Các loại mô và tỷ lệ đã nhập sẽ được thay bằng “Không thể đánh giá”.',
          apply,
          'Bỏ đánh giá',
          'Giữ lại',
        );
      } else apply();
    };
    const nameOf = (c: CatalogCriterion) => REGION_TISSUES.find((t) => c.link === 'tissue.' + t.code)?.label ?? c.name;
    return (
      <View testID="chon-loai-mo" style={{ gap: space.xs }}>
        <Muted>Chọn mọi loại thấy được. Loại bỏ trống không tính là 0%.</Muted>
        {items.map((c) => {
          const label = nameOf(c),
            entry = cd.entries[c.id];
          const on = entry?.status === 'assessed';
          // Tiêu chí bắt buộc không được chọn vẫn cần bác sĩ tự xác nhận là không ghi nhận.
          const askNone =
            !sectioned &&
            c.required &&
            !on &&
            (entry?.status === 'no_sign' || (effective(c, cd, ctx).status === 'empty' && (anyPicked || !!errOf(c.id))));
          return (
            <View key={c.id} testID={`tieu-chi-${c.id}`} {...track(container, c.id)} style={{ gap: space.xs }}>
              <CheckRow on={on} label={label} onPress={() => toggle(c.id)} />
              {on && (!sectioned || showPercent || typeof entry.value === 'number') && (
                <PercentInput
                  label={`Ước lượng ${label.toLowerCase()}`}
                  testID={`tc-${c.id}-uoc-luong`}
                  value={typeof entry.value === 'number' ? entry.value : null}
                  onChange={(v) =>
                    setEntry(c.id, v == null ? picked : { status: 'assessed', value: v, source: 'estimate' })
                  }
                />
              )}
              {askNone && (
                <View style={{ paddingLeft: space.xl }}>
                  <CheckRow
                    on={entry?.status === 'no_sign'}
                    label={`Không ghi nhận ${label.toLowerCase()}`}
                    onPress={() =>
                      setEntry(
                        c.id,
                        entry?.status === 'no_sign' ? null : { status: 'no_sign', value: null, source: 'manual' },
                      )
                    }
                  />
                </View>
              )}
              {historyLine(c)}
              {tissueBars(c)}
              {errOf(c.id) && <Text style={{ color: C.red, fontWeight: '600', fontSize: T.small }}>{errOf(c.id)}</Text>}
            </View>
          );
        })}
        <CheckRow on={unable} label="Không thể đánh giá mô" onPress={() => toggle()} />
        {sectioned && !showPercent && anyPicked && (
          <Button variant="ghost" label="Ước lượng tỷ lệ (tùy chọn)" onPress={() => setShowPercent(true)} />
        )}
      </View>
    );
  };
  const tissueRow = (c: CatalogCriterion, container = 'mo') => {
    const code = c.link!.slice('tissue.'.length) as (typeof REGION_TISSUES)[number]['code'];
    const lv = linkedValue(c.link!, image, comp);
    const ef = effective(c, cd, ctx);
    const label = REGION_TISSUES.find((t) => t.code === code)?.label ?? c.name;
    const val =
      lv.value !== null
        ? `${comma(lv.value)}%`
        : ef.status === 'assessed' && typeof ef.value === 'number'
          ? `≈${ef.value}%`
          : ef.status === 'assessed'
            ? 'Ước lượng'
            : ef.status === 'no_sign'
              ? 'Không ghi nhận'
              : ef.status === 'unable'
                ? 'Không thể đánh giá'
                : lv.provisional != null
                  ? `${comma(lv.provisional)}%`
                  : image && comp
                    ? 'Chưa gán'
                    : '–';
    const sub =
      lv.value !== null
        ? null
        : ef.status === 'assessed'
          ? SOURCE_LABEL[ef.source ?? 'estimate']
          : ef.status === 'empty' && lv.provisional != null
            ? 'Tạm tính · chưa xác nhận'
            : null;
    const manual = lv.value === null;
    const implicit = !cd.entries[c.id] && ef.status === 'unable';
    return (
      <View
        key={c.id}
        testID={`tieu-chi-${c.id}`}
        {...track(container, c.id)}
        style={{ gap: space.xs, paddingVertical: space.xs, borderTopWidth: 1, borderTopColor: C.divider }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 36 }}>
          <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: TISSUE_COLOR[code] }} />
          <Text style={{ flex: 1, color: errOf(c.id) ? C.red : C.text, fontWeight: '600' }}>
            {label}
            {c.required ? (
              ''
            ) : (
              <Text style={{ color: C.textSoft, fontWeight: '400', fontSize: T.small }}> · Tùy chọn</Text>
            )}
          </Text>
          <View style={{ alignItems: 'flex-end', maxWidth: '46%' }}>
            <Text
              testID={`tc-${c.id}-gia-tri`}
              style={[
                {
                  color: lv.value !== null || ef.status === 'assessed' ? C.text : C.textBody,
                  fontWeight: '700',
                  fontSize: lv.value !== null ? T.titleM : T.label,
                },
                numeric,
              ]}
            >
              {val}
            </Text>
            {sub ? (
              <Text
                testID={`tc-${c.id}-nguon`}
                style={{
                  color: lv.provisional != null && ef.status === 'empty' ? C.amber : C.textBody,
                  fontSize: T.caption,
                }}
              >
                {sub}
              </Text>
            ) : (
              <Text testID={`tc-${c.id}-nguon`} style={{ color: C.textSoft, fontSize: T.caption }}>
                {lv.value !== null ? SOURCE_LABEL.tissue_label : ''}
              </Text>
            )}
          </View>
        </View>
        {/* Chỉ dùng số tạm tính sau khi bác sĩ chọn dùng tỷ lệ đã vẽ. */}
        {manual && (ef.status === 'empty' || implicit) ? (
          <SelectField
            label={label}
            placeholder={implicit ? 'Đổi kết quả' : 'Chọn kết quả'}
            testID={`tc-${c.id}`}
            items={[
              { code: 'none', label: 'Không ghi nhận' },
              { code: 'estimate', label: 'Ước lượng' },
              { code: 'unable', label: STATUS_LABEL.unable },
            ]}
            value={null}
            onPick={(k) =>
              setEntry(
                c.id,
                k === 'none'
                  ? { status: 'no_sign', value: null, source: 'manual' }
                  : k === 'unable'
                    ? { status: 'unable', value: null }
                    : { status: 'assessed', value: null, source: 'estimate' },
              )
            }
          />
        ) : null}
        {manual && ef.status === 'assessed' && ef.source !== 'region_estimate' ? (
          <PercentInput
            label={`Ước lượng ${label.toLowerCase()}`}
            testID={`tc-${c.id}-uoc-luong`}
            value={typeof ef.value === 'number' ? ef.value : null}
            onChange={(v) => setEntry(c.id, { status: 'assessed', value: v, source: 'estimate' })}
          />
        ) : null}
        {manual && !implicit && ef.status !== 'empty' ? (
          <View style={{ flexDirection: 'row' }}>
            <TextLink
              label="Đổi"
              accessibilityLabel={`Đổi kết quả ${label.toLowerCase()}`}
              onPress={() => setEntry(c.id, null)}
            />
          </View>
        ) : null}
        {historyLine(c)}
        {tissueBars(c)}
        {errOf(c.id) ? <Text style={{ color: C.red, fontWeight: '600', fontSize: T.small }}>{errOf(c.id)}</Text> : null}
      </View>
    );
  };

  const groupBody = (code: GroupCode): ReactNode => {
    switch (code) {
      case 'size': {
        const ai = sectioned ? null : aiArea(image);
        const stamp =
          !image?.stampReview?.accepted &&
          image?.frameFit === 'within' &&
          image.stamp?.status === 'stamp_unvalidated' &&
          !image.stamp.invalidatedAt
            ? (image.stampEstimate?.areaCm2 ?? null)
            : null;
        return (
          <>
            {ackBanner('measure')}
            {image ? (
              <Card testID="ket-qua-do" style={{ gap: space.s, padding: space.m }}>
                {tiered && setBlock(true)}
                {image?.capture?.tissueUnavailableReason && (
                  <Muted>Chưa gán vùng mô do {image.capture.tissueUnavailableReason}</Muted>
                )}
                {!boundSetId && linkedValue('measure.area', image, comp).value !== null ? (
                  photo(true, true, measureBlock())
                ) : (
                  <>
                    {!boundSetId ? photo(true, true) : null}
                    {measureBlock()}
                  </>
                )}
                {stamp !== null || ai !== null ? (
                  <View
                    testID="uoc-tinh-tham-khao"
                    style={{ backgroundColor: C.surfaceMuted, padding: space.m, borderRadius: radius.m, gap: space.s }}
                  >
                    <Text style={{ color: C.textBody, fontSize: T.small, fontWeight: '600' }}>
                      Tham khảo · Chưa kiểm chứng
                    </Text>
                    {stamp !== null ? (
                      <Text
                        testID="tham-khao-tem"
                        style={[{ color: C.text, fontWeight: '700' }, numeric]}
                      >{`Theo tem và đường viền đã lưu: ${formatAreaDisplay(stamp)}`}</Text>
                    ) : null}
                    {ai !== null ? (
                      <Text
                        testID="ai-de-xuat"
                        style={[{ color: C.textBody, fontSize: T.small }, numeric]}
                      >{`AR theo viền tự động: ${formatAreaDisplay(ai)}`}</Text>
                    ) : null}
                  </View>
                ) : null}
                {sectioned ? (
                  !pending && (
                    <Muted>
                      {original?.capture?.framing?.mode === 'planes'
                        ? '5 ảnh của hai mặt. Diện tích từng mặt xem ở trang ảnh. Chỉ dùng số đo độc lập cho toàn vết.'
                        : '5 ảnh chụp từng phần. Chỉ dùng số đo độc lập cho toàn vết.'}
                    </Muted>
                  )
                ) : (
                  <TextLink
                    label={
                      image.label?.outline || image.verification?.status === 'match'
                        ? 'Chỉnh đường viền'
                        : 'Khoanh vết thương'
                    }
                    onPress={() => void openTool('outline')}
                  />
                )}
              </Card>
            ) : (
              noImage()
            )}
            {listCard(
              'size',
              crit('size').filter((c) => !c.link),
            )}
          </>
        );
      }
      case 'bed': {
        const st = tissueState(image?.tissue);
        const linked = crit('bed').filter((c) => c.link);
        const left = comp ? Math.round((100 - comp.coverage) * 10) / 10 : 0;
        return (
          <>
            {ackBanner('tissue')}
            {image ? (
              <View
                onLayout={(e) => {
                  cardY.current.mo = e.nativeEvent.layout.y;
                }}
              >
                <Card testID="thanh-phan-nen" style={{ gap: space.s }}>
                  <Text style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>
                    {pickTissues ? 'Thấy loại mô nào?' : 'Nền vết thương'}
                  </Text>
                  {st === 'draft' ? (
                    <View
                      testID="vung-mo-chua-xac-nhan"
                      style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}
                    >
                      <Chip label="Vùng mô chưa xác nhận" tone="amber" icon="alert-circle-outline" />
                      <Text style={{ flex: 1, minWidth: 140, color: C.textBody, fontSize: T.small }}>
                        Tỷ lệ tạm tính từ các vùng đã khoanh. Cần xác nhận trước khi sử dụng.
                      </Text>
                    </View>
                  ) : st === 'confirmed' ? (
                    <View style={{ flexDirection: 'row' }}>
                      <Chip label="Vùng mô đã xác nhận" tone="green" icon="checkmark-circle" />
                    </View>
                  ) : null}
                  {comp && st !== 'none' ? (
                    <View style={{ gap: space.xs }}>
                      <Text testID="ty-le-da-gan" style={[{ color: C.text, fontWeight: '600' }, numeric]}>
                        Đã khoanh {comma(comp.coverage)}% diện tích vết thương
                      </Text>
                      {left > 0 && <Muted>Chưa phân loại · {comma(left)}%</Muted>}
                      {!!comp.pct.tissue_unknown && <Muted>Khác / không rõ · {comma(comp.pct.tissue_unknown)}%</Muted>}
                    </View>
                  ) : null}
                  {comp && (comp.overlap > 0 || comp.outside > 0) ? (
                    <Notice icon="layers-outline">
                      {comp.overlap > 0 ? (
                        <Text testID="vung-chong-lan">{`${comma(comp.overlap)}% diện tích có hai loại mô chồng nhau (mỗi loại tính riêng).`}</Text>
                      ) : null}
                      {comp.overlap > 0 && comp.outside > 0 ? ' ' : null}
                      {comp.outside > 0 ? (
                        <Text testID="vung-ngoai-bao">{`${comma(comp.outside)}% vùng mô nằm ngoài bờ vết thương. Phần này không tính vào tỷ lệ.`}</Text>
                      ) : null}
                    </Notice>
                  ) : null}
                  {!comp && !sectioned ? (
                    <Notice tone="gray">{`${linkedValue('tissue.granulation', image, comp).note}: chưa tính được tỷ lệ mô.`}</Notice>
                  ) : null}
                  {pending &&
                    !sectioned &&
                    comp &&
                    !comp.overlap &&
                    !comp.outside &&
                    comp.coverage > 0 &&
                    st === 'draft' &&
                    cat.criteria.some(
                      (c) =>
                        c.active &&
                        c.link?.startsWith('tissue.') &&
                        !cd.entries[c.id] &&
                        (linkedValue(c.link!, image, comp).provisional ?? 0) > 0,
                    ) && (
                      <Button
                        variant="secondary"
                        label="Dùng tỷ lệ đã vẽ cho mục còn trống"
                        onPress={() => {
                          const entries = { ...cd.entries };
                          for (const c of cat.criteria.filter((c) => c.active && c.link?.startsWith('tissue.'))) {
                            const v = linkedValue(c.link!, image, comp).provisional;
                            if (!entries[c.id] && v != null && v > 0)
                              entries[c.id] = { status: 'assessed', value: v, source: 'region_estimate' };
                          }
                          setCd({ ...cd, entries });
                        }}
                      />
                    )}
                  {pickTissues ? tissuePicker() : comp ? linked.map((c) => tissueRow(c)) : null}
                  {sectioned ? null : st === 'none' ? (
                    <Button
                      variant="secondary"
                      label="Khoanh vùng mô trên ảnh"
                      icon="color-palette-outline"
                      onPress={() => void openTool('tissue')}
                    />
                  ) : (
                    <Button
                      label={st === 'draft' ? 'Chỉnh vùng mô' : 'Chỉnh sửa vùng mô'}
                      icon="create-outline"
                      variant="secondary"
                      onPress={() => void openTool('tissue')}
                    />
                  )}
                  {pending && !sectioned && st === 'none' && (
                    <>
                      <CheckRow
                        label="Không thể khoanh vùng mô"
                        on={cd.tissueReason != null}
                        onPress={() => setCd({ ...cd, tissueReason: cd.tissueReason == null ? '' : undefined })}
                      />
                      {!!cd.tissueReason?.trim() && (
                        <Muted>Giữ các kết quả đã nhập. Mục mô còn trống sẽ ghi “Không thể đánh giá”.</Muted>
                      )}
                      {cd.tissueReason != null && (
                        <Field
                          label="Lý do"
                          placeholder="Nhập lý do"
                          value={cd.tissueReason}
                          onChangeText={(tissueReason) => setCd({ ...cd, tissueReason })}
                        />
                      )}
                    </>
                  )}
                </Card>
              </View>
            ) : null}
            {!sectioned && (pickTissues ? !image : !comp) ? (
              <View
                onLayout={(e) => {
                  cardY.current.mo = e.nativeEvent.layout.y;
                }}
              >
                <Card style={{ paddingVertical: space.xs, paddingHorizontal: space.m, gap: space.xs }}>
                  {pickTissues ? (
                    <>
                      <Text style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>Thấy loại mô nào?</Text>
                      {tissuePicker()}
                    </>
                  ) : (
                    linked.map((c) => tissueRow(c))
                  )}
                </Card>
              </View>
            ) : null}
            {listCard(
              'bed',
              crit('bed').filter((c) => !c.link),
            )}
          </>
        );
      }
      case 'exudate':
      case 'periwound': {
        const items = crit(code).filter((c) => effective(c, cd, ctx).auto !== 'condition');
        return listCard(code, items);
      }
      case 'symptom': {
        // Dấu hiệu đã ghi ở bước 3, 4: chỉ để tham khảo khi chọn dấu hiệu nghi nhiễm trùng, không tự điền.
        const seen = ['peri-erythema', 'peri-edema', 'peri-warmth', 'exu-type', 'exu-odor']
          .map((id) => {
            const c = cat.criteria.find((x) => x.id === id && x.active);
            if (!c) return null;
            const ef = effective(c, cd, ctx);
            return ef.status === 'assessed' || ef.status === 'no_sign'
              ? `${c.name}: ${resultText({ status: ef.status, value: ef.value, unit: ef.unit }, c)}`
              : null;
          })
          .filter(Boolean);
        const srcErr = showErrors && problems.some((x) => x.group === 'symptom' && !x.criterionId);
        return listCard(
          'symptom',
          crit('symptom'),
          <View testID="nguon-trieu-chung" style={{ gap: space.s }}>
            <Text style={{ color: srcErr ? C.red : C.text, fontWeight: '700', fontSize: T.label }}>
              Nguồn thông tin
            </Text>
            <SelectField
              testID="nguon"
              label="Nguồn thông tin"
              error={srcErr}
              items={SYMPTOM_SOURCES.filter((s) => s.code !== 'source_unknown').map((s) => ({
                code: s.code,
                label: s.label,
              }))}
              value={cd.symptomSource ?? null}
              onPick={(k) => setCd({ ...cd, symptomSource: k as SymptomSourceCode })}
            />
          </View>,
          {
            'sym-pain': '0 là không đau. 10 là đau nhất.',
            'sym-infection': seen.length ? `Đã ghi ở bước trước\n${seen.join('\n')}` : null,
          },
        );
      }
      case 'course': {
        const nowAt = imageAt(image, records);
        const { current, method, warning, percent } = comparison;
        const changeText =
          percent === null
            ? 'Chưa đủ dữ liệu để tính thay đổi diện tích'
            : percent === 0
              ? 'Diện tích không đổi'
              : `Diện tích ${percent < 0 ? 'giảm' : 'tăng'} ${Math.abs(percent) < 0.05 ? 'dưới 0,1' : comma(Math.round(Math.abs(percent) * 10) / 10)}%`;
        return (
          <>
            <View
              onLayout={(e) => {
                cardY.current.course = e.nativeEvent.layout.y;
              }}
            >
              <Card testID="so-sanh-dien-bien" style={{ gap: space.s, padding: space.m }}>
                <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>
                  Diễn biến
                </Text>
                {!prev.image && !hasPrevious ? (
                  <Text testID="lan-dau" style={{ color: C.textBody }}>
                    Chưa có lần đánh giá trước để so sánh.
                  </Text>
                ) : !image ? (
                  <Muted>Chưa có ảnh của lần này để đối chiếu.</Muted>
                ) : !prev.image ? (
                  <View testID="phieu-thieu-anh" style={{ gap: space.xs }}>
                    <Muted>
                      Phiếu gần nhất{prev.at ? ' ngày ' + fmtDate(vn(prev.at).slice(0, 10)) : ''} không có ảnh để đối
                      chiếu.
                    </Muted>
                    {prev.area !== null && (
                      <Text style={{ color: C.text }}>
                        Diện tích trên phiếu {formatAreaDisplay(prev.area)}
                        {prev.method ? ' · ' + areaMethodText(prev.method) : ''}
                      </Text>
                    )}
                  </View>
                ) : (
                  <>
                    {warning ? (
                      <Notice icon="alert-circle-outline">{warning}</Notice>
                    ) : (
                      <Text testID="thay-doi-dien-tich" style={[{ color: C.text, fontWeight: '700' }, numeric]}>
                        {changeText}
                      </Text>
                    )}
                    <View style={{ flexDirection: stacked ? 'column' : 'row', gap: space.m }}>
                      <CompareCol
                        headings={headings}
                        index={0}
                        testID="so-sanh-truoc"
                        title={hasPrevious ? 'Lần trước' : 'Ảnh trước'}
                        image={prev.image}
                        at={prev.at}
                        timed={!!imageWhen(prev.image, records).iso}
                        area={prev.area}
                        method={prev.method}
                        stacked={stacked}
                      />
                      <CompareCol
                        headings={headings}
                        index={1}
                        testID="so-sanh-nay"
                        title="Hiện tại"
                        image={image}
                        at={nowAt}
                        timed={!!imageWhen(image, records).iso}
                        area={current}
                        method={method}
                        stacked={stacked}
                      />
                    </View>
                    {!hasPrevious && <Muted>Ảnh trước có số đo nhưng chưa có phiếu đánh giá.</Muted>}
                    {(prev.image.frameFit === 'beyond' || sectioned) && (
                      <Muted>Mỗi ảnh chỉ cho thấy một phần vết. Số đo là diện tích toàn vết.</Muted>
                    )}
                    <Muted>Hai ảnh có thể khác tỷ lệ hiển thị. Chạm ảnh để phóng to.</Muted>
                  </>
                )}
                {!cards &&
                  crit('course').map((c) => (
                    <View key={c.id} {...track('course', c.id)}>
                      {field(c)}
                    </View>
                  ))}
              </Card>
            </View>
          </>
        );
      }
      default:
        return listCard(code, crit(code));
    }
  };

  /** "Đánh giá bổ sung" của một bước: thu gọn mặc định, không bắt buộc; mở tự động khi có giá trị sai cần sửa. */
  const extrasBlock = (groups: GroupCode[]): ReactNode => {
    const g = groups[0];
    const ex = groups
      .flatMap((group) => tierCriteria(cat, group, 'extra'))
      .filter((c) => !(pickTissues && c.link?.startsWith('tissue.')) && !effective(c, cd, ctx).auto);
    if (!ex.length) return null;
    const filled = ex.filter((c) => effective(c, cd, ctx).status !== 'empty').length;
    const bad = showErrors && problems.some((x) => ex.some((c) => c.id === x.criterionId));
    const open = groups.some((group) => openExtras[group]) || bad;
    const key = `bo-sung-${g}`;
    return (
      <View
        key={key}
        testID={key}
        onLayout={(e) => {
          cardY.current[key] = e.nativeEvent.layout.y;
        }}
      >
        <Card style={{ paddingVertical: space.xs, paddingHorizontal: space.m, gap: 0 }}>
          <Disclosure
            icon="add-circle-outline"
            title="Đánh giá bổ sung"
            open={open}
            summary={`Tùy chọn · Đã nhập ${filled}/${ex.length}`}
            onToggle={(next) => {
              setOpenExtras({ ...openExtras, ...Object.fromEntries(groups.map((group) => [group, next])) });
              if (next) {
                usage.clock.extrasOpened += 1;
                for (const c of ex) usage.clock.shown.add(c.id);
              }
            }}
          >
            <View style={{ gap: 0 }}>
              {ex.map((c) =>
                c.link?.startsWith('tissue.') ? (
                  tissueRow(c, key)
                ) : (
                  <View key={c.id} {...track(key, c.id)} style={{ borderTopWidth: 1, borderTopColor: C.divider }}>
                    {field(c)}
                  </View>
                ),
              )}
            </View>
          </Disclosure>
        </Card>
      </View>
    );
  };

  /** Xem cả bộ ảnh ngay trên phiếu. */
  const setBlock = (compact = false, body?: ReactNode): ReactNode => {
    const set = setOf(data, image?.captureSetId);
    if (!set || !image) return null;
    const list = setImages(data, set);
    return (
      <View testID="bo-anh-phieu" style={{ gap: space.s }}>
        {body ? (
          <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Xem bộ ảnh, ${list.length} ảnh`}
              onPress={() =>
                setViewer(
                  Math.max(
                    0,
                    list.findIndex((x) => x.representative),
                  ),
                )
              }
              style={{ width: 64 }}
            >
              <SetThumbnail image={image} representative />
            </Pressable>
            <View style={{ flex: 1 }}>{body}</View>
          </View>
        ) : compact ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Ảnh đại diện · ${list.length} ảnh. Xem bộ ảnh`}
            onPress={() =>
              setViewer(
                Math.max(
                  0,
                  list.findIndex((x) => x.representative),
                ),
              )
            }
            style={{ flexDirection: 'row', gap: space.m, alignItems: 'center', minHeight: 48 }}
          >
            <View style={{ width: 54 }}>
              <SetThumbnail image={image} representative />
            </View>
            <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{`Ảnh đại diện · ${list.length} ảnh`}</Text>
            <Text style={{ color: C.primary, fontWeight: '600' }}>Xem</Text>
            <AppIcon name="chevron-forward" size={20} color={C.primary} />
          </Pressable>
        ) : (
          <>
            <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`Ảnh đại diện · ${list.length} ảnh`}</Text>
            <ScrollView horizontal contentContainerStyle={{ gap: space.s }}>
              {list.map(({ image: im, seq, representative }) => (
                <Pressable
                  key={im.id}
                  testID={`bo-anh-phieu-${seq}`}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`Ảnh ${seq}${representative ? ', ảnh đại diện' : ', ảnh hỗ trợ'}, xem ảnh tham khảo`}
                  onPress={() => setViewer(list.findIndex((x) => x.image.id === im.id))}
                  style={{ width: 76 }}
                >
                  <SetThumbnail
                    image={im}
                    representative={representative}
                    selected={viewer === list.findIndex((x) => x.image.id === im.id)}
                  />
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}
        {set.needsReconfirm ? (
          <Notice icon="alert-circle-outline">
            Ảnh đại diện vừa được đổi. Kiểm tra lại số đo và vùng mô trước khi lưu.
          </Notice>
        ) : null}
        <Sheet
          visible={viewer !== null}
          title={
            viewer !== null && list[viewer]
              ? `Ảnh ${list[viewer].seq} · ${list[viewer].representative ? 'Ảnh đại diện' : 'Ảnh bổ sung, chỉ xem'}`
              : 'Ảnh tham khảo'
          }
          testID="xem-anh-tham-khao"
          onClose={() => {
            setViewer(null);
          }}
        >
          {viewer !== null && list[viewer] ? (
            <View style={{ gap: space.s }}>
              {list[viewer].representative ? (
                <AssessPhoto image={image} showRegions={showRegions} caption={photoCaption(image)} />
              ) : (
                <WoundPhotoPreview
                  testID="anh-tham-khao"
                  label="Phóng to ảnh"
                  image={list[viewer].image}
                  title={`Ảnh bổ sung ${list[viewer].seq}`}
                />
              )}
              {!list[viewer].representative ? (
                <Muted>
                  Ảnh này chỉ dùng để tham khảo. Ảnh đại diện, số đo và nội dung đang nhập vẫn được giữ nguyên.
                </Muted>
              ) : (
                <SwitchRow label="Hiện vùng mô" value={showRegions} onChange={setShowRegions} />
              )}
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <View testID="anh-tham-khao-truoc" style={{ flex: 1 }}>
                  <Button
                    label="Ảnh trước"
                    icon="chevron-back"
                    variant="secondary"
                    disabled={viewer <= 0}
                    onPress={() => {
                      setViewer(viewer - 1);
                    }}
                  />
                </View>
                <View testID="anh-tham-khao-sau" style={{ flex: 1 }}>
                  <Button
                    label="Ảnh sau"
                    icon="chevron-forward"
                    variant="secondary"
                    disabled={viewer >= list.length - 1}
                    onPress={() => {
                      setViewer(viewer + 1);
                    }}
                  />
                </View>
              </View>
            </View>
          ) : null}
        </Sheet>
      </View>
    );
  };

  const renderGroup = (g: GroupCode) => {
    const items = crit(g).filter((c) => !effective(c, cd, ctx).auto);
    const complete =
      (g === 'exudate' || g === 'periwound' || g === 'symptom') &&
      items.length > 0 &&
      !problems.some((p) => p.group === g) &&
      items.every((c) => effective(c, cd, ctx).status !== 'empty');
    const closed = complete && !!folded[g];
    return (
      <View
        key={g}
        onLayout={(e) => {
          groupY.current[g] = e.nativeEvent.layout.y;
        }}
        testID={`nhom-${g}`}
        style={{ gap: space.xs }}
      >
        {complete && (
          <Pressable
            testID={`thu-gon-${g}`}
            accessibilityRole="button"
            accessibilityState={{ expanded: !closed }}
            onPress={() => setFolded((old) => ({ ...old, [g]: !closed }))}
            style={{ minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: space.s }}
          >
            <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>
              {GROUP_TITLE[g]} · {items.length}/{items.length}
            </Text>
            <TextPill label={closed ? 'Mở rộng' : 'Thu gọn'} />
          </Pressable>
        )}
        {closed ? (
          <Card style={{ gap: space.xs }}>
            {items.map((c) => (
              <Text key={c.id} style={{ color: C.textBody, fontSize: T.small }}>
                {c.name} ·{' '}
                <Text style={{ color: C.text, fontWeight: '600' }}>{resultText(effective(c, cd, ctx), c)}</Text>
              </Text>
            ))}
          </Card>
        ) : (
          groupBody(g)
        )}
      </View>
    );
  };

  // ---- Phiếu từ 26/12/2026: mỗi câu một thẻ, thứ tự theo cách bác sĩ khám ----
  const showsError = (id: string) =>
    warn || showErrors ? problems.find((x) => x.criterionId === id)?.message.replace(/^[^:]+: /, '') : undefined;
  const unmatched = cards ? mismatches(cat, cd, ctx) : {};
  const pusOption = (c: CatalogCriterion) => activeOptions(c).some((o) => o.code === 'purulent');
  const cardOf = (c: CatalogCriterion) => {
    const ef = effective(c, cd, ctx);
    if (ef.auto === 'condition' || ef.auto === 'first') return null;
    const change = c.id === 'course-progress' ? courseNote : null;
    return (
      <View key={c.id} {...track('cau-hoi', c.id)}>
        <CriterionCard
          c={c}
          title={c.id === 'bed-tissue' ? 'Nền vết có mô nào?' : undefined}
          ef={ef}
          onChange={(e) => setEntry(c.id, e)}
          error={showsError(c.id)}
          previous={prevText(c)}
          mismatch={unmatched[c.id]}
          hasPrevious={hasPrevious}
          pus={c.id === 'sym-infection' && pusOption(c) ? pusSeen(cd.entries) : null}
          note={
            c.id === 'bed-tissue' && ef.auto === 'linked'
              ? 'Lấy từ vùng mô đã xác nhận.'
              : c.id === 'size-undermining-clock'
                ? 'Theo mặt đồng hồ, 12 giờ là phía đầu.'
                : c.id === 'sym-infection' && pusOption(c) && pusSeen(cd.entries)
                  ? 'Mủ lấy từ câu dịch tiết.'
                  : c.id === 'size-depth'
                    ? 'Đo tại điểm sâu nhất.'
                    : change
          }
          decorate={c.id === 'bed-tissue' ? tissueMark : undefined}
        >
          {c.id === 'bed-tissue' ? tissueTools() : null}
        </CriterionCard>
      </View>
    );
  };
  const tissueMark = (code: string) => {
    const region = code as (typeof REGION_TISSUES)[number]['code'];
    const pct = comp?.pct[region];
    return { dot: TISSUE_COLOR[region], ...(pct ? { note: `${comma(Math.round(pct))}%` } : {}) };
  };
  /** Vùng mô dưới câu hỏi về mô: mở công cụ khoanh, hoặc ghi lý do không khoanh được. */
  const tissueTools = () => {
    if (!image || sectioned) return null;
    const st = tissueState(image.tissue);
    const missing = pending && st === 'none' && comp;
    const slices = slicesOfComposition(comp);
    const need = missing && warn && !cd.tissueReason?.trim();
    return (
      <View style={{ gap: space.xs }}>
        {ackBanner('tissue')}
        {slices ? (
          <TissueDonut
            slices={slices}
            labelled={REGION_TISSUES.map((t) => t.code)}
            note={st === 'confirmed' ? undefined : 'Tạm tính, vùng mô chưa xác nhận'}
          />
        ) : null}
        {comp && comp.overlap > 0 ? (
          <Text
            testID="vung-chong-lan"
            style={{ color: C.textBody, fontSize: T.small }}
          >{`${comma(comp.overlap)}% diện tích có hai loại mô chồng nhau, nên chưa ghi tỷ lệ.`}</Text>
        ) : null}
        {comp && comp.outside > 0 ? (
          <Text
            testID="vung-ngoai-bao"
            style={{ color: C.textBody, fontSize: T.small }}
          >{`${comma(comp.outside)}% vùng mô nằm ngoài bờ vết, nên chưa ghi tỷ lệ.`}</Text>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l }}>
          <TextLink
            label={st === 'none' ? 'Khoanh vùng mô trên ảnh' : 'Chỉnh vùng mô'}
            onPress={() => void openTool('tissue')}
          />
          {missing ? (
            <TextLink
              label={cd.tissueReason == null ? 'Ghi lý do không khoanh được' : 'Bỏ lý do'}
              onPress={() => setCd({ ...cd, tissueReason: cd.tissueReason == null ? '' : undefined })}
            />
          ) : null}
        </View>
        {missing && cd.tissueReason != null ? (
          <Field
            label="Lý do không khoanh được vùng mô"
            value={cd.tissueReason}
            placeholder="Ví dụ: vùng mô bị che"
            onChangeText={(tissueReason) => setCd({ ...cd, tissueReason })}
          />
        ) : null}
        {need ? (
          <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600', fontSize: T.small }}>
            Khoanh vùng mô hoặc ghi lý do không khoanh được.
          </Text>
        ) : null}
      </View>
    );
  };
  const courseNote =
    comparison.warning ??
    (comparison.percent === null
      ? null
      : comparison.percent === 0
        ? 'Diện tích không đổi so với lần trước.'
        : `Diện tích ${comparison.percent < 0 ? 'giảm' : 'tăng'} ${Math.abs(comparison.percent) < 0.05 ? 'dưới 0,1' : comma(Math.round(Math.abs(comparison.percent) * 10) / 10)}% so với lần trước.`);
  const sourceCard = () => {
    const missing = warn && problems.some((x) => x.group === 'symptom' && !x.criterionId);
    return (
      <QuestionCard
        key="nguon"
        testID="nguon-trieu-chung"
        title="Ai cho biết mức đau?"
        answered={!!cd.symptomSource}
        error={missing ? 'Chưa chọn' : null}
      >
        <ChoiceGrid
          testID="nguon"
          label="Ai cho biết mức đau"
          value={cd.symptomSource ?? null}
          onPick={(k) => setCd({ ...cd, symptomSource: k as SymptomSourceCode })}
          items={[
            { code: 'patient_app', label: 'Bệnh nhân' },
            { code: 'caregiver', label: 'Người nhà' },
            { code: 'doctor_exam', label: 'Bác sĩ ước lượng' },
          ]}
        />
      </QuestionCard>
    );
  };
  // Dải ảnh đứng yên dưới thanh bước. Chỉ dùng khi còn tệp ảnh.
  /** Các bước trả lời chỉ kèm ảnh đại diện, đủ 5 ảnh thì xem ở bước Xem lại. */
  const stripImage = cards && image && (image.uri || image.demoAsset != null) ? image : null;
  const areaValue = linkedValue('measure.area', image, comp);
  const areaText = collecting ? (reading.value?.areaCm2 ?? null) : areaValue.value;
  const stripLast = [prev.image, lastPhoto].find((x) => x && x.id !== image?.id && (x.uri || x.demoAsset != null));
  const stripLastArea = (stripLast && stripLast.id === prev.image?.id ? prev.area : null) ?? stripLast?.areaCm2 ?? null;
  /** Số đo đã có và không cần bác sĩ xử lý gì: ghi ngay cạnh ảnh, bỏ thẻ diện tích ở bước đầu. */
  const areaInStrip =
    !!stripImage &&
    !collecting &&
    !sectioned &&
    areaValue.value !== null &&
    !ackBanner('measure') &&
    !setOf(data, image?.captureSetId)?.needsReconfirm &&
    !problems.some((x) => x.criterionId === 'size-area');
  const strip = () => {
    if (!page || !stripImage) return null;
    const here = areaInStrip && page.has({ id: 'size-area', group: 'size' });
    const c = cat.criteria.find((x) => x.active && x.link === 'measure.area');
    const method = image ? methodOfArea(image) : undefined;
    return (
      <PhotoStrip
        image={stripImage}
        last={stripLast}
        lastDate={stripLast ? fmtDate(stripLast.captureDate) : null}
        lastArea={stripLast ? formatAreaDisplay(stripLastArea) : undefined}
        reach={
          page.has({ id: 'peri-skin', group: 'periwound' })
            ? 'skin'
            : page.has({ id: 'size-edge', group: 'size' })
              ? 'edge'
              : 'wound'
        }
        testID={here ? 'ket-qua-do' : undefined}
        adjust={here ? () => void openTool('outline') : undefined}
        area={areaText !== null ? formatAreaDisplay(areaText) : 'Chưa có số đo'}
        source={
          areaText === null
            ? null
            : isStampMethod(method) && !collecting
              ? here
                ? stampLabel(method)
                : 'Ước tính theo tem'
              : areaMethodText(method) || 'Đo độc lập'
        }
      >
        {here && c ? historyLine(c) : null}
      </PhotoStrip>
    );
  };
  const areaCard = () => {
    const c = cat.criteria.find((x) => x.active && x.link === 'measure.area');
    const body = (
      <View style={{ gap: space.xxs }}>
        {measureBlock()}
        {image && !sectioned ? (
          <TextLink
            label={
              image.label?.outline || image.verification?.status === 'match' ? 'Chỉnh đường viền' : 'Khoanh vết thương'
            }
            onPress={() => void openTool('outline')}
          />
        ) : null}
      </View>
    );
    const missing = !!c && !!showsError(c.id);
    return (
      <View key="dien-tich" {...(c ? track('cau-hoi', c.id) : {})}>
        <Card testID="ket-qua-do" style={[{ gap: space.s }, missing ? cardError : null]}>
          {ackBanner('measure')}
          {!image ? (
            <>
              <Text style={{ color: C.text, fontWeight: '700' }}>Chưa gắn ảnh đánh giá</Text>
              <Button
                variant="secondary"
                label="Chụp ảnh mới"
                icon="camera-outline"
                onPress={() => {
                  void persist(cd).catch(() => undefined);
                  router.push({ pathname: '/guided-capture', params: { woundId: w.id, tu: 'ho-so' } });
                }}
              />
              {images.length ? (
                <Button
                  label="Chọn ảnh đã có"
                  variant="secondary"
                  icon="images-outline"
                  onPress={() => setPickImage(true)}
                />
              ) : null}
              {measureBlock()}
            </>
          ) : stripImage && !setOf(data, image.captureSetId)?.needsReconfirm ? (
            body
          ) : setOf(data, image.captureSetId) ? (
            collecting ? (
              <>
                {setBlock(true)}
                {body}
              </>
            ) : (
              setBlock(true, body)
            )
          ) : (
            <>{photo(true, true, body)}</>
          )}
          {sectioned && !pending ? <Muted>5 ảnh chụp từng phần. Chỉ dùng số đo độc lập cho toàn vết.</Muted> : null}
        </Card>
      </View>
    );
  };
  const cardsBody = ({ groups, has }: (typeof pages)[number]): ReactNode => {
    const core = groups.flatMap((g) => tierCriteria(cat, g, 'core')).filter((c) => !c.link && has(c));
    const extras = groups
      .flatMap((g) => tierCriteria(cat, g, 'extra'))
      .filter((c) => !c.link && has(c) && !effective(c, cd, ctx).auto);
    // Độ sâu đo bằng que thăm chỉ hiện khi có hốc hoặc vết sâu, ngay dưới câu quyết định.
    const asked = extras.filter((c) => c.applyAny && c.required),
      optional = extras.filter((c) => !asked.includes(c));
    const first = groups.includes('size') ? core.filter((c) => c.id === 'bed-tissue') : [];
    const filled = optional.filter((c) => effective(c, cd, ctx).status !== 'empty').length;
    const bad = warn && problems.some((x) => optional.some((c) => c.id === x.criterionId));
    const g = groups[0];
    // Hai màn đầu cùng nhóm "size", mỗi màn nhớ riêng việc mở mục không bắt buộc.
    const fold = has({ id: 'size-area', group: 'size' }) ? `${g}-nen` : g;
    // Câu hỏi thêm nằm ngay dưới câu làm nó hiện ra.
    const after = (c: CatalogCriterion) => c.applyAny!.at(-1)!.criterionId;
    return (
      <View
        testID="cau-hoi"
        onLayout={(e) => {
          cardY.current['cau-hoi'] = e.nativeEvent.layout.y;
        }}
        style={{ gap: space.m }}
      >
        {has({ id: 'size-area', group: 'size' }) && !areaInStrip ? areaCard() : null}
        <QuestionSheet>
          {first.map((c) => cardOf(c))}
          {core
            .filter((c) => !first.includes(c))
            .flatMap((c) => [
              cardOf(c),
              ...(c.id === 'sym-pain' ? [sourceCard()] : []),
              ...asked.filter((x) => after(x) === c.id).map((x) => cardOf(x)),
            ])}
          {asked.filter((x) => !core.some((c) => c.id === after(x))).map((c) => cardOf(c))}
          {optional.length ? (
            <View testID={`bo-sung-${fold}`} style={{ borderTopWidth: 1, borderTopColor: C.divider }}>
              <Disclosure
                compact
                title={`Thêm ${optional.length} mục không bắt buộc${filled ? ` · Đã nhập ${filled}` : ''}`}
                open={!!openExtras[fold] || bad}
                onToggle={(next) => {
                  setOpenExtras({ ...openExtras, [fold]: next });
                  if (next) {
                    usage.clock.extrasOpened += 1;
                    for (const c of optional) usage.clock.shown.add(c.id);
                  }
                }}
              >
                {null}
              </Disclosure>
            </View>
          ) : null}
          {openExtras[fold] || bad ? optional.map((c) => cardOf(c)) : null}
        </QuestionSheet>
        {groups.includes('course') && (prev.image || hasPrevious) ? (
          <Card testID="doi-chieu-anh" style={{ paddingVertical: space.xs }}>
            <Disclosure compact title="Đối chiếu ảnh hai lần">
              <View style={{ paddingBottom: space.m }}>{groupBody('course')}</View>
            </Disclosure>
          </Card>
        ) : null}
      </View>
    );
  };

  const stepBody = (): ReactNode => {
    if (!page) return null;
    if (cards) return cardsBody(page);
    const pageMissing = problems.filter((x) => page.groups.includes(x.group)).length;
    if (!tiered)
      return (
        <>
          {step === 0 ? setBlock() : null}
          {groupBody(page.groups[0])}
        </>
      );
    return (
      <>
        {pageMissing > 0 && !warn && (
          <Text style={{ color: C.textSoft, fontSize: T.small }}>Còn {pageMissing} mục cần kiểm tra</Text>
        )}
        {pageMissing > 0 && warn && (
          <Text style={{ color: C.red, fontWeight: '600' }}>{`Còn ${pageMissing} mục cần kiểm tra ở bước này`}</Text>
        )}
        <View
          onLayout={(e) => {
            cardY.current.page = e.nativeEvent.layout.y;
          }}
          style={{ gap: space.m }}
        >
          {page.groups.map(renderGroup)}
          {extrasBlock(page.groups)}
        </View>
      </>
    );
  };

  const jumpTo = (x: Problem) => {
    setMissingSheet(false);
    setShowErrors(true);
    const group = x.group;
    if (x.criterionId && tiered && tierCriteria(cat, group, 'extra').some((c) => c.id === x.criterionId))
      setOpenExtras((o) => ({ ...o, [group]: true }));
    void goTo(pageOf(x.group, x.criterionId), x.criterionId ?? undefined);
  };
  const missingReview = pending && !pending.ready ? pending.missingReview : null;
  const count = problems.length + (missingReview ? 1 : 0);
  const focusCoverage = () => {
    setMissingSheet(false);
    pending?.focusCoverageChoice();
    scrollRef.current?.scrollTo({
      y: Math.max(0, (cardY.current.reviewSet ?? 0) - (cardY.current.coverageHeight ?? 0)),
      animated: true,
    });
  };
  const saveNote =
    pending && !count ? <Muted>Khi lưu, bạn xác nhận đã kiểm tra cả 5 ảnh và phiếu đánh giá.</Muted> : null;
  const review = () => {
    const results = reviewValues(cat, cd, ctx);
    const changed = results.flatMap((r) => {
      const c = cat.criteria.find((item) => item.id === r.criterionId);
      if (!c || difference(c) !== 'changed' || problems.some((p) => p.criterionId === c.id)) return [];
      return [{ c, before: prevText(c), after: resultText(r, c) }];
    });
    const filtered = changesOnly && changed.length > 0;
    const photoSet = pending ? (
      <View
        onLayout={
          sectioned
            ? (e) => {
                cardY.current.photosTop = e.nativeEvent.layout.y;
                cardY.current.reviewSet = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
              }
            : undefined
        }
      >
        <PhotoSetSection
          pending={pending}
          retake={retakePhoto}
          measureCoverage={(height) => {
            cardY.current.coverageHeight = height;
          }}
        />
      </View>
    ) : null;
    return (
      <>
        {count ? (
          <View
            style={{
              paddingHorizontal: space.m,
              paddingTop: space.s,
              borderRadius: radius.m,
              backgroundColor: C.card,
              borderLeftWidth: 3,
              borderLeftColor: C.red,
            }}
          >
            <Text
              testID="con-thieu"
              style={{ color: C.red, fontWeight: '700' }}
            >{`Còn ${count} mục cần hoàn thành`}</Text>
            {missingReview && <TextLink label={missingReview} onPress={focusCoverage} />}
            {pages.map((pg, i) => {
              const missing = problems.filter((x) => onPage(i, x));
              if (!missing.length) return null;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  onPress={() => jumpTo(missing[0])}
                  style={{
                    minHeight: size.touch,
                    flexDirection: 'row',
                    gap: space.s,
                    alignItems: 'center',
                    borderBottomWidth: 1,
                    borderColor: C.divider,
                  }}
                >
                  <Text style={{ flex: 1, color: C.primary, fontWeight: '600' }}>
                    {cards
                      ? pg.title
                      : tiered && i === 0
                        ? 'Đặc điểm vết thương'
                        : tiered && pg.groups.includes('exudate')
                          ? 'Dịch tiết và da quanh vết'
                          : pg.title}
                  </Text>
                  <Text style={{ color: C.textBody, fontSize: T.small }}>{missing.length} mục</Text>
                  <AppIcon name="chevron-forward" size={20} color={C.primary} />
                </Pressable>
              );
            })}
            {!!problems.length && <TextLink label="Xem các mục còn thiếu" onPress={() => setMissingSheet(true)} />}
          </View>
        ) : (
          <View testID="du-tieu-chi" style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
            <AppIcon name="checkmark-circle" size={20} color={C.green} />
            <Text style={{ flex: 1, color: C.green, fontWeight: '700' }}>Phiếu đã đủ mục bắt buộc</Text>
          </View>
        )}
        {Object.entries(unmatched).map(([id, text]) => (
          <View key={id} testID={`xem-lai-nhac-${id}`}>
            <Notice>{`${cat.criteria.find((c) => c.id === id)?.name}: ${text}`}</Notice>
          </View>
        ))}
        {changed.length > 0 && (
          <View testID="doi-chieu-phieu" style={{ gap: space.xs }}>
            <Pressable
              testID="loc-thay-doi"
              accessibilityRole="button"
              accessibilityState={{ selected: filtered }}
              onPress={() => setChangesOnly(!filtered)}
              style={{
                minHeight: size.touch,
                justifyContent: 'center',
                paddingHorizontal: space.m,
                borderRadius: radius.m,
                backgroundColor: C.surfaceMuted,
              }}
            >
              <Text style={{ fontWeight: '700', color: C.primary }}>
                {filtered ? 'Xem toàn bộ phiếu' : `Chỉ xem mục thay đổi (${changed.length})`}
              </Text>
            </Pressable>
            {filtered && (
              <Card style={{ gap: space.s }}>
                <Text style={{ fontWeight: '700', color: C.text }}>
                  Thay đổi so với lần trước{prev.at ? ' · ' + fmtDate(vn(prev.at).slice(0, 10)) : ''}
                </Text>
                <Muted>Chỉ so sánh các mục có kết quả tương ứng ở cả hai lần.</Muted>
                {changed.map(({ c, before, after }) => (
                  <Pressable
                    key={c.id}
                    testID={`doi-${c.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Sửa ${c.name}, từ ${before} sang ${after}`}
                    onPress={() => {
                      if (c.tier === 'extra') setOpenExtras((o) => ({ ...o, [c.group]: true }));
                      void goTo(pageOf(c.group, c.id), c.id);
                    }}
                    style={{
                      minHeight: size.touch,
                      borderTopWidth: 1,
                      borderTopColor: C.divider,
                      paddingVertical: space.s,
                      gap: space.xs,
                    }}
                  >
                    <Text style={{ fontWeight: '600', color: C.primary }}>{c.name}</Text>
                    <Muted>Lần trước · {before}</Muted>
                    <Text style={{ color: C.text, fontWeight: '600' }}>Hiện tại · {after}</Text>
                  </Pressable>
                ))}
              </Card>
            )}
          </View>
        )}
        {sectioned && photoSet}
        <ReportResults
          data={data}
          preview={image && (image.uri || image.demoAsset != null) ? image : undefined}
          photos={pending ? (sectioned ? null : photoSet) : undefined}
          onMainLayout={(y) => {
            if (!sectioned) cardY.current.photosTop = y;
          }}
          mainOnly={filtered}
          between={
            <>
              {pending && (
                <LastPhotoCompare
                  last={lastPhoto}
                  now={image}
                  lastDate={lastPhoto?.captureDate ?? null}
                  warning={
                    prev.area !== null && prev.at && nowArea !== null
                      ? areaWarning(nowArea, { areaCm2: prev.area, captureDate: fmtDate(vn(prev.at).slice(0, 10)) })
                      : null
                  }
                />
              )}
              {imgId && !image?.uri && image?.demoAsset == null ? <Muted>Không còn ảnh đại diện.</Muted> : null}
              {intakeSummary && <Card>{intakeSummary}</Card>}
            </>
          }
          a={{ catalogVersion: cat.version, tissueCoverage: comp?.coverage, results }}
          edit={(group) => {
            // Mục của phiếu lưu gộp theo assessmentPages, có thể trải trên hai màn điền.
            const part = cards ? assessmentPages(cat).find((pg) => pg.groups.includes(group)) : undefined;
            const miss = problems.filter((x) => (part ? part.groups.includes(x.group) : onPage(pageOf(group), x)));
            return {
              warning: miss.length ? `Còn ${miss.length} mục cần bổ sung` : undefined,
              onPress: () =>
                miss.length ? jumpTo(miss[0]) : void goTo(pageOf(group), tiered ? '@group:' + group : undefined),
            };
          }}
        />
      </>
    );
  };

  const intakeSummary = intake && (
    <Pressable
      testID="tom-tat-khoi-phat"
      accessibilityRole="button"
      accessibilityLabel="Sửa thông tin vết thương"
      onPress={() => {
        setEditIntake(true);
        if (step !== 0) void goTo(0);
      }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 48 }}
    >
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={{ color: C.text, fontWeight: '600' }}>
          {causeProblem(intake.cause) ??
            causeText({ group: intake.cause.group!, subtype: intake.cause.subtype ?? null })}
        </Text>
        <Muted>
          Ngày xuất hiện · {onset.error ?? (intake.onsetUnknown ? 'Không rõ ngày' : onsetText(onset.value))}
        </Muted>
      </View>
      <TextPill label="Sửa" />
    </Pressable>
  );
  const owner = patientTitle(p, today);
  const primary =
    step === REVIEW
      ? problems.length
        ? { label: 'Bổ sung', icon: undefined, onPress: () => jumpTo(problems[0]) }
        : {
            label: busy ? 'Đang lưu…' : pending ? 'Lưu ảnh và phiếu' : 'Lưu phiếu',
            icon: 'save-outline' as const,
            onPress: () => {
              if (pending?.photoWarnings?.length) {
                confirm(
                  'Kiểm tra cảnh báo ảnh',
                  pending.photoWarnings.join('\n'),
                  () => void finish(),
                  'Đã xem, lưu phiếu',
                  'Xem lại ảnh',
                );
              } else void finish();
            },
          }
      : fromReview
        ? { label: 'Xem lại', icon: 'arrow-forward' as const, onPress: () => void goTo(REVIEW) }
        : step === REVIEW - 1
          ? { label: 'Xem lại', icon: 'eye-outline' as const, onPress: () => void goTo(REVIEW) }
          : { label: 'Tiếp tục', icon: 'chevron-forward' as const, onPress: () => void goTo(step + 1) };
  const topic = !page
    ? pending
      ? 'review'
      : 'finish'
    : page.groups.includes('size') || page.groups.includes('bed')
      ? 'size'
      : page.groups.includes('exudate') || page.groups.includes('periwound')
        ? 'exudate'
        : 'symptom';
  const missingByGroup = CRITERIA_GROUPS.map((g) => ({
    ...g,
    items: problems.filter((x) => x.group === g.code),
  })).filter((g) => g.items.length);

  return (
    <Screen
      scrollRef={scrollRef}
      header={
        <View>
          <Header
            onBack={pending ? () => setBackReq((n) => n + 1) : undefined}
            help={cards ? undefined : topic}
            back
            title={page ? (cards ? page.title : 'Phiếu đánh giá') : 'Xem lại phiếu'}
            rightInline
            right={
              <Pressable
                testID="menu-phieu"
                accessibilityRole="button"
                accessibilityLabel="Tùy chọn phiếu"
                onPress={() => setMenu(true)}
                style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <AppIcon name="ellipsis-vertical" size={20} color={C.text} />
              </Pressable>
            }
          >
            {cards ? (
              <IdentityLine
                testID="so-buoc"
                label={`${page ? `Bước ${step + 1}/${REVIEW}. ` : ''}Bệnh nhân ${owner}, vết thương ${identity.location}`}
                text={owner}
                detail={identity.location}
              />
            ) : (
              <WoundContextLine patient={owner} location={identity.location} />
            )}
          </Header>
          {cards ? (
            page && (
              <>
                <View testID="dau-buoc" style={{ paddingHorizontal: space.l, backgroundColor: C.card }}>
                  <StepBar slim current={step} marks={marks} onJump={(i) => void goTo(i)} items={pages} />
                </View>
                {strip()}
              </>
            )
          ) : (
            <View
              testID="dau-buoc"
              style={{
                paddingHorizontal: space.l,
                paddingTop: space.xs,
                paddingBottom: space.s,
                backgroundColor: C.card,
              }}
            >
              {page && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <Text
                    testID="so-buoc"
                    style={[{ color: C.primary, fontWeight: '700', fontSize: T.small }, numeric]}
                  >{`Bước ${step + 1}/${REVIEW}`}</Text>
                  <Text
                    testID="ten-nhom"
                    accessibilityRole="header"
                    style={{ color: C.text, fontWeight: '700', fontSize: T.small, flex: 1 }}
                  >
                    {tiered && step === 0
                      ? 'Đặc điểm vết thương'
                      : tiered && page.groups.includes('exudate')
                        ? 'Dịch tiết và da quanh vết'
                        : page.title}
                  </Text>
                </View>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.xs }}>
                {page && (
                  <View style={{ flexGrow: 1, flexBasis: pages.length * size.touch + (pages.length - 1) * space.xs }}>
                    <StepBar current={step} marks={marks} onJump={(i) => void goTo(i)} items={pages} />
                  </View>
                )}
                {dirty ? (
                  <Text testID="nhap-chua-luu" style={{ color: C.amber, fontSize: T.caption }}>
                    {pending || narrow ? 'Chưa lưu' : 'Chưa lưu thay đổi'}
                  </Text>
                ) : savedAt && !saveFailed ? (
                  <Text
                    testID="trang-thai-nhap"
                    style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}
                    accessibilityLabel={server ? (sync?.label ?? 'Đã lưu tạm') : savedLabel(savedAt, nowIso)}
                  >
                    {server ? 'Đã lưu tạm' : narrow || pending ? 'Đã lưu nháp' : savedLabel(savedAt, nowIso)}
                  </Text>
                ) : null}
                {image && page && !page.groups.includes('size') && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Xem ảnh"
                    onPress={() => setPhotoOpen(true)}
                    style={{ width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <AppIcon name="images-outline" size={24} color={C.primary} />
                  </Pressable>
                )}
              </View>
            </View>
          )}
        </View>
      }
      footer={
        <View style={{ gap: space.s }}>
          {error ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <Text accessibilityRole="alert" testID="loi-phieu" style={{ flex: 1, color: C.red, fontWeight: '600' }}>
                {error}
              </Text>
              {saveFailed ? <TextLink label="Thử lại" onPress={() => void saveDraftOnly()} /> : null}
            </View>
          ) : null}
          {step === REVIEW && !low && !error ? saveNote : null}
          <BottomActionBar>
            {!pending && !cards && (
              <Button label="Lưu nháp" variant="secondary" disabled={busy} onPress={() => void saveDraftOnly()} />
            )}
            <Button
              key={`${step}-${fromReview}`}
              disabled={!!pending && step === REVIEW && !problems.length && !pending.ready}
              label={primary.label}
              icon={narrow ? undefined : primary.icon}
              loading={busy && step === REVIEW}
              onPress={primary.onPress}
            />
          </BottomActionBar>
          {pending && step === REVIEW && !!count && (
            <Button
              testID="luu-anh-dien-sau"
              label={SAVE_PHOTOS}
              icon="save-outline"
              variant="outline"
              disabled={busy}
              onPress={() => void savePhotos()}
            />
          )}
        </View>
      }
    >
      {editing ? (
        <View testID="dang-sua-phieu">
          <Notice
            icon="create-outline"
            tone="gray"
          >{`Bạn đang sửa phiên bản ${editing.revision ?? 1}. Khi lưu, ứng dụng sẽ tạo phiên bản ${(editing.revision ?? 1) + 1} và giữ bản cũ trong lịch sử.`}</Notice>
        </View>
      ) : null}
      {srcProblem ? (
        <View testID="nguon-anh-cu" style={{ gap: space.s }}>
          <Notice icon="alert-circle-outline">{srcProblem}</Notice>
          {currentRep && currentRep.id !== imgId ? (
            <View testID="dung-anh-dai-dien">
              <Button
                variant="secondary"
                label="Dùng ảnh đại diện hiện hành"
                icon="swap-horizontal"
                onPress={() => changeImage(currentRep.id)}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      {newerCatalog ? (
        <View testID="phien-ban-cu">
          <Notice
            icon="information-circle-outline"
            tone="gray"
          >{`Danh mục đã có phiên bản ${currentCatalog(data).version}. Phiếu này vẫn dùng phiên bản ${cd.version}.`}</Notice>
        </View>
      ) : null}
      {step === 0 && <ServerDraftNotice kind={syncKind} id={syncId} />}
      {step === 0 && intake && (
        <Card>
          {!intakeError && !editIntake ? (
            intakeSummary
          ) : (
            <>
              <CausePicker
                value={intake.cause}
                onChange={(cause) => setCd({ ...cd, newWound: { ...intake, cause } })}
              />
              <Onset
                compact
                onset={intake.onset}
                unknown={!!intake.onsetUnknown}
                setOnset={(value, onsetUnknown) => {
                  setCd({ ...cd, newWound: { ...intake, onset: value, onsetUnknown } });
                  if (!readOnset(value, today, onsetUnknown).error) setEditIntake(false);
                }}
              />
              {editIntake && !intakeError && <TextLink label="Thu gọn" onPress={() => setEditIntake(false)} />}
              {warn && intakeError && (
                <Text accessibilityRole="alert" style={{ color: C.red }}>
                  {intakeError}
                </Text>
              )}
            </>
          )}
        </Card>
      )}
      {cd.reviewAfterRetake && (
        <Notice icon="camera-outline">Đã giữ thông tin nhập tay. Kiểm tra các mục nền vết thương theo ảnh mới.</Notice>
      )}
      {step === REVIEW ? review() : stepBody()}
      {pending && step === 0 && <TextLink label={SAVE_PHOTOS} onPress={() => void savePhotos()} />}
      {page && !cards && problems.some((x) => page.groups.includes(x.group)) && showErrors ? (
        <Text style={{ color: C.red, fontWeight: '600' }}>Nhóm này còn mục bắt buộc chưa nhập.</Text>
      ) : null}
      <Sheet visible={photoOpen} title="Ảnh đánh giá" onClose={() => setPhotoOpen(false)}>
        {image ? <AssessPhoto image={image} showRegions={showRegions} caption={photoCaption(image)} /> : null}
        <SwitchRow label="Hiện vùng mô" value={showRegions} onChange={setShowRegions} />
      </Sheet>
      <Sheet visible={menu} title="Tùy chọn phiếu" testID="bang-menu" onClose={() => setMenu(false)}>
        {cards && (
          <Text testID="trang-thai-nhap" style={[{ color: dirty ? C.amber : C.textBody, fontSize: T.small }, numeric]}>
            {dirty
              ? 'Chưa lưu thay đổi'
              : savedAt
                ? server
                  ? (sync?.label ?? 'Đã lưu tạm')
                  : savedLabel(savedAt, nowIso)
                : 'Chưa nhập nội dung'}
          </Text>
        )}
        <ServerDraftNotice kind={syncKind} id={syncId} />
        <MenuRows
          close={() => setMenu(false)}
          items={[
            ...(cards
              ? [{ label: 'Xem hướng dẫn', icon: 'help-circle-outline' as const, onPress: () => setGuide(true) }]
              : []),
            ...(cards && image && page
              ? [{ label: 'Xem ảnh', icon: 'images-outline' as const, onPress: () => setPhotoOpen(true) }]
              : []),
            ...(cards && !pending
              ? [
                  {
                    label: 'Lưu nháp',
                    icon: 'save-outline' as const,
                    disabledReason: busy ? 'Đang lưu…' : undefined,
                    onPress: () => void saveDraftOnly(),
                  },
                ]
              : []),
            ...(image && !boundSetId
              ? [{ label: 'Đổi ảnh đánh giá', icon: 'images-outline' as const, onPress: () => setPickImage(true) }]
              : []),
            ...(pending
              ? [
                  {
                    label: sectioned ? 'Xem lại 5 ảnh' : 'Về bước gán vùng mô',
                    icon: 'arrow-back' as const,
                    disabledReason: busy ? 'Đang lưu…' : undefined,
                    onPress: () => void openTool('tissue'),
                  },
                  {
                    label: SAVE_PHOTOS,
                    icon: 'save-outline' as const,
                    disabledReason: busy ? 'Đang lưu…' : undefined,
                    onPress: () => void savePhotos(),
                  },
                  {
                    label: 'Thoát, làm tiếp sau',
                    icon: 'exit-outline' as const,
                    disabledReason: busy ? 'Đang lưu…' : undefined,
                    onPress: () =>
                      confirmDanger(
                        LEAVE_VISIT.title,
                        LEAVE_VISIT.message,
                        () => void pauseCapture(),
                        'Thoát',
                        'Ở lại',
                      ),
                  },
                ]
              : [
                  {
                    label: draftId ? 'Bỏ phiếu chưa hoàn tất' : 'Bỏ phiếu này',
                    icon: 'trash-outline' as const,
                    danger: true,
                    testID: 'bo-nhap',
                    onPress: dropDraft,
                  },
                ]),
          ]}
        />
      </Sheet>
      {pending && askQuality && (
        <PhotoQualitySheet
          uri={pending.measured.uri}
          close={() => setAskQuality(false)}
          retake={() => {
            setAskQuality(false);
            void retakePhoto(pending.measured.key);
          }}
          answer={(value) => {
            setAskQuality(false);
            void finish(value);
          }}
        />
      )}
      {guide && <Guide color={C.primary} topic={topic} close={() => setGuide(false)} />}
      <Sheet
        centered
        visible={missingSheet}
        title={`Còn ${count} mục cần hoàn thành`}
        testID="bang-con-thieu"
        onClose={() => setMissingSheet(false)}
      >
        {missingReview && <TextLink label={missingReview} onPress={focusCoverage} />}
        {missingByGroup.map((g) => (
          <View key={g.code} style={{ gap: space.xxs }}>
            <Text
              style={{ ...boxText.body, color: C.text, fontWeight: '600' }}
            >{`${pageOf(g.code, g.items[0].criterionId) + 1}. ${g.title}`}</Text>
            {g.items.map((x, i) => (
              <Pressable
                key={i}
                testID={`thieu-${x.criterionId ?? `${g.code}-${i}`}`}
                accessibilityRole="button"
                accessibilityLabel={`${x.message} Chạm để mở`}
                onPress={() => jumpTo(x)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 44 }}
              >
                <Text style={{ ...boxText.body, flex: 1, color: C.textBody }}>{x.message}</Text>
                <AppIcon name="chevron-forward" size={16} color={C.textSoft} />
              </Pressable>
            ))}
          </View>
        ))}
      </Sheet>
      <Sheet
        visible={pickImage && !boundSetId}
        title="Chọn ảnh đánh giá"
        testID="bang-chon-anh"
        onClose={() => setPickImage(false)}
      >
        {images.slice(0, 12).map((im) => (
          <Pressable
            key={im.id}
            testID={`chon-anh-${im.id}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: im.id === imgId }}
            accessibilityLabel={`${im.id}, ${imageSourceLine(im, records)}${im.id === imgId ? ', đang chọn' : ''}`}
            onPress={() => changeImage(im.id)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.s,
              minHeight: 56,
              borderBottomWidth: 1,
              borderBottomColor: C.divider,
            }}
          >
            <AppIcon
              name={im.id === imgId ? 'radio-button-on' : 'radio-button-off'}
              size={20}
              color={im.id === imgId ? C.primary : C.textSoft}
            />
            <View style={{ flex: 1 }}>
              <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{imageSourceLine(im, records)}</Text>
              <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{imageCode(im.id)}</Text>
            </View>
          </Pressable>
        ))}
        {imgSet ? null : <Button label="Không gắn ảnh" variant="secondary" onPress={() => changeImage(null)} />}
      </Sheet>
    </Screen>
  );
}

// Dùng trình xem tại chỗ cho cả ảnh đã lưu và ảnh chưa có trong hồ sơ.
function CompareCol({
  title,
  image,
  at,
  timed,
  area,
  method,
  testID,
  stacked,
  headings,
  index,
}: {
  headings: ReturnType<typeof usePairHeading>;
  index: number;
  title: string;
  image: WoundImage;
  at: string | null;
  timed: boolean;
  area: number | null;
  method?: string;
  testID: string;
  stacked: boolean;
}) {
  const [box, setBox] = useState(0);
  const [open, setOpen] = useState(false);
  const date =
    at && image.capture?.sourceDateKnown !== false
      ? fmtDate(vn(at).slice(0, 10)) + (timed ? ' · ' + vn(at).slice(11, 16) : '')
      : 'Chưa rõ ngày chụp';
  const available = !!image.uri || image.demoAsset != null;
  const photo = { ...image, tissue: undefined };
  return (
    <View testID={testID} style={{ flex: stacked ? undefined : 1, minWidth: 0, gap: space.xs }}>
      <View style={{ minHeight: headings.minHeight }}>
        <View style={{ gap: space.xxs }} onLayout={(e) => headings.measure(index, e.nativeEvent.layout.height)}>
          <Text style={{ color: C.text, fontWeight: '700' }}>{title}</Text>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{date}</Text>
        </View>
      </View>
      {available ? (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={`Phóng to ảnh ${title.toLowerCase()}, ${date}`}
          onPress={() => setOpen(true)}
          onLayout={(e) => setBox(e.nativeEvent.layout.width)}
          style={{
            width: '100%',
            aspectRatio: 1,
            borderRadius: radius.m,
            overflow: 'hidden',
            justifyContent: 'center',
            backgroundColor: C.photoPlaceholder,
          }}
        >
          {box > 0 && <OverlayPhoto im={photo} width={box} maxHeight={box} overlay testID={testID + '-anh'} />}
          <ExpandBadge compact={!stacked} />
        </Pressable>
      ) : (
        <View
          style={{
            aspectRatio: 1,
            width: '100%',
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: C.surfaceMuted,
          }}
        >
          <Muted>Thiếu tệp ảnh</Muted>
        </View>
      )}
      <Text testID={testID + '-so-do'} style={[{ color: C.text, fontWeight: '700', fontSize: T.titleM }, numeric]}>
        {area !== null ? formatAreaDisplay(area) : 'Chưa đo'}
      </Text>
      {area !== null && <AreaMethod method={method || 'Chưa ghi phương pháp đo'} />}
      {open && available && (
        <Modal visible animationType="fade" onRequestClose={() => setOpen(false)}>
          <FullWoundPhoto image={photo} title={title + ' · ' + date} overlay close={() => setOpen(false)} />
        </Modal>
      )}
    </View>
  );
}

export type { Problem };

type UsageClock = { shown: Set<string>; extrasOpened: number; activeMs: number; since: number | null };
const usageStart = (u: FormUsage | null | undefined): UsageClock => ({
  shown: new Set(u?.shown ?? []),
  extrasOpened: u?.extrasOpened ?? 0,
  activeMs: u?.activeMs ?? 0,
  since: Date.now(),
});
/** Cộng dồn thời gian thao tác tới lúc này; pause = true khi ứng dụng chạy nền. */
function usageCommit(u: UsageClock, pause = false): FormUsage {
  const t = Date.now();
  if (u.since !== null) u.activeMs += Math.max(0, t - u.since);
  u.since = pause ? null : t;
  return { shown: [...u.shown], extrasOpened: u.extrasOpened, activeMs: Math.round(u.activeMs) };
}
const usageReset = (u: UsageClock, from: FormUsage | null) => {
  Object.assign(u, usageStart(from));
};
const stripUsage = (c: CriteriaDraft): CriteriaDraft => {
  const { usage: _u, ...rest } = c;
  void _u;
  return rest;
};

/** Chú thích ảnh gọn: mã lần khám đứng trước ngày giờ, bỏ tiền tố "Ảnh lần khám" để không xuống ba dòng ở màn 360. */
function compactCaption(im: WoundImage, records: NonNullable<Parameters<typeof imageSourceLine>[1]>): string {
  return imageSourceLine(im, records);
}
