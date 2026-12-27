import { applyShareEvaluation, type EvaluationShare } from './shareEvaluation';
import {
  BarcodeError,
  barcodeOwner,
  barcodePlan,
  linkBarcode,
  type NativeReview,
  nativeDecision,
  assertSameScan,
  type ScanDecision,
} from './barcode';
import { writeDemoPhoto, removeDemoPhoto, readDemoPhoto, pruneDemoPhotos } from './demoBarcodePhoto';
import { demoPlan, saveDemoLink, type DemoScan } from './demoBarcode';
import { barcodeVault, hospitalSite, demoBarcodeMode } from './barcodeVault';
import * as Crypto from 'expo-crypto';
import { createWritePath } from './writePath';
import { canAddReport, canHandleReport, canManagePatient, canResolveSyncError } from './access';
import { ACTIVATION_DAYS, generateActivationCode, hashDemoPassword, availableDemo, isSampleAccount } from './auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { readLessons, type Lesson } from './capture/lessons';
import { createPersistence, withSetImages } from './persistence';
import { newIntegrityIssues, type IntegrityIssue } from './integrity';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';

import { reassignDevice } from './devices';
import { cleanCue } from './patientMatch';
import { CLOSURE_CONFIRM_DAYS, addDays, isScheduled, localDay } from './course';
import { CARE_ITEMS, LIFECYCLE } from './maintenance';
import { assignBlocker, catalogErrors, DEVICE_MODEL, STA_ERROR_FAULT } from './deviceState';
import { buildFilename } from './naming';
import { archiveBlocker, isArchived, splitDoctorPatientPatch, validateWoundLocation } from './patientRecord';
import { isoToVn, patientEditEntries, validateNewPatient, validatePatientEdit } from './patientIdentity';
import { revisitDateBlocker, woundDeleteBlocker } from './woundStatus';
import { retakeBlocker, type ImageLabel, withLabelConfirmed, withLabelPatch } from './imageLabel';
import { isPendingCapture } from './pendingCapture';
import { protocolProblem } from './capture/protocol';
import { applyCompletedCapture, type DraftRef } from './captureAssessment';
import {
  applyImageMarks,
  recordReference,
  reconcileReference,
  type ImageMarksInput,
  applyLabeledEvaluation,
  applyWoundCause,
  codeOnlyPatient,
  nextPatientCode,
  vnTimestamp,
  type CaptureRecordInput,
} from './captureRecord';
import { gateRecordValid } from './capture/gate';
import type {
  AssessmentDraft,
  AssessmentLabels,
  CauseConfirmationCode,
  CauseGroupCode,
  CauseSubtypeCode,
  LocationCode,
} from './clinicalCatalog';
import { causeProblem } from './clinicalCatalog';
import { createEmpty, createSeed } from './seed';
import { serverClient } from './serverApi';
import { createServerWorkspace, toAppData, type ServerState } from './serverWorkspace';
import { serverClinical } from './serverClinical';
import { connectPhotos } from './photoFiles';
import { draftFiles as serverDraftFiles } from './draftFiles';
import { createDraftShelf } from './draftShelf';
import {
  draftsOnDevice,
  draftSummary,
  draftSyncInfo,
  type DraftKind,
  type DraftSummary,
  type DraftSyncInfo,
} from './draftSync';
import { applyPaperConsent, consentProblem, withdrawConsent } from './consent';
import { features } from './variant';
import { applyDiscardDraft, applyFinalizeDraft, applySaveDraft, type Prefill } from './evaluationDraft';
import { applyFinalizeCriteria, applySaveCriteriaDraft, type CriteriaDraft } from './criteriaAssessment';
import {
  applyCatalogEdit,
  applyPublishPrepared,
  currentCatalog,
  ensureTrialCatalog,
  type CatalogEdit,
} from './criteriaCatalog';
import { saveExperience, type Experience } from './experienceSurvey';
import {
  applyCampaignMin,
  applyCampaignStatus,
  applyCreateCampaign,
  applyDiscardResponseEdit,
  applySaveResponse,
  applySubmitResponse,
  ensureDefaultCampaign,
  lockedVersions,
  type SurveyResponse,
} from './criteriaSurvey';
import {
  applyRefreshReconfirm,
  applyDisplayCover,
  applyChangeRepresentative,
  applyDropCaptureDraft,
  applySaveCaptureDraft,
  canAccessCaptureDraft,
  assessmentSourceProblem,
  markSourceProblem,
} from './captureSet';
import { draftImageBackend, webSetImages } from './draftImageBackend';
import { draftFiles, persistDraftShots, restoreDraft, staleDraftFiles } from './draftImages';
import { applyDiscardPlanDraft, applySavePlanDraft, planDraftOf } from './planCard';
import { applyClinicalForm, type Answers, type FormTarget } from './clinicalQuestions';
import { applyArchive, applyEndWound, applyReopenWound, applyRestore } from './tracking';
import { afterSend, defaultTransport, type SendState } from './photoSend';
import {
  DEMO_ACCOUNT_DEPARTMENT,
  DEPT_TEMPLATES_RETIRED,
  TemplateError,
  DEMO_CRITERIA,
  DEMO_DEPARTMENTS,
  type CustomAssessment,
} from './deptTemplate';
import { canLoadPlan, inEffectVersion, loadBlocker, migratePlans, planDeleteBlocker } from './planVersion';
import { awaitsWrongWoundAnswer, WRONG_WOUND_WAITING, wrongWoundReports } from './wrongWound';
import { applySavePlan } from './planSave';
import { reportTarget, startBlocker } from './patientFlow';
import { recordSession, sessionOwner, sessionsOfPatient as patientSessionsOf } from './patientSessions';
import { patientCanSeeImage } from './patientView';
import { buildDeviceLink, buildDeviceSession, type SessionEntry } from './patientDeviceRecords';
import { patientQueue, serverPatient } from './serverPatient';
import {
  applyExtension,
  extendBlocker,
  isOpenStatus,
  pendingExtension,
  protocolVersions,
  runBlocker,
  settlePlans,
} from './planLifecycle';
import { protocolSlots, slotChangeBlocker } from './sessionSchedule';
import { sharedSessionMemory } from './device/session-tracker';
import type {
  Account,
  AppData,
  AuditEntry,
  CaptureSetDraft,
  Device,
  DeviceEvent,
  DeviceLifecycle,
  DeviceLinkLog,
  DeviceSession,
  Evaluation,
  Patient,
  SessionNote,
  SymptomReport,
  TreatmentPlan,
  Wound,
  WoundImage,
} from './types';

// v2: dữ liệu demo theo đợt điều trị (ngày tính từ hôm nay); bản v1 cũ không được đọc lại.
// Stage 9C (gói B, D): đọc ghi bền qua tầng hạ tầng src/lib/persistence.ts (một hàng ghi, giữ bản sao khi dữ liệu hỏng).
const persistence = createPersistence<AppData>(
  Platform.OS === 'web' ? withSetImages(AsyncStorage, webSetImages, () => Crypto.randomUUID()) : AsyncStorage,
);

/** Kho cho hàng đợi đồng bộ máy chủ (syncQueue.ts), tách khỏi khóa dữ liệu hồ sơ. */
export const queueStorage = AsyncStorage;

export const nowIso = () => new Date().toISOString();
export const todayIso = () => localDay();

async function persistImageFile(uri: string, imageId: string, ext: string): Promise<string> {
  if (Platform.OS === 'web') {
    if (uri.startsWith('data:')) return uri;
    // Ảnh nháp lưu trong IndexedDB (idb:nhap-...): đọc lại để chép thành ảnh chính thức.
    if (uri.startsWith('idb:')) {
      const shown = await draftImageBackend.get(uri);
      if (!shown) throw new Error('Không còn ảnh nháp trên trình duyệt. Chụp lại ảnh này.');
      uri = shown;
    }
    const response = await fetch(uri);
    if (!response.ok) throw new Error('Không đọc được tệp ảnh.');
    const blob = await response.blob();
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Không lưu được ảnh trên trình duyệt.'));
      reader.readAsDataURL(blob);
    });
  }
  // Lưu tệp theo mã ảnh ổn định; tên hiển thị/xuất là siêu dữ liệu riêng, nên đổi tên
  // không bao giờ chạm vào nội dung ảnh (đặc tả 4.4, 12).
  const { Directory, File, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, 'wound-images');
  if (!dir.exists) dir.create();
  const dest = new File(dir, `${imageId}.${ext}`);
  if (dest.exists) dest.delete();
  await new File(uri).copy(dest);
  return dest.uri;
}

/** Xóa tệp ảnh của ứng dụng (tệp tạm của ảnh chờ, hoặc tệp đã chép khi lần ghi dữ liệu lỗi). Trên web ảnh là data URL nên không có tệp. */
async function removeImageFile(uri: string | undefined): Promise<void> {
  if (!uri || Platform.OS === 'web' || uri.startsWith('data:')) return;
  try {
    const { File } = await import('expo-file-system');
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Xóa tệp là dọn dẹp, không ảnh hưởng dữ liệu; lỗi xóa không chặn thao tác.
  }
}

/** Hồ sơ có cùng số điện thoại (quy tắc trùng của addPatient). Màn hình bắt lỗi này để cho bác sĩ xem hồ sơ trùng. */
export class DuplicatePatientError extends Error {
  constructor(
    public duplicate: Patient,
    message?: string,
  ) {
    super(
      message ??
        `Số điện thoại đã có hồ sơ. Nếu bệnh nhân đã tự đăng ký, hãy nhờ quản trị viên phân công hồ sơ đó thay vì tạo hồ sơ mới.`,
    );
    this.name = 'DuplicatePatientError';
  }
}

/** Giai đoạn B (CN1 H3): chỉ trùng số điện thoại. Không chặn; nơi gọi hỏi bác sĩ rồi gọi lại với allowPhoneDuplicate. */
export class PhoneDuplicateWarning extends Error {
  constructor(public duplicates: Patient[]) {
    super(`Số điện thoại đã dùng cho ${duplicates.length} hồ sơ khác.`);
    this.name = 'PhoneDuplicateWarning';
  }
}

interface Store {
  ready: boolean;
  /** Khác null: bác sĩ đang làm việc trên hồ sơ của máy chủ (serverWorkspace.ts); data, me lấy từ máy chủ. */
  server: ServerState | null;
  /** Mở hồ sơ của tài khoản bác sĩ vừa đăng nhập máy chủ. Dữ liệu trên máy giữ nguyên, không trộn. */
  openServer: () => Promise<void>;
  /** Tải lại danh sách và các hồ sơ đang mở. Có patientId thì chỉ tải lại hồ sơ đó. */
  refreshServer: (patientId?: string) => Promise<void>;
  /** Tải đủ hồ sơ máy chủ trước khi mở màn, và giữ trong lúc màn còn mở. photoId: ảnh gốc màn cần để đo hoặc đánh dấu. */
  holdRecord: (patientId: string) => () => void;
  openRecord: (patientId: string, photoId?: string) => Promise<void>;
  /** Tình trạng giữ nháp trên máy chủ. undefined khi không có nháp đó hoặc đang dùng dữ liệu trên máy (nháp đã ghi xuống máy). */
  getDraftSyncInfo: (kind: DraftKind, id: string) => DraftSyncInfo | undefined;
  /** Đếm theo công việc, không trùng. Dùng dữ liệu trên máy thì mọi số là 0. */
  getDraftSummary: () => DraftSummary;
  /** Số công việc nháp chưa gửi xong đang giữ trên điện thoại này. */
  getDraftsOnDevice: () => number;
  /** Gửi lại một nháp. Ném lỗi khi máy chủ vẫn chưa giữ được. Không tự ghi đè bản của máy khác. */
  retryDraftSync: (kind: DraftKind, id: string) => Promise<void>;
  /** Trạng thái 'conflict': giữ bản của máy này (ghi đè máy chủ) hoặc lấy bản trên máy chủ (bỏ bản của máy này). Giao diện hỏi bác sĩ trước. */
  resolveDraftConflict: (kind: DraftKind, id: string, keep: 'mine' | 'server') => Promise<void>;
  /** Tạo hồ sơ theo mã trên máy chủ. Trả mã hồ sơ. */
  createServerPatient: (age: number, sex: NonNullable<Patient['demographics']>[number]['sex']) => Promise<string>;
  data: AppData;
  me: Account | null;
  loginDemo: (role: Account['role']) => void;
  setResearchConsent: (consent: boolean) => Promise<void>;
  /** Bản thu thập: bác sĩ khai tên lần đầu mở ứng dụng. */
  setupDoctor: (name: string) => Promise<void>;
  /** Bản thu thập: bác sĩ phụ trách ghi nhận phiếu đồng ý đã ký; null là bệnh nhân rút đồng ý. */
  recordPaperConsent: (patientId: string, form: { date: string; code: string } | null) => Promise<void>;
  logout: () => void;
  finishOnboarding: () => Promise<void>;
  resetDemo: () => void;
  /**
   * Giai đoạn B (CN1 H1, H3): cần họ tên, ngày sinh, giới tính, số điện thoại. Trùng cả ba trường thì ném DuplicatePatientError;
   * chỉ trùng số thì ném PhoneDuplicateWarning trừ khi allowPhoneDuplicate.
   */
  addPatient: (
    p: Omit<Patient, 'id' | 'code' | 'createdAt' | 'researchCode' | 'birthYear'> & { birthDate: string },
    woundLocation?: string,
    opts?: { allowPhoneDuplicate?: boolean },
  ) => Promise<{ patient: Patient; activation: Activation }>;
  /**
   * Quản trị: chỉ đổi bác sĩ phụ trách (Q01, giữ nguyên như cũ). Bác sĩ phụ trách: họ tên, năm sinh, số điện thoại, đồng ý nghiên cứu;
   * trường khác (doctorId, id, code, lưu trữ) bị từ chối. Nhánh bác sĩ ghi bộ nhớ máy trước rồi mới cập nhật (CR-01).
   */
  updatePatient: (id: string, patch: Partial<Patient>) => Promise<void>;
  /** Lưu trữ (xóa mềm) hoặc khôi phục hồ sơ; chỉ bác sĩ phụ trách. Không xóa dữ liệu nào. */
  setPatientArchived: (id: string, archived: boolean) => Promise<void>;
  /** locationCode khi chọn bằng sơ đồ cơ thể, danh mục (location là câu đã ghép, kèm mô tả). */
  /** extra.cause, extra.onsetDate khai báo khi tạo vết (không bắt buộc). */
  addWound: (
    patientId: string,
    location: string,
    group?: string,
    locationCode?: LocationCode,
    extra?: {
      cause?: { group: CauseGroupCode; subtype: CauseSubtypeCode | null; confirmation?: CauseConfirmationCode };
      onsetDate?: string;
      onsetUnknown?: boolean;
    },
  ) => Promise<Wound>;
  /** Sửa vị trí (và nhóm tổn thương) của vết thương; giữ woundId, patientId, mã vết. Trạng thái chỉ đổi qua recordClosure. */
  updateWound: (id: string, patch: Partial<Wound>) => Promise<void>;
  deleteWound: (woundId: string) => Promise<void>;
  setWoundRevisit: (woundId: string, on: boolean, date?: string) => Promise<void>;
  /** Bác sĩ phụ trách chụp cho vết của hồ sơ mình; bệnh nhân chỉ gửi ảnh sau điều trị cho vết của mình, gắn phiên (A9). */
  addImage: (args: {
    woundId: string;
    uri: string;
    ext: WoundImage['ext'];
    captureDate: string;
    source: 'doctor' | 'patient';
    capture?: WoundImage['capture'];
    sessionId?: string;
  }) => Promise<WoundImage>;
  /** Giai đoạn B (CN2): lưu nhãn đang gán (nháp). Sửa nhãn đã xác nhận thì nhãn về Đang gán. Có lịch sử. */
  saveImageLabel: (
    imageId: string,
    patch: Omit<ImageLabel, 'confirmedAt' | 'confirmedBy' | 'updatedAt' | 'updatedBy'>,
  ) => Promise<void>;
  /** K1: bác sĩ xác nhận nhãn khi đủ nhãn, đã chọn tin cậy và chất lượng Đạt. */
  confirmImageLabel: (imageId: string) => Promise<void>;
  // CR-01: các thao tác lưu lâm sàng chỉ hoàn tất khi đã ghi xong vào bộ nhớ máy; lỗi ghi thì từ chối và dữ liệu trên màn không đổi.
  labelImage: (imageId: string, area: number | null, method: string | undefined, note?: string) => Promise<void>;
  setExcluded: (imageId: string, reason: string | null) => Promise<void>;
  requestRetake: (imageId: string, note: string | null) => Promise<void>;
  addEvaluation: (e: Omit<Evaluation, 'id' | 'doctorId'>) => Promise<void>;
  /** Lưu ảnh đã qua cổng điều kiện cùng kiểm chứng và đánh giá theo danh mục, một lần ghi (captureRecord.ts). */
  /** Lưu nhãn của ảnh đã có (luồng gán nhãn dùng chung). Không tạo lượt khám, phiếu; giữ nguồn và thời điểm ảnh. */
  saveImageMarks: (input: ImageMarksInput) => Promise<void>;
  /** Giữ hoặc xóa (null) phần gán nhãn đang làm dở của một ảnh. */
  setLabelDraft: (imageId: string, draft: { step: string; state: string } | null) => Promise<void>;
  /** input.set (nếu có) để mã bộ, mã ảnh hỗ trợ trống: kho cấp mã. */
  saveCaptureRecord: (
    input: CaptureRecordInput,
    ref: DraftRef,
  ) => Promise<{
    patientId: string;
    woundId: string;
    imageId: string;
    evaluationId: string;
    duplicate: boolean;
    captureSetId?: string;
  }>;
  /** Tự lưu nháp bộ ảnh sau mỗi ảnh hợp lệ (chép tệp ảnh vào bộ nhớ ứng dụng để mở lại được). Trả nháp đã lưu. */
  saveCaptureDraft: (draft: CaptureSetDraft) => Promise<CaptureSetDraft>;
  restoreCaptureDraft: (draft: CaptureSetDraft) => Promise<{ draft: CaptureSetDraft; missing: number[] }>;
  /** Bỏ nháp bộ ảnh (giao diện hỏi xác nhận trước). */
  dropCaptureDraft: (id: string) => Promise<void>;
  /** Đổi ảnh đại diện của bộ đã lưu (kết quả cũ ở lại với ảnh cũ). */
  changeCover: (setId: string, imageId: string) => Promise<void>;
  changeRepresentative: (setId: string, imageId: string) => Promise<void>;
  /** Khảo sát bộ tiêu chí. */
  recordExperience: (form: Experience, submit: boolean) => Promise<void>;
  saveSurveyResponse: (r: SurveyResponse) => Promise<void>;
  submitSurveyResponse: (r: SurveyResponse) => Promise<void>;
  /** Hủy thay đổi chưa gửi của phản hồi đã gửi. */
  discardSurveyEdit: (campaignId: string) => Promise<void>;
  createSurveyCampaign: (input: { name: string; catalogVersion: number; minEvaluations: number }) => Promise<string>;
  setSurveyCampaignStatus: (id: string, status: 'open' | 'closed') => Promise<void>;
  setSurveyCampaignMin: (id: string, min: number) => Promise<void>;
  /** Phát hành phiên bản danh mục đang chuẩn bị (bị chặn khi phiên bản hiện hành đang được khảo sát). */
  publishPreparedCatalog: () => Promise<number>;
  /** Đánh giá theo danh mục cho vết có sẵn (màn Đánh giá). */
  addLabeledEvaluation: (input: { woundId: string; imageId?: string; labels: AssessmentLabels }) => Promise<void>;
  /** Tạo (không có id) hoặc sửa mẫu của khoa; sửa thì tăng phiên bản. Trả mã mẫu. */
  saveDeptTemplate: (input: {
    id?: string;
    departmentCode: string;
    name: string;
    criteriaIds: string[];
  }) => Promise<string>;
  /** Lưu một lần đánh giá theo mẫu của khoa. Trả mã đánh giá. */
  addCustomEvaluation: (input: {
    woundId: string;
    custom: Omit<CustomAssessment, 'recordedBy' | 'recordedAt'>;
  }) => Promise<string>;
  /** Lưu phiếu nháp (cho phép thiếu trường). Có nháp của mình cho vết này thì cập nhật nháp đó. Trả mã nháp. */
  saveEvaluationDraft: (input: {
    woundId: string;
    draft: AssessmentDraft;
    imageId?: string | null;
    visitId?: string | null;
    prefill: Prefill | null;
  }) => Promise<string>;
  /** Lưu nháp biểu mẫu phác đồ của một vết (không tạo phiên bản). Trả mã nháp. */
  savePlanDraft: (input: { patientId: string; woundId: string; form: Record<string, unknown> }) => Promise<string>;
  /** Bỏ nháp phác đồ của mình cho một vết. */
  discardPlanDraft: (woundId: string) => Promise<void>;
  /** Bỏ nháp (giao diện hỏi xác nhận trước). */
  discardEvaluationDraft: (draftId: string) => Promise<void>;
  /** Hoàn tất nháp thành đúng một phiếu chính thức (bấm lặp không tạo bản trùng). */
  finalizeEvaluationDraft: (
    draftId: string,
    input: { labels: AssessmentLabels; imageId?: string },
  ) => Promise<{ evaluationId: string; duplicate: boolean }>;
  /** Phiếu 6 bước theo danh mục tiêu chí dùng chung. */
  saveCriteriaDraft: (input: {
    woundId: string;
    criteria: CriteriaDraft;
    imageId: string | null;
    visitId: string | null;
    draftId?: string | null;
  }) => Promise<string>;
  finalizeCriteria: (draftId: string) => Promise<{ evaluationId: string; duplicate: boolean }>;
  /** Quản trị viên đổi danh mục tiêu chí (mỗi lần một phiên bản). Trả số phiên bản hiện hành. */
  editCriteriaCatalog: (edit: CatalogEdit) => Promise<number>;
  /** Kết thúc theo dõi một vết (lý do bắt buộc). Trả mã sự kiện để hoàn tác. */
  endWoundTracking: (input: { woundId: string; reason: string; note?: string }) => Promise<string>;
  /** Mở lại theo dõi (cũng là hoàn tác): vết về đúng trạng thái trước khi kết thúc. */
  reopenWoundTracking: (input: { woundId: string; reason: string }) => Promise<void>;
  /** Lưu trữ hồ sơ có lý do, ngày hiệu lực, xác nhận hệ quả. Trả mã sự kiện. */
  archivePatient: (input: {
    patientId: string;
    reason: string;
    effectiveDate: string;
    confirmed: boolean;
  }) => Promise<string>;
  /** Khôi phục hồ sơ (cũng là hoàn tác). Không giao lại máy, không khởi động lại điều trị. */
  restorePatient: (input: { patientId: string; reason: string }) => Promise<void>;
  /** Gửi (hoặc gửi lại) ảnh bệnh nhân chụp tại nhà; trả trạng thái sau lần gửi. */
  sendPatientImage: (imageId: string) => Promise<SendState>;
  /** Sửa nguyên nhân vết thương; nguyên nhân cũ giữ trong causeHistory. */
  /** Ghi chú nhận diện hồ sơ (chuỗi trống là xóa). Chỉ hồ sơ trên máy; máy chủ chưa có chỗ lưu. */
  setPatientCue: (id: string, text: string) => Promise<void>;
  recordDemographics: (
    id: string,
    age: number,
    sex: NonNullable<Patient['demographics']>[number]['sex'],
  ) => Promise<void>;
  /** Lưu câu trả lời một lần, sau phiên hoặc kết cục. Máy chủ chưa có chỗ lưu, giao diện ẩn lối vào. */
  saveClinicalForm: (input: FormTarget & { answers: Answers }) => Promise<void>;
  setWoundCause: (
    woundId: string,
    cause: { group: CauseGroupCode; subtype: CauseSubtypeCode | null; confirmation?: CauseConfirmationCode },
    onset?: string | null,
  ) => Promise<void>;
  /** Tạo hồ sơ chỉ có mã (BN-xxx). Không thu họ tên, điện thoại, ngày sinh. */
  confirmDemoScan: (scan: DemoScan, expected: ScanDecision, active: () => boolean, photo?: string) => Promise<Patient>;
  scanPatient: (review: NativeReview, active: () => boolean) => Promise<Patient>;
  readBarcode: (id: string) => Promise<string>;
  /**
   * Giai đoạn B (CN3 P2, P6, P7): vết đang có phác đồ mở (nháp, đang áp dụng, tạm dừng) thì lưu thành phiên bản mới của phác đồ đó.
   * Không có thì tạo phác đồ mới cho đợt khác, cần ảnh căn cứ hợp lệ trong ngày (P1, P3): basisImageId.
   */
  savePlan: (
    p: Omit<
      TreatmentPlan,
      'id' | 'version' | 'editedBy' | 'editedAt' | 'protocolId' | 'patientAckAt' | 'suggestedBasisImageId' | 'statusLog'
    > & { id?: string },
  ) => Promise<void>;
  /** Giai đoạn B (CN3 P8, AU-08): bác sĩ tạm dừng hoặc tiếp tục phiên bản đang áp dụng, bắt buộc lý do. Không đổi trạng thái vết. */
  setPlanPaused: (planId: string, paused: boolean, reason: string) => Promise<void>;
  /** Giai đoạn B (CN3 P9, AU-09): xóa phác đồ chưa có phiên, bắt buộc lý do; ghi nhật ký. */
  deletePlan: (protocolId: string, reason: string) => Promise<void>;
  /** Giai đoạn B (AU-04): bệnh nhân xác nhận đã đọc phiên bản đang áp dụng; chỉ sau đó mới nạp liệu trình được. Logic chốt 25/11 (M32): cũng xác nhận ngày kết thúc mới sau gia hạn. */
  acknowledgePlan: (planId: string) => Promise<void>;
  /** Logic chốt 25/11 (M32): gia hạn ngày kết thúc, không tạo phiên bản, bắt buộc lý do; bệnh nhân phải xác nhận đã đọc. */
  extendPlan: (protocolId: string, toEnd: string, reason: string) => Promise<void>;
  /** M22, M34: kết thúc sớm phác đồ, bắt buộc lý do. Không gửi lệnh nào xuống thiết bị. */
  endPlan: (protocolId: string, reason: string) => Promise<void>;
  /** M29: bác sĩ hoãn hoặc hủy một phiên dự kiến chưa diễn ra, bắt buộc lý do. */
  changeSessionSlot: (input: {
    protocolId: string;
    date: string;
    kind: 'postpone' | 'cancel';
    newDate?: string;
    reason: string;
  }) => Promise<void>;
  /** M27: điện thoại bệnh nhân ghi mốc máy báo STA running (on) hoặc bỏ mốc khi mất kết nối giữa phiên (off). */
  setSessionLive: (input: { patientId: string; woundId?: string; startedAt: string } | null) => void;
  setDevicePower: (deviceId: string, on: boolean) => void;
  simulateSession: (deviceId: string) => { ok: boolean; message: string };
  /** Giai đoạn B (CN4 D1, AU-25): quản trị thêm, sửa danh mục máy (mã, số sê-ri, dòng máy). */
  registerDevice: (input: { code: string; serial: string }) => Promise<void>;
  updateDevice: (deviceId: string, input: { code: string; serial: string }) => Promise<void>;
  /** Giao máy (CN4 D2, D8): chỉ máy Sẵn sàng, bệnh nhân có phác đồ đang hoạt động và chưa giữ máy khác. null là thu hồi. */
  assignDevice: (deviceId: string, patientId: string | null) => Promise<void>;
  /** Giai đoạn B (CN4 D5): bác sĩ ghi đã xử lý lỗi máy, bắt buộc ghi chú. Ứng dụng không gửi lệnh khắc phục xuống máy. */
  clearDeviceFault: (deviceId: string, note: string) => Promise<void>;
  /** Giai đoạn B (CN4 D4, AU-27): bệnh nhân kết nối, ngắt kết nối máy của mình; chỉ ghi nhật ký, không đổi lớp USB/UART. */
  recordDeviceConnection: (kind: 'connect' | 'disconnect', transport: string) => Promise<void>;
  /** Trả câu báo khi báo cáo đã gửi nhưng máy chủ chưa đưa vào hồ sơ. */
  addReport: (r: Omit<SymptomReport, 'id' | 'date' | 'handled'>) => Promise<string | null>;
  /** Bản ghi máy chủ giữ lại: đưa vào hồ sơ, hoặc ghi lý do không dùng. */
  resolveHeld: (id: string, action: 'accept' | 'dismiss', note?: string) => Promise<void>;
  dismissServerNotice: () => void;
  /** outcome: bắt buộc với báo cáo phác đồ sai vết. plan_wrong kết thúc phác đồ. */
  setReportHandled: (id: string, outcome?: SymptomReport['outcome']) => Promise<void>;
  updateAccount: (id: string, patch: Partial<Account>) => Promise<void>;
  resolveSyncError: (id: string) => Promise<void>;
  setSessionPain: (
    sessionId: string,
    pain: Pick<SessionNote, 'painBefore' | 'painAfter' | 'burning' | 'stinging' | 'rednessNextDay' | 'swellingNextDay'>,
  ) => Promise<void>;
  markCareDone: (deviceId: string, itemId: string) => Promise<void>;
  /** Quy trình kết thúc đợt khi liền thương (FDA 2006: xác nhận ở hai lần khám cách 2 tuần), rồi theo dõi. */
  recordClosure: (
    woundId: string,
    step: 'check1' | 'confirm' | 'not_healed' | 'reopen' | 'end_follow_up' | 'pause' | 'resume',
  ) => Promise<void>;
  setLifecycle: (deviceId: string, next: DeviceLifecycle) => Promise<void>;
  /** Ghi một lần gửi cấu hình xuống máy; chỉ bệnh nhân của hồ sơ. Trả bản ghi để màn theo dõi gắn phiên với đúng lần nạp. */
  recordDeviceLink: (entry: Omit<DeviceLinkLog, 'id' | 'at' | 'by'>) => Promise<DeviceLinkLog>;
  /** FR7: kiểm lại điều kiện nạp trên dữ liệu mới nhất ngay trước khi gửi. Trả lý do chặn hoặc null. */
  loadBlockerNow: (input: { patientId: string; woundId: string; planId: string; deviceId: string }) => string | null;
  /** FR7, FR8: lý do chưa bắt đầu được phiên trên máy giả lập, kiểm theo cấu hình máy đang giữ; null khi được. */
  startBlockerNow: (input: { patientId: string; woundId?: string; deviceId: string }) => string | null;
  /** FR14: bác sĩ phụ trách duyệt hoặc bỏ duyệt cho bệnh nhân xem một ảnh trong hồ sơ. */
  setImageSharedWithPatient: (imageId: string, shared: boolean) => Promise<void>;
  /** Công bố hoặc thu lại lời dặn và ảnh chính diện của một phiếu (thẻ "Cho bệnh nhân xem"). */
  shareEvaluation: (evaluationId: string, share: EvaluationShare) => Promise<void>;
  /**
   * Ghi một phiên điều trị nhận qua USB (STA running rồi done, stopped hoặc error); người bệnh của hồ sơ hoặc bác sĩ phụ trách.
   * Trả false khi hồ sơ chưa được giao máy, vì phiên phải gắn với một thiết bị.
   */
  recordDeviceSession: (entry: SessionEntry) => Promise<boolean>;
  /** Stage 9C (gói D): sự cố lưu trữ đang có (null là bình thường). Màn hình chung hiện thông báo khi khác null. */
  persistIssue: PersistIssue | null;
  /** Ghi lại bản dữ liệu đang hiển thị sau một lần ghi nền lỗi. */
  retryPersist: () => Promise<void>;
  /** Ẩn thông báo dữ liệu cũ không đọc được (bản sao vẫn giữ). */
  dismissPersistIssue: () => void;
}

/**
 * write_failed: một lần ghi nền lỗi, thay đổi đang hiển thị chưa chắc đã ghi bền.
 * unreadable: dữ liệu cũ không đọc được, đã chép sang backupKey, ứng dụng dùng dữ liệu mẫu.
 * read_failed: kho không đọc được; ứng dụng không ghi để khỏi đè dữ liệu cũ.
 */
export type PersistIssue =
  { kind: 'write_failed' } | { kind: 'unreadable'; backupKey: string | null } | { kind: 'read_failed' };

/** Ghi vào bộ nhớ máy thất bại (đầy bộ nhớ, bị chặn). Dữ liệu chưa được lưu. */
/** Lần ghi bị từ chối vì làm phát sinh lỗi quan hệ dữ liệu (gói D). Dữ liệu trên màn và trong bộ nhớ máy không đổi. */
export class IntegrityError extends Error {
  issues: IntegrityIssue[];
  constructor(issues: IntegrityIssue[]) {
    super('Chưa lưu được vì dữ liệu không khớp: ' + issues.map((x) => x.detail).join('; ') + '.');
    this.name = 'IntegrityError';
    this.issues = issues;
  }
}

export class PersistError extends Error {
  constructor(public cause: unknown) {
    super('Chưa lưu được. Bộ nhớ điện thoại có thể đã đầy');
    this.name = 'PersistError';
  }
}

/** Mã kích hoạt chỉ trả về một lần cho bác sĩ; trong dữ liệu chỉ lưu bản băm. */
export interface Activation {
  username: string;
  code: string;
  expiresAt: string;
}

type ServerActions = Pick<
  Store,
  | 'openServer'
  | 'refreshServer'
  | 'holdRecord'
  | 'openRecord'
  | 'createServerPatient'
  | 'getDraftSyncInfo'
  | 'getDraftSummary'
  | 'getDraftsOnDevice'
  | 'retryDraftSync'
  | 'resolveDraftConflict'
>;
type DeviceStore = Omit<Store, 'server' | keyof ServerActions>;

const Ctx = createContext<Store | null>(null);
/** Kho trên máy, chỉ ServerLayer đọc. */
const DeviceCtx = createContext<DeviceStore | null>(null);

const patientOutbox = patientQueue(queueStorage, (...args) => serverClient.request(...args));
const workspace = createServerWorkspace(serverClient, () => Crypto.randomUUID(), {
  draftFiles: serverDraftFiles,
  draftShelf: createDraftShelf(AsyncStorage, draftImageBackend),
  flush: patientOutbox.flush,
});
// Lần trước tắt đột ngột có thể còn sót ảnh nháp trong bộ nhớ đệm.
void serverDraftFiles.clear();
/** Kho trống cho hồ sơ máy chủ, có đủ danh mục tiêu chí như dữ liệu trên máy. */
const emptyForServer = ensureTrialCatalog(createEmpty(), new Date().toISOString());
let shown: { state: ServerState; data: AppData } | null = null;
/** Dữ liệu máy chủ đang hiện. Dựng lại khi trạng thái đổi, dùng chung cho màn hình và thao tác ghi. */
function serverData(): AppData {
  const state = workspace.state();
  if (!state) throw new Error('Cần đăng nhập máy chủ.');
  if (shown?.state !== state) shown = { state, data: toAppData(state, emptyForServer) };
  return shown.data;
}
connectPhotos(workspace.needPhoto);
// Hàm cố định: các màn đặt trong danh sách phụ thuộc của effect.
const refreshServer = (patientId?: string) =>
  patientId && workspace.state()?.user.role === 'doctor' ? workspace.refreshRecord(patientId) : workspace.refresh();
const openRecord = async (patientId: string, photoId?: string) => {
  await workspace.openRecord(patientId);
  if (photoId) await workspace.originalPhoto(photoId);
};
const clinical = serverClinical({
  workspace,
  data: serverData,
  actorId: () => workspace.state()?.user.id ?? '',
  newId: () => Crypto.randomUUID(),
  now: nowIso,
  today: todayIso,
  readFile: async (uri) => {
    if (Platform.OS !== 'web') {
      const { File } = await import('expo-file-system');
      return new File(uri) as unknown as Blob;
    }
    const shown = uri.startsWith('idb:') ? await draftImageBackend.get(uri) : uri;
    if (!shown) throw new Error('Không còn ảnh nháp trên trình duyệt. Chụp lại ảnh này.');
    return (await fetch(shown)).blob();
  },
});
const patientActions = serverPatient({
  workspace,
  data: serverData,
  request: (...args) => serverClient.request(...args),
  queue: patientOutbox,
  newId: () => Crypto.randomUUID(),
  now: nowIso,
});
const ctxNow = () => ({
  actor: serverData().accounts.find((a) => a.id === workspace.state()!.user.id) ?? null,
  now: nowIso(),
});
/** Điều kiện của ảnh trước khi lưu, chung cho dữ liệu trên máy và máy chủ. */
function checkCaptureInput(input: CaptureRecordInput) {
  const issue = protocolProblem([input.photo.capture, ...(input.set?.supporting ?? []).map((s) => s.photo.capture)]);
  if (issue) throw new Error(issue);
  const fit = input.photo.capture.framing?.whole === false ? 'beyond' : 'within';
  if (input.marks?.frameFit !== fit || input.stamp?.kind !== 'stamp')
    throw new Error('Xác nhận tem và phạm vi ảnh trước khi lưu.');
}
const notConnected = async (): Promise<never> => {
  throw new Error('Phần này chưa nối máy chủ. Chưa lưu gì.');
};

/** Kho khi mở hồ sơ máy chủ: thao tác đã nối thì gửi máy chủ, mọi thao tác khác bị từ chối để không ghi nhầm vào dữ liệu trên máy. */
function serverStore(device: DeviceStore, server: ServerState, data: AppData): DeviceStore {
  const blocked = Object.fromEntries(
    Object.entries(device)
      .filter(([, v]) => typeof v === 'function')
      .map(([k]) => [k, notConnected]),
  );
  return {
    ...device,
    ...blocked,
    data,
    me: data.accounts.find((a) => a.id === server.user.id) ?? null,
    retryPersist: device.retryPersist,
    dismissPersistIssue: device.dismissPersistIssue,
    loginDemo: () => {},
    logout: workspace.close,
    setSessionLive: () => {},
    ...(server.user.role === 'patient'
      ? {
          // Đọc thẳng trạng thái mới nhất: màn nạp tải lại phác đồ rồi mới kiểm. Không tải được thì không nạp: bác sĩ có thể vừa tạm dừng hay đổi phác đồ.
          loadBlockerNow: (input: Parameters<Store['loadBlockerNow']>[0]) =>
            workspace.state()?.error
              ? 'Chưa kiểm tra được phác đồ mới nhất với máy chủ. Kiểm tra mạng rồi thử lại.'
              : loadBlocker(serverData(), ctxNow().actor, { ...input, today: localDay(), changes: [] }),
          startBlockerNow: (input: Parameters<Store['startBlockerNow']>[0]) =>
            startBlocker(serverData(), ctxNow().actor, { ...input, now: nowIso() }),
          acknowledgePlan: patientActions.acknowledgePlan,
          recordDeviceLink: patientActions.recordDeviceLink,
          recordDeviceSession: patientActions.recordDeviceSession,
          addReport: patientActions.addReport,
          recordDeviceConnection: patientActions.recordDeviceConnection,
        }
      : {
          loadBlockerNow: () => 'Phần này chưa nối máy chủ.',
          startBlockerNow: () => 'Phần này chưa nối máy chủ.',
          extendPlan: clinical.extendPlan,
          deletePlan: clinical.deletePlan,
          setReportHandled: clinical.handleReport,
          resolveHeld: clinical.resolveHeld,
        }),
    dismissServerNotice: workspace.dismissNotice,
    recordDemographics: workspace.recordDemographics,
    finalizeCriteria: clinical.finalizeCriteria,
    saveClinicalForm: clinical.saveClinicalForm,
    saveImageLabel: (imageId, patch) =>
      clinical.updateImage(imageId, (im) => withLabelPatch(im, patch, server.user.id, nowIso())),
    confirmImageLabel: (imageId) =>
      clinical.updateImage(imageId, (im) => withLabelConfirmed(im, server.user.id, nowIso())),
    saveCaptureRecord: async (input, ref) => {
      checkCaptureInput(input);
      return clinical.saveCaptureRecord(input, ref);
    },
    savePlan: clinical.savePlan,
    setPlanPaused: clinical.setPlanPaused,
    endPlan: clinical.endPlan,
    assignDevice: clinical.assignDevice,
    setLifecycle: clinical.setLifecycle,
    setImageSharedWithPatient: clinical.shareImage,
    shareEvaluation: clinical.shareEvaluation,
    // Phần đang nhập dở: giữ trong bộ nhớ và gửi máy chủ ở nền; chưa gửi xong thì có thêm bản trên máy (draftShelf.ts). Tình trạng gửi xem getDraftSyncInfo.
    saveCriteriaDraft: async (input) => {
      const r = applySaveCriteriaDraft(serverData(), input, {
        ...ctxNow(),
        ids: { draftId: 'dr-' + Crypto.randomUUID(), evaluationId: Crypto.randomUUID() },
      });
      workspace.setDrafts({ evaluationDrafts: r.data.evaluationDrafts });
      return r.draftId;
    },
    discardEvaluationDraft: async (id) => {
      applyDiscardDraft(serverData(), id, ctxNow().actor);
      await workspace.dropDraft('evaluation', id);
    },
    savePlanDraft: async (input) => {
      const r = applySavePlanDraft(serverData(), input, { ...ctxNow(), id: 'pd-' + Crypto.randomUUID() });
      workspace.setDrafts({ planDrafts: r.data.planDrafts });
      return r.draftId;
    },
    discardPlanDraft: async (woundId) => {
      const draft = planDraftOf(serverData(), woundId, ctxNow().actor?.id);
      if (draft) await workspace.dropDraft('plan', draft.id);
    },
    saveCaptureDraft: async (draft) => {
      applySaveCaptureDraft(serverData(), draft, ctxNow().actor);
      if (!draft.shots.length) {
        await workspace.dropDraft('capture', draft.id);
        return draft;
      }
      const kept = await workspace.keepShots(draft);
      workspace.setDrafts({ captureDrafts: applySaveCaptureDraft(serverData(), kept, ctxNow().actor).captureDrafts });
      return kept;
    },
    restoreCaptureDraft: async (draft) => {
      const stored = serverData().captureDrafts?.find((x) => x.id === draft.id);
      if (!stored || !canAccessCaptureDraft(serverData(), stored, ctxNow().actor))
        throw new Error('Không còn bản nháp này.');
      return workspace.restoreShots(draft.id, nowIso());
    },
    dropCaptureDraft: async (id) => {
      applyDropCaptureDraft(serverData(), id, ctxNow().actor);
      await workspace.dropDraft('capture', id);
    },
    archivePatient: async ({ patientId, reason, effectiveDate }) => {
      await workspace.archive(patientId, reason, effectiveDate);
      return patientId;
    },
    restorePatient: ({ patientId, reason }) => workspace.restore(patientId, reason),
    addWound: (patientId, location, _group, locationCode, extra) =>
      workspace.addWound(patientId, { location, locationCode, ...extra }),
    updateWound: (id, { location, locationCode }) => workspace.updateWound(id, { location, locationCode }),
    setWoundCause: workspace.setCause,
    setWoundRevisit: (id, revisit, revisitDate) => workspace.updateWound(id, { revisit, revisitDate }),
    endWoundTracking: async ({ woundId, reason, note }) => {
      await workspace.endWound(woundId, reason, note);
      return woundId;
    },
    reopenWoundTracking: ({ woundId, reason }) => workspace.reopenWound(woundId, reason),
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(createSeed);
  const [meId, setMeId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [persistIssue, setPersistIssue] = useState<PersistIssue | null>(null);
  // Kho không đọc được lúc mở: không ghi gì, để dữ liệu mẫu không đè lên dữ liệu thật chưa đọc được.
  const readFailedRef = useRef(false);
  // Ảnh chờ gắn hồ sơ (luồng "Chụp cho bệnh nhân mới"), ngoài AppData.
  // Mỗi tài khoản bác sĩ giữ tối đa một ảnh chờ (máy demo dùng chung cho nhiều tài khoản): ảnh của bác sĩ này không bị bác sĩ khác thay.
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    (async () => {
      const loaded = await persistence.load();
      if (loaded.kind === 'unreadable') setPersistIssue({ kind: 'unreadable', backupKey: loaded.backupKey });
      if (loaded.kind === 'failed') {
        readFailedRef.current = true;
        setPersistIssue({ kind: 'read_failed' });
      }
      try {
        const sess = loaded.kind === 'failed' ? null : loaded.session;
        if (loaded.kind === 'loaded') {
          const original: AppData = loaded.data;
          const saved: AppData = { ...original };
          saved.sessionNotes ??= [];
          saved.deviceLinks ??= [];
          // Dữ liệu cũ chưa có khoa, danh mục minh họa; thêm vào, không đổi bản ghi nào khác.
          saved.departments ??= DEMO_DEPARTMENTS;
          saved.deptCriteria ??= DEMO_CRITERIA;
          saved.deptTemplates ??= [];
          // Bộ ảnh, nháp bộ ảnh, khảo sát; thêm bộ tiêu chí thử nghiệm V1.0 thành phiên bản kỹ thuật mới (phiếu cũ giữ phiên bản),
          // đợt khảo sát mặc định chỉ tạo khi dữ liệu chưa từng có danh sách đợt. Không đổi bản ghi cũ.
          saved.captureSets ??= [];
          saved.captureDrafts ??= [];
          saved.surveyResponses ??= [];
          Object.assign(
            saved,
            ensureDefaultCampaign(ensureTrialCatalog(saved, new Date().toISOString()), new Date().toISOString()),
          );
          saved.accounts = saved.accounts.map((a) =>
            a.departmentCode === undefined && DEMO_ACCOUNT_DEPARTMENT[a.id] && isSampleAccount(a)
              ? { ...a, ...DEMO_ACCOUNT_DEPARTMENT[a.id] }
              : a,
          );
          saved.patients = saved.patients.map((p) => ({
            ...p,
            researchCode: p.researchCode ?? 'RS-' + Crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase(),
          }));
          // Giai đoạn B (AU-05): gán vết thương và mã phác đồ cho phiên bản cũ (xác định, không xóa bản ghi).
          const plans = migratePlans(saved.plans, saved.wounds);
          saved.images = saved.images.map(reconcileReference);
          const migrated =
            saved.images.some((im, i) => im !== original.images[i]) || plans.some((x, i) => x !== saved.plans[i]);
          saved.plans = plans;
          // NFR3: phiên cũ chưa ghi bệnh nhân: gán khi lịch sử giao máy xác định được duy nhất; còn lại để trống (cần đối soát).
          // Không suy theo người đang giữ máy. Chỉ thêm trường, không xóa bản ghi; ghi lại cùng lần ghi nền kế tiếp.
          saved.sessions = saved.sessions.map((x) => {
            if (x.patientId) return x;
            const owner = sessionOwner(x, { devices: saved.devices, deviceEvents: saved.deviceEvents });
            return owner ? { ...x, patientId: owner } : x;
          });
          let backedUp = !migrated;
          if (migrated) {
            // Sao lưu bản cũ trước khi ghi bản đã chuyển đổi; sao lưu lỗi thì chỉ dùng bản chuyển đổi trong phiên, không ghi đè.
            try {
              await persistence.backupBeforeMigration(original);
              backedUp = true;
            } catch {
              readFailedRef.current = true;
              setPersistIssue({ kind: 'read_failed' });
            }
          }
          setData(saved);
          dataRef.current = saved;
          if (demoBarcodeMode && !readFailedRef.current) pruneDemoPhotos(saved.demoBarcodeLinks ?? []);
          // Vừa đọc từ bộ nhớ máy: không cần ghi lại, trừ khi vừa chuyển đổi (đã sao lưu) thì để hiệu ứng ghi nền ghi bản mới.
          persistedRef.current = migrated && backedUp ? null : saved;
        }
        if (sess) {
          const accounts = dataRef.current.accounts;
          const savedAccount = accounts.find((a) => a.id === sess);
          if (savedAccount && availableDemo(accounts, savedAccount.role) === savedAccount) setMeId(sess);
          else await persistence.clearSession().catch(() => {});
        }
        // Giai đoạn B (CN2 A1, XN-10): bỏ luồng "chụp trước, tạo hồ sơ sau", không còn ảnh chưa liên kết.
        // Ảnh chờ còn sót từ bản cũ được bỏ một lần: xóa tệp tạm và khóa lưu riêng. Dữ liệu chính (hồ sơ, ảnh đã lưu) không đổi.
        const held = await persistence.loadPending();
        if (held && typeof held === 'object') {
          for (const v of Object.values(held as Record<string, unknown>)) {
            if (!isPendingCapture(v)) continue;
            void removeImageFile(v.uri);
            void removeImageFile(v.capture.ar?.depth?.uri);
            void removeImageFile(v.capture.ar?.depth?.confidenceUri);
          }
          await persistence.clearPending().catch(() => {});
        }
      } catch {
        // Bộ nhớ không đọc được: dùng dữ liệu mô phỏng mặc định.
      }
      setReady(true);
    })();
  }, []);

  // Stage 9C (gói F): bản đã ghi bền gần nhất. commit() vừa ghi bản này thì hiệu ứng dưới không ghi lại lần hai
  // (trước đây mỗi lần lưu ghi toàn bộ dữ liệu 2 lần, đo bằng scripts/cong-cu/do-hieu-nang-9c.cjs). Nội dung ghi không đổi.
  const persistedRef = useRef<AppData | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (data === persistedRef.current || readFailedRef.current) return;
    // Ghi nền cho các thao tác không qua commit (mô phỏng IoMT, đăng nhập). Lỗi ghi không còn bị bỏ qua: ghi nhận để màn hình báo.
    persistence.saveData(data).then(
      () => {
        persistedRef.current = data;
        setPersistIssue((x) => (x?.kind === 'write_failed' ? null : x));
      },
      () => setPersistIssue({ kind: 'write_failed' }),
    );
  }, [data, ready]);

  const update = useCallback((fn: (d: AppData) => AppData) => {
    const next = fn(dataRef.current);
    dataRef.current = next;
    setData(next);
  }, []);
  // Logic chốt 25/11 (M24): tới ngày bắt đầu áp dụng thì phiên bản chờ thành Đang áp dụng, phiên bản cũ "Đã thay thế".
  // Kiểm khi mở ứng dụng và mỗi phút (qua nửa đêm). Không xóa phiên bản nào; ghi nền như các thay đổi khác.
  useEffect(() => {
    if (!ready) return;
    const settle = () => {
      const next = settlePlans(dataRef.current.plans, localDay());
      if (next !== dataRef.current.plans) update((d) => ({ ...d, plans: settlePlans(d.plans, localDay()) }));
    };
    settle();
    const t = setInterval(settle, 60000);
    return () => clearInterval(t);
  }, [ready, update]);
  /**
   * CR-01 (SV-01, AL-03): ghi bản dữ liệu mới vào bộ nhớ máy trước, chỉ khi ghi xong mới cập nhật màn hình.
   * Ghi lỗi thì ném PersistError và dữ liệu đang hiển thị giữ nguyên, để màn hình không báo "Đã lưu" khi chưa có bằng chứng.
   */
  // Stage 9B (S8-B06): các commit xếp hàng, mỗi commit tính từ bản mới nhất lúc tới lượt (src/lib/commitQueue.ts).
  const commitQueue = useRef<((fn: (d: AppData) => AppData) => Promise<AppData>) | null>(null);
  // Stage 9C (gói D): đường ghi ở src/lib/writePath.ts (xếp hàng, kiểm quan hệ, ghi bền rồi mới đổi màn hình).
  commitQueue.current ??= createWritePath<AppData>({
    read: () => dataRef.current,
    save: (next) => persistence.saveData(next),
    apply: (next) => update(() => next),
    // Từ chối bản mới nếu nó làm phát sinh lỗi quan hệ (mồ côi, gắn chéo bệnh nhân, trùng mã).
    check: (base, next) => {
      const added = newIntegrityIssues(base, next);
      return added.length ? new IntegrityError(added) : null;
    },
    blocked: () =>
      readFailedRef.current ? 'Không đọc được bộ nhớ điện thoại nên chưa lưu, để tránh mất dữ liệu cũ.' : null,
    onPersisted: (next) => {
      persistedRef.current = next;
    },
    wrapWriteError: (e) => new PersistError(e),
  });
  const commit = useCallback(async (fn: (d: AppData) => AppData) => {
    await commitQueue.current!(fn);
  }, []);
  const session = data.accounts.find((a) => a.id === meId);
  const me = session && availableDemo(data.accounts, session.role) === session ? session : null;
  const meRef = useRef(me);
  // Khi mở thẳng màn chụp, đồng bộ tài khoản trước khi hiệu ứng khôi phục nháp kiểm tra quyền.
  useLayoutEffect(() => {
    meRef.current = me;
  }, [me]);

  const loginDemo = useCallback((role: Account['role']) => {
    const account = availableDemo(dataRef.current.accounts, role);
    if (!account || meRef.current) return;
    // Phiên theo dõi dở của tài khoản trước không tính tiếp cho tài khoản này.
    sharedSessionMemory.running = null;
    const id = account.id;
    setMeId(id);
    persistence.saveSession(id).catch(() => {});
  }, []);
  const logout = useCallback(() => {
    meRef.current = null;
    setMeId(null);
    persistence.clearSession().catch(() => {});
  }, []);
  const setupDoctor: Store['setupDoctor'] = async (input) => {
    const name = input.trim().replace(/\s+/g, ' ');
    if (features.demoData || dataRef.current.accounts.length) throw new Error('Điện thoại này đã có tài khoản.');
    if (name.length < 2 || name.length > 100) throw new Error('Nhập họ tên từ 2 đến 100 ký tự.');
    const account: Account = {
      id: 'u-' + Crypto.randomUUID(),
      role: 'doctor',
      name: 'BS. ' + name.replace(/^BS\.?\s+/i, ''),
      username: 'bacsi',
      locked: false,
      researchAccess: true,
    };
    await commit((d) => (d.accounts.length ? d : { ...d, accounts: [account] }));
    loginDemo('doctor');
  };
  const finishOnboarding = async () => {
    const actor = meRef.current;
    if (!actor) return;
    await commit((d) => ({
      ...d,
      accounts: d.accounts.map((a) => (a.id === actor.id ? { ...a, onboardingDoneAt: nowIso() } : a)),
    }));
  };
  const resetDemo = () => {
    if (meRef.current?.role !== 'admin') throw new Error('Chỉ quản trị viên làm được việc này.');
    if (demoBarcodeMode) {
      const links = dataRef.current.demoBarcodeLinks;
      void commit(() => createSeed())
        .then(() => {
          for (const link of links ?? []) if (link.fileId) removeDemoPhoto(link.fileId);
          logout();
        })
        .catch(() => setPersistIssue({ kind: 'write_failed' }));
      return;
    }
    update(() => createSeed());
    logout();
  };
  // allowArchived: chỉ các thao tác được làm trên hồ sơ đã lưu trữ (khôi phục, thu hồi máy). Mặc định hồ sơ đã lưu trữ chỉ xem,
  // để không phát sinh ảnh, đánh giá, đợt điều trị, vết thương hay giao máy mới.
  const requireDoctor = (patientId: string, opts?: { allowArchived?: boolean }) => {
    const actor = dataRef.current.accounts.find((a) => a.id === meRef.current?.id);
    const patient = dataRef.current.patients.find((p) => p.id === patientId);
    if (!canManagePatient(actor, patient)) throw new Error('Chỉ bác sĩ phụ trách được thực hiện thao tác này.');
    if (!opts?.allowArchived && isArchived(patient))
      throw new Error('Hồ sơ đã lưu trữ, chỉ xem được. Khôi phục hồ sơ trước khi thêm hoặc sửa dữ liệu.');
    return actor!;
  };
  const setResearchConsent: Store['setResearchConsent'] = async (consent) => {
    const actor = meRef.current;
    if (!actor || actor.locked || actor.role !== 'patient') throw new Error('Chỉ bệnh nhân cập nhật đồng ý của mình.');
    await commit((d) => ({
      ...d,
      patients: d.patients.map((p) =>
        p.id === actor.patientId ? { ...p, researchConsent: consent, consentDate: nowIso() } : p,
      ),
    }));
  };
  const recordPaperConsent: Store['recordPaperConsent'] = async (patientId, form) => {
    if (!features.paperConsent) throw new Error('Chỉ bệnh nhân cập nhật đồng ý của mình.');
    const actor = requireDoctor(patientId);
    const problem = form && consentProblem(form, todayIso());
    if (problem) throw new Error(problem);
    const at = nowIso();
    await commit((d) => {
      const before = d.patients.find((p) => p.id === patientId)!;
      const after = form ? applyPaperConsent(before, form, actor.id, at) : withdrawConsent(before, todayIso());
      return {
        ...d,
        patients: d.patients.map((p) => (p.id === patientId ? after : p)),
        patientEdits: [
          ...(d.patientEdits ?? []),
          ...patientEditEntries(before, after, actor.id, at, () => 'pe-' + Crypto.randomUUID()),
        ],
      };
    });
  };
  // Giai đoạn B (CN2): bỏ bước bác sĩ bấm chia sẻ từng ảnh (setResearchReady). Tập huấn luyện suy ra từ nhãn đã xác nhận
  // (imageLabel.trainingImages); bản PNG bỏ metadata tạo lúc xuất (export.ts). Trường researchReady, researchUri cũ giữ nguyên trong dữ liệu.

  // Tạo (hoặc làm mới) mã kích hoạt cho tài khoản bệnh nhân của hồ sơ.
  const newActivation = async (patient: Patient, existing: Account | undefined, accounts: Account[]) => {
    const code = generateActivationCode();
    const salt = Crypto.randomUUID();
    const expiresAt = new Date(Date.now() + ACTIVATION_DAYS * 86400000).toISOString();
    let username = existing?.username ?? patient.code.toLowerCase();
    if (!existing && accounts.some((a) => a.username.toLowerCase() === username))
      username += '.' + Crypto.randomUUID().slice(0, 4);
    const account: Account = {
      ...(existing ?? {
        id: 'u-' + Crypto.randomUUID(),
        role: 'patient' as const,
        name: patient.name ?? patient.code,
        locked: false,
        patientId: patient.id,
      }),
      username,
      activationSalt: salt,
      activationHash: await hashDemoPassword(code, salt),
      activationExpiresAt: expiresAt,
      activationAttempts: 0,
    };
    return { account, activation: { username, code, expiresAt } };
  };

  const addPatient: Store['addPatient'] = async (p, woundLocation, opts) => {
    if (meRef.current?.role !== 'doctor' || p.doctorId !== meRef.current.id)
      throw new Error('Cần quyền bác sĩ phụ trách.');
    // Giai đoạn B (CN1 H1, H3): kiểm lại ở kho, không chỉ ở màn. Ngày sinh nhận dạng yyyy-mm-dd.
    const check = validateNewPatient(
      { name: p.name ?? '', birthDate: isoToVn(p.birthDate), phone: p.phone ?? '' },
      dataRef.current.patients,
      todayIso(),
    );
    if (check.exact)
      throw new DuplicatePatientError(
        check.exact,
        `Đã có hồ sơ trùng họ tên, ngày sinh và số điện thoại. Mở hồ sơ có sẵn thay vì tạo mới.`,
      );
    if (!check.value) throw new Error(Object.values(check.errors).join(' '));
    if (check.phoneOnly.length && !opts?.allowPhoneDuplicate) throw new PhoneDuplicateWarning(check.phoneOnly);
    const n = dataRef.current.counters.patient + 1;
    const patient: Patient = {
      ...p,
      ...check.value,
      researchCode: 'RS-' + Crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase(),
      // Giai đoạn B (CN1): mã nội bộ ổn định, không dựa vào giờ máy.
      id: 'p-' + Crypto.randomUUID(),
      code: `BN${String(n).padStart(3, '0')}`,
      createdAt: vnTimestamp(),
    };
    const wound: Wound | null = woundLocation
      ? {
          id: 'w-' + Crypto.randomUUID(),
          patientId: patient.id,
          code: 'VT01',
          location: woundLocation,
          startDate: todayIso(),
          status: 'active',
        }
      : null;
    const { account, activation } = await newActivation(patient, undefined, dataRef.current.accounts);
    await commit((d) => ({
      ...d,
      patients: [...d.patients, patient],
      accounts: [...d.accounts, account],
      wounds: wound ? [...d.wounds, wound] : d.wounds,
      counters: { ...d.counters, patient: n },
    }));
    return { patient, activation };
  };

  const updatePatient: Store['updatePatient'] = (id, patch) => {
    const actor = meRef.current;
    if (actor?.role === 'admin' && !actor.locked) {
      // Q01 "Phân công": giữ nguyên hành vi cũ (cập nhật ngay, chỉ đổi doctorId).
      return commit((d) => ({
        ...d,
        patients: d.patients.map((p) => (p.id === id ? { ...p, doctorId: patch.doctorId ?? p.doctorId } : p)),
      }));
    }
    return (async () => {
      requireDoctor(id);
      const { allowed, forbidden } = splitDoctorPatientPatch(patch);
      // Không dựa vào việc ẩn nút: bác sĩ không đổi được phân công, mã hồ sơ hay trạng thái lưu trữ qua hàm này.
      if (forbidden.length)
        throw new Error(`Bác sĩ không được sửa: ${forbidden.join(', ')}. Quản trị viên là người đổi bác sĩ phụ trách.`);
      const current = dataRef.current.patients.find((p) => p.id === id)!;
      const demographic = 'name' in allowed || 'birthYear' in allowed || 'birthDate' in allowed || 'phone' in allowed;
      let profile: { name: string; birthDate: string; birthYear: number; phone: string } | undefined;
      if (demographic) {
        // Giai đoạn B (CN1 H8, XN-11): sửa thông tin hành chính phải có ngày sinh đầy đủ; hồ sơ cũ chỉ có năm phải bổ sung.
        const { errors, value } = validatePatientEdit(
          {
            name: allowed.name ?? current.name ?? '',
            birthDate: isoToVn(allowed.birthDate ?? current.birthDate),
            phone: allowed.phone ?? current.phone ?? '',
          },
          current,
          dataRef.current.patients,
          todayIso(),
        );
        if (!value) throw new Error(Object.values(errors).join(' '));
        profile = value;
      }
      const actorId = meRef.current!.id;
      const at = nowIso();
      const ids = Array.from({ length: 6 }, () => 'pe-' + Crypto.randomUUID());
      await commit((d) => {
        const before = d.patients.find((p) => p.id === id)!;
        const after: Patient = {
          ...before,
          ...(profile ?? {}),
        };
        // Nhật ký sửa hồ sơ: giá trị cũ, mới, người sửa, thời điểm (chỉ trường thực sự đổi).
        const entries = patientEditEntries(before, after, actorId, at, (i) => ids[i]);
        return {
          ...d,
          patients: d.patients.map((p) => (p.id === id ? after : p)),
          patientEdits: [...(d.patientEdits ?? []), ...entries],
        };
      });
    })();
  };

  const setPatientArchived: Store['setPatientArchived'] = async (id, archived) => {
    const actor = requireDoctor(id, { allowArchived: true });
    const patient = dataRef.current.patients.find((p) => p.id === id)!;
    if (archived) {
      const why = archiveBlocker(patient, dataRef.current.devices);
      if (why) throw new Error(why);
    } else if (!patient.archivedAt) throw new Error('Hồ sơ đang theo dõi, không cần khôi phục.');
    // Chỉ đổi hai trường lưu trữ; vết thương, ảnh, đánh giá, đợt, phiên, báo cáo và phân công giữ nguyên.
    await commit((d) => ({
      ...d,
      patients: d.patients.map((p) =>
        p.id !== id
          ? p
          : archived
            ? { ...p, archivedAt: nowIso(), archivedBy: actor.id }
            : { ...p, archivedAt: undefined, archivedBy: undefined },
      ),
    }));
  };

  const addWound: Store['addWound'] = async (patientId, location, group, locationCode, extra) => {
    const actor = requireDoctor(patientId);
    if (extra?.cause) {
      const err = causeProblem(extra.cause);
      if (err) throw new Error(err);
    }
    // Giai đoạn B (CN1): mã nội bộ ổn định (UUID); mã VT lấy số lớn nhất đã dùng + 1 để vết đã xóa không làm trùng mã.
    const used = dataRef.current.wounds
      .filter((w) => w.patientId === patientId)
      .map((w) => Number(w.code.replace(/\D/g, '')) || 0);
    const wound: Wound = {
      id: 'w-' + Crypto.randomUUID(),
      patientId,
      code: `VT${String(Math.max(0, ...used) + 1).padStart(2, '0')}`,
      location,
      group,
      startDate: todayIso(),
      status: 'active',
      ...(locationCode ? { locationCode, locationBy: actor.id } : {}),
      ...(extra?.cause ? { cause: { ...extra.cause, at: nowIso(), by: actor.id } } : {}),
      ...(extra?.onsetDate ? { onsetDate: extra.onsetDate } : extra?.onsetUnknown ? { onsetUnknown: true } : {}),
    };
    await commit((d) => ({ ...d, wounds: [...d.wounds, wound] }));
    return wound;
  };

  /** Giai đoạn B (CN1 H11): xóa vết nhập sai, chỉ khi chưa có ảnh, phác đồ, phiên, đánh giá. Ghi nhật ký. */
  const deleteWound: Store['deleteWound'] = async (woundId) => {
    const w = dataRef.current.wounds.find((x) => x.id === woundId);
    if (!w) throw new Error('Không tìm thấy vết thương.');
    const actor = requireDoctor(w.patientId);
    const entry: AuditEntry = {
      id: 'au-' + Crypto.randomUUID(),
      at: nowIso(),
      by: actor.id,
      action: 'wound_delete',
      patientId: w.patientId,
      targetId: w.id,
      detail: `Xóa vết ${w.code} (${w.location}) nhập sai, chưa có dữ liệu.`,
    };
    await commit((d) => {
      const why = woundDeleteBlocker(woundId, d);
      if (why) throw new Error(why);
      return {
        ...d,
        wounds: d.wounds.filter((x) => x.id !== woundId),
        clinicalForms: d.clinicalForms?.filter((f) => f.woundId !== woundId),
        auditLog: [...(d.auditLog ?? []), entry],
      };
    });
  };

  /** Giai đoạn B (CN1 H7): bác sĩ đặt hoặc bỏ "Cần tái khám" thủ công. */
  const setWoundRevisit: Store['setWoundRevisit'] = async (woundId, on, date) => {
    const w = dataRef.current.wounds.find((x) => x.id === woundId);
    if (!w) throw new Error('Không tìm thấy vết thương.');
    requireDoctor(w.patientId);
    const why = on ? revisitDateBlocker(date, localDay()) : null;
    if (why) throw new Error(why);
    const at = nowIso();
    await commit((d) => ({
      ...d,
      wounds: d.wounds.map((x) =>
        x.id === woundId
          ? { ...x, revisitAt: on ? at : undefined, revisitDate: on ? date : undefined, updatedAt: at }
          : x,
      ),
    }));
  };

  const updateWound: Store['updateWound'] = async (id, patch) => {
    const wound = dataRef.current.wounds.find((w) => w.id === id);
    if (!wound) throw new Error('Không tìm thấy vết thương.');
    const actor = requireDoctor(wound.patientId);
    const forbidden = Object.keys(patch).filter((k) => k !== 'location' && k !== 'group' && k !== 'locationCode');
    // Trạng thái (kể cả đã lành) chỉ đổi qua recordClosure để giữ quy trình xác nhận hai lần; mã, bệnh nhân, ngày bắt đầu không đổi.
    if (forbidden.length)
      throw new Error(
        `Không sửa được ${forbidden.join(', ')} ở đây. Trạng thái vết thương đổi bằng các nút của phác đồ.`,
      );
    let location = wound.location;
    if (patch.location !== undefined) {
      const r = validateWoundLocation(patch.location, wound);
      if (!r.value) throw new Error(r.error);
      location = r.value;
    }
    const at = nowIso();
    await commit((d) => ({
      ...d,
      wounds: d.wounds.map((w) =>
        w.id === id
          ? {
              ...w,
              location,
              group: patch.group !== undefined ? patch.group.trim() || undefined : w.group,
              ...(patch.locationCode ? { locationCode: patch.locationCode, locationBy: actor.id } : {}),
              updatedAt: at,
            }
          : w,
      ),
    }));
  };

  const addImage: Store['addImage'] = async ({ woundId, uri, ext, captureDate, source, capture, sessionId }) => {
    const d0 = dataRef.current;
    const wound = d0.wounds.find((w) => w.id === woundId);
    if (!wound) throw new Error('Không tìm thấy vết thương.');
    // Vết đã kết thúc theo dõi không nhận lần ghi nhận mới cho tới khi được mở lại.
    if (wound.status === 'closed') throw new Error('Vết thương đã kết thúc theo dõi nên không nhận ảnh mới.');
    // Giai đoạn B (A9): bệnh nhân gửi ảnh sau điều trị cho vết của chính mình, gắn một phiên đã ghi của máy mình.
    const me0 = meRef.current;
    const byPatient = source === 'patient';
    if (byPatient) {
      if (!me0 || me0.locked || me0.role !== 'patient' || me0.patientId !== wound.patientId)
        throw new Error('Bệnh nhân chỉ gửi ảnh cho vết thương của mình.');
      const ses = d0.sessions.find((x) => x.sessionId === sessionId);
      // FR9, FR14: kiểm theo chủ phiên (không theo máy đang giữ, nên đổi máy vẫn gửi được) và đúng vết của phiên.
      // Phiên chưa xác định vết thì giữ để đối soát, chưa nhận ảnh.
      if (!ses || sessionOwner(ses, { devices: d0.devices, deviceEvents: d0.deviceEvents }) !== wound.patientId)
        throw new Error('Hãy chọn lần điều trị của bạn để lưu ảnh.');
      if (!ses.woundId)
        throw new Error('Chưa rõ lần điều trị này của vết thương nào nên chưa lưu được ảnh. Hãy gọi bác sĩ.');
      if (ses.woundId !== woundId) throw new Error('Ảnh phải thuộc đúng vết thương đã điều trị.');
      if (capture) throw new Error('Ảnh bệnh nhân gửi không kèm dữ liệu đo.');
    }
    const actor = byPatient ? me0! : requireDoctor(wound.patientId);
    if (!byPatient && source !== 'doctor') throw new Error('Chỉ bác sĩ được chụp và tải ảnh.');
    // Ảnh bác sĩ phải qua cổng điều kiện chụp; không còn đường lưu ảnh bỏ qua kiểm tra.
    if (!byPatient && !gateRecordValid(capture?.gate))
      throw new Error('Ảnh chưa qua đủ điều kiện chụp bắt buộc nên không lưu được.');
    if (capture && (capture.geometry !== null || (capture.automaticMeasurement.areaCm2 !== null && !capture.ar)))
      throw new Error('Diện tích tự động chỉ được lưu khi có dữ liệu phiên AR.');
    if (capture && capture.distance.valueM !== null && !capture.ar)
      throw new Error('Khoảng cách chỉ được lưu khi có dữ liệu phiên AR.');
    const patient = d0.patients.find((p) => p.id === wound.patientId)!;
    const n = d0.counters.image + 1;
    const id = `IMG${String(n).padStart(4, '0')}`;
    update((d) => ({ ...d, counters: { ...d.counters, image: n } }));
    const stored = await persistImageFile(uri, id, ext);
    // Tệp chiều sâu AR đi cùng ảnh, lưu theo cùng mã ảnh.
    let storedCapture = capture;
    if (capture?.ar?.depth && Platform.OS !== 'web') {
      const depth = capture.ar.depth;
      const depthUri = await persistImageFile(
        depth.uri,
        `${id}-depth`,
        depth.format === 'uint16_mm_le' ? 'depth16' : 'depth32',
      );
      const confidenceUri = depth.confidenceUri
        ? await persistImageFile(depth.confidenceUri, `${id}-confidence`, 'confidence8')
        : undefined;
      storedCapture = {
        ...capture,
        ar: { ...capture.ar, depth: { ...depth, uri: depthUri, ...(confidenceUri ? { confidenceUri } : {}) } },
      };
    }
    if (meRef.current?.id !== actor.id) throw new Error('Phiên đăng nhập đã thay đổi.');
    if (!byPatient) requireDoctor(patient.id);
    const image: WoundImage = {
      id,
      woundId,
      patientId: patient.id,
      uri: stored,
      ext,
      filename: buildFilename(patient.code, wound.code, id, null, ext),
      captureDate,
      uploadDate: todayIso(),
      uploadedBy: meRef.current?.id ?? 'unknown',
      source,
      areaCm2: null,
      status: 'unlabeled',
      history: [],
      capture: storedCapture,
      // A9: ảnh bệnh nhân gửi gắn phiên và mang sẵn loại "Ảnh sau điều trị" (bác sĩ vẫn sửa được khi gán nhãn).
      ...(byPatient
        ? {
            sessionId,
            label: { imageType: 'post_session' as const },
            send: { state: 'saved_local' as const, attempts: 0 },
          }
        : {}),
    };
    // Confirm persistence before leaving review; quota errors must keep the selected photo retryable.
    // Stage 9C (gói D, D-R1): ghi qua hàng commit như các thao tác lâm sàng khác, tính trên bản mới nhất nên không đè thay đổi chạy xen.
    await commit((d) => ({
      ...d,
      images: [...d.images, image],
      counters: { ...d.counters, image: Math.max(d.counters.image, n) },
    }));
    return image;
  };

  // Kiểm ngay trong hàng đợi ghi vì ảnh đại diện có thể đổi sau khi mở màn hình.
  const commitMarks = (imageId: string, write: (d: AppData) => AppData) =>
    commit((d) => {
      const reason = markSourceProblem(d, imageId);
      if (reason) throw new Error(reason);
      return write(d);
    });

  const labelImage: Store['labelImage'] = (imageId, area, method, note) =>
    commitMarks(imageId, (d) => {
      const im = d.images.find((i) => i.id === imageId);
      if (!im) throw new Error('Không tìm thấy ảnh.');
      const actor = requireDoctor(im.patientId);
      const wound = d.wounds.find((w) => w.id === im.woundId && w.patientId === im.patientId);
      const patient = d.patients.find((p) => p.id === im.patientId);
      if (!wound || !patient) throw new Error('Ảnh không khớp hồ sơ.');
      const at = nowIso();
      const filename = buildFilename(patient.code, wound.code, im.id, area, im.ext);
      const updated = recordReference(im, area, method, filename, actor.id, at, note);
      updated.retakeRequested = undefined;
      const next = { ...d, images: d.images.map((i) => (i.id === imageId ? updated : i)) };
      return im.captureSetId ? applyRefreshReconfirm(next, im.captureSetId, at) : next;
    });

  const setExcluded: Store['setExcluded'] = async (imageId, reason) => {
    const image = dataRef.current.images.find((i) => i.id === imageId);
    if (!image) return;
    const actor = requireDoctor(image.patientId);
    await commit((d) => {
      const current = d.images.find((im) => im.id === imageId);
      if (!current || current.patientId !== image.patientId || requireDoctor(current.patientId).id !== actor.id)
        throw new Error('Không còn quyền chỉnh sửa ảnh.');
      if (current.replacedBy) throw new Error('Ảnh đã được thay, chỉ xem được.');
      return {
        ...d,
        images: d.images.map((im) =>
          im.id !== imageId
            ? im
            : reason
              ? { ...im, status: 'excluded', excludeReason: reason, researchReady: false }
              : { ...im, status: im.areaCm2 === null ? 'unlabeled' : 'labeled', excludeReason: undefined },
        ),
      };
    });
  };
  const requestRetake: Store['requestRetake'] = async (imageId, note) => {
    const image = dataRef.current.images.find((i) => i.id === imageId);
    if (!image) return;
    const actor = requireDoctor(image.patientId);
    const whyRetake = retakeBlocker(note);
    if (whyRetake) throw new Error(whyRetake);
    await commit((d) => {
      const current = d.images.find((im) => im.id === imageId);
      if (!current || current.patientId !== image.patientId || requireDoctor(current.patientId).id !== actor.id)
        throw new Error('Không còn quyền chỉnh sửa ảnh.');
      if (note && current.replacedBy) throw new Error('Ảnh đã được thay, chỉ xem được.');
      return {
        ...d,
        images: d.images.map((im) =>
          im.id === imageId
            ? { ...im, retakeRequested: note ?? undefined, researchReady: note ? false : im.researchReady }
            : im,
        ),
      };
    });
  };

  const saveImageLabel: Store['saveImageLabel'] = async (imageId, patch) => {
    const im0 = dataRef.current.images.find((i) => i.id === imageId);
    if (!im0) throw new Error('Không tìm thấy ảnh.');
    const actor = requireDoctor(im0.patientId);
    const at = nowIso();
    withLabelPatch(im0, patch, actor.id, at);
    await commitMarks(imageId, (d) => ({
      ...d,
      images: d.images.map((im) => (im.id === imageId ? withLabelPatch(im, patch, actor.id, at) : im)),
    }));
  };

  const confirmImageLabel: Store['confirmImageLabel'] = async (imageId) => {
    const im0 = dataRef.current.images.find((i) => i.id === imageId);
    if (!im0) throw new Error('Không tìm thấy ảnh.');
    const actor = requireDoctor(im0.patientId);
    const at = nowIso();
    if (withLabelConfirmed(im0, actor.id, at) === im0) return;
    await commitMarks(imageId, (d) => ({
      ...d,
      images: d.images.map((im) => (im.id === imageId ? withLabelConfirmed(im, actor.id, at) : im)),
    }));
  };

  const addEvaluation: Store['addEvaluation'] = async (e) => {
    const w = dataRef.current.wounds.find((w) => w.id === e.woundId);
    if (!w) throw new Error('Không tìm thấy vết thương.');
    const actor = requireDoctor(w.patientId);
    if (!e.severity || !['mild', 'moderate', 'severe'].includes(e.severity))
      throw new Error('Hãy chọn mức độ vết thương.');
    // Gói D: ảnh dẫn chứng phải là ảnh của chính vết thương này (không gắn ảnh vết khác hay bệnh nhân khác).
    if (e.imageId && dataRef.current.images.find((i) => i.id === e.imageId)?.woundId !== e.woundId)
      throw new Error('Ảnh được chọn không thuộc vết thương này.');
    const srcErr = e.imageId
      ? assessmentSourceProblem(dataRef.current, { woundId: e.woundId, imageId: e.imageId, visitId: e.visitId })
      : null;
    if (srcErr) throw new Error(srcErr);
    await commit((d) => ({
      ...d,
      evaluations: [...d.evaluations, { ...e, id: 'e-' + Crypto.randomUUID(), doctorId: actor.id }],
    }));
  };

  const actorNow = () => dataRef.current.accounts.find((a) => a.id === meRef.current?.id) ?? null;
  const saveImageMarks: Store['saveImageMarks'] = async (input) => {
    applyImageMarks(dataRef.current, input, { actor: actorNow(), now: nowIso() });
    await commit((d) => {
      // applyImageMarks tự tính lại cờ cần xác nhận lại của bộ ảnh theo đúng lý do còn lại.
      const next = applyImageMarks(d, input, { actor: actorNow(), now: nowIso() });
      return { ...next, labelDrafts: (next.labelDrafts ?? []).filter((x) => x.imageId !== input.imageId) };
    });
  };
  const setLabelDraft: Store['setLabelDraft'] = async (imageId, draft) => {
    const im = dataRef.current.images.find((i) => i.id === imageId);
    if (!im) throw new Error('Không tìm thấy ảnh.');
    const actor = requireDoctor(im.patientId);
    await commit((d) => {
      const owner = d.patients.find((p) => p.id === im.patientId);
      if (
        actorNow()?.id !== actor.id ||
        !canManagePatient(actorNow(), owner) ||
        owner?.archivedAt ||
        !d.images.some((i) => i.id === imageId && i.patientId === im.patientId && i.woundId === im.woundId)
      )
        throw new Error('Không còn quyền chỉnh sửa ảnh.');
      const reason = draft && markSourceProblem(d, imageId);
      if (reason) throw new Error(reason);
      const rest = (d.labelDrafts ?? []).filter((x) => x.imageId !== imageId || x.by !== actor.id);
      return {
        ...d,
        labelDrafts: draft
          ? [...rest, { imageId, by: actor.id, at: nowIso(), step: draft.step, state: draft.state }]
          : rest,
      };
    });
  };
  const saveCaptureRecord: Store['saveCaptureRecord'] = async (input, ref) => {
    checkCaptureInput(input);
    const d0 = dataRef.current;
    // Kiểm trước khi chép tệp ảnh (lỗi đầu vào không để lại tệp). Kiểm lại trong commit trên dữ liệu mới nhất.
    const ids = {
      patientId: 'p-' + Crypto.randomUUID(),
      researchCode: 'RS-' + Crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase(),
      woundId: 'w-' + Crypto.randomUUID(),
      imageId: '',
      evaluationId: 'e-' + Crypto.randomUUID(),
    };
    const n = Math.max(d0.counters.image, ...d0.images.map((i) => Number(i.id.replace(/\D/g, '')) || 0)) + 1;
    ids.imageId = `IMG${String(n).padStart(4, '0')}`;
    // Bộ ảnh: kho cấp mã bộ và mã ảnh hỗ trợ kế tiếp ảnh đại diện.
    const setIn = input.set
      ? {
          ...input.set,
          id: 'cs-' + Crypto.randomUUID(),
          supporting: input.set.supporting.map((sp, k) => ({ ...sp, id: `IMG${String(n + k + 1).padStart(4, '0')}` })),
        }
      : undefined;
    const last = n + (setIn?.supporting.length ?? 0);
    const now = nowIso(),
      today = todayIso();
    const actor = actorNow();
    const checked = applyCompletedCapture(
      d0,
      { ...input, set: setIn, photo: { ...input.photo, uri: 'pending' } },
      { actor, now, today, ids },
      ref,
    );
    if (checked.duplicate)
      return {
        patientId: checked.patientId,
        woundId: checked.woundId,
        imageId: checked.imageId,
        evaluationId: checked.evaluationId,
        duplicate: true,
      };
    update((d) => ({ ...d, counters: { ...d.counters, image: Math.max(d.counters.image, last) } }));
    // Theo dõi cả ảnh bổ sung và tệp độ sâu nếu việc chép dừng giữa chừng.
    const copied: string[] = [];
    const copy = async (uri: string, id: string, ext: string) => {
      const file = await persistImageFile(uri, id, ext);
      if (file !== uri) copied.push(file);
      return file;
    };
    let result: ReturnType<typeof applyCompletedCapture> | null = null;
    let committed = false;
    try {
      const stored = await copy(input.photo.uri, ids.imageId, input.photo.ext);
      const supStored: string[] = [];
      if (setIn) for (const sp of setIn.supporting) supStored.push(await copy(sp.photo.uri, sp.id, sp.photo.ext));
      const setFinal = setIn
        ? {
            ...setIn,
            supporting: setIn.supporting.map((sp, k) => ({ ...sp, photo: { ...sp.photo, uri: supStored[k] } })),
          }
        : undefined;
      let capture = input.photo.capture;
      if (capture.ar?.depth && Platform.OS !== 'web') {
        const depth = capture.ar.depth;
        const depthUri = await copy(
          depth.uri,
          `${ids.imageId}-depth`,
          depth.format === 'uint16_mm_le' ? 'depth16' : 'depth32',
        );
        const confidenceUri = depth.confidenceUri
          ? await copy(depth.confidenceUri, `${ids.imageId}-confidence`, 'confidence8')
          : undefined;
        capture = {
          ...capture,
          ar: { ...capture.ar, depth: { ...depth, uri: depthUri, ...(confidenceUri ? { confidenceUri } : {}) } },
        };
      }
      await commit((d) => {
        if (actorNow()?.id !== actor?.id) throw new Error('Phiên lưu ảnh đã kết thúc.');
        result = applyCompletedCapture(
          d,
          { ...input, set: setFinal, photo: { ...input.photo, uri: stored, capture } },
          { actor: actorNow(), now, today, ids },
          ref,
        );
        return result.data;
      });
      committed = !result!.duplicate;
      const dr = d0.captureDrafts?.find((x) => x.id === ref.id);
      if (committed && dr) {
        for (const uri of draftFiles(dr, officialUris())) void draftImageBackend.remove(uri).catch(() => undefined);
      }
    } finally {
      if (!committed) {
        for (const uri of copied) await removeImageFile(uri);
      }
    }
    const r = result!;
    return {
      patientId: r.patientId,
      woundId: r.woundId,
      imageId: r.imageId,
      evaluationId: r.evaluationId,
      duplicate: r.duplicate,
      ...(setIn && !r.duplicate ? { captureSetId: setIn.id } : {}),
    };
  };
  const addLabeledEvaluation: Store['addLabeledEvaluation'] = async (input) => {
    const id = 'e-' + Crypto.randomUUID();
    const now = nowIso(),
      today = todayIso();
    await commit((d) => applyLabeledEvaluation(d, input, { actor: actorNow(), now, today, id }));
  };
  const saveEvaluationDraft: Store['saveEvaluationDraft'] = async (input) => {
    const ids = { draftId: 'dr-' + Crypto.randomUUID(), evaluationId: 'e-' + Crypto.randomUUID() };
    const now = nowIso();
    let draftId = ids.draftId;
    await commit((d) => {
      const r = applySaveDraft(d, input, { actor: actorNow(), now, ids });
      draftId = r.draftId;
      return r.data;
    });
    return draftId;
  };
  const saveCriteriaDraft: Store['saveCriteriaDraft'] = async (input) => {
    const ids = { draftId: 'dr-' + Crypto.randomUUID(), evaluationId: 'e-' + Crypto.randomUUID() };
    const now = nowIso();
    let draftId = ids.draftId;
    await commit((d) => {
      const r = applySaveCriteriaDraft(d, input, { actor: actorNow(), now, ids });
      draftId = r.draftId;
      return r.data;
    });
    return draftId;
  };
  const finalizeCriteria: Store['finalizeCriteria'] = async (draftId) => {
    const now = nowIso(),
      today = todayIso();
    let out = { evaluationId: '', duplicate: false };
    await commit((d) => {
      const r = applyFinalizeCriteria(d, draftId, { actor: actorNow(), now, today });
      out = { evaluationId: r.evaluationId, duplicate: r.duplicate };
      // Lưu phiếu, gắn bộ ảnh, tính lại cờ xác nhận lại trong cùng một lần ghi (applyFinalizeCriteria).
      return r.data;
    });
    return out;
  };
  const editCriteriaCatalog: Store['editCriteriaCatalog'] = async (edit) => {
    const now = nowIso();
    let version = 0;
    await commit((d) => {
      const r = applyCatalogEdit(d, edit, { actor: actorNow(), now, lockedVersions: lockedVersions(d) });
      version = r.version;
      return r.data;
    });
    return version;
  };
  const publishPreparedCatalog: Store['publishPreparedCatalog'] = async () => {
    const now = nowIso();
    let version = 0;
    await commit((d) => {
      const r = applyPublishPrepared(d, { actor: actorNow(), now, lockedVersions: lockedVersions(d) });
      version = currentCatalog(r).version;
      return r;
    });
    return version;
  };
  const saveCaptureDraft: Store['saveCaptureDraft'] = async (draft) => {
    const actor = actorNow();
    if (!canAccessCaptureDraft(dataRef.current, draft, actor)) throw new Error('Không có quyền lưu nháp bộ ảnh.');
    // Chép ảnh mới vào nơi lưu bền (IndexedDB trên web, tệp trong bộ nhớ ứng dụng trên máy),
    // ghi nháp chỉ với đường dẫn bền; tệp cũ (ảnh bị thay, bị xóa) chỉ bỏ sau khi ghi nháp thành công.
    const prev = (dataRef.current.captureDrafts ?? []).find((x) => x.id === draft.id || x.scope === draft.scope);
    const r = await persistDraftShots(draftImageBackend, draft);
    try {
      await commit((d) => applySaveCaptureDraft(d, r.persisted, actorNow()));
    } catch (e) {
      for (const u of staleDraftFiles(r.persisted, prev)) await draftImageBackend.remove(u).catch(() => undefined);
      throw e;
    }
    for (const u of staleDraftFiles(prev, r.persisted, officialUris()))
      void draftImageBackend.remove(u).catch(() => undefined);
    return r.display;
  };
  /** Mở lại nháp: đường dẫn hiển thị cho từng ảnh; ảnh mất bị bỏ khỏi bộ (lịch sử ghi lại) và báo thứ tự ảnh mất. */
  const restoreCaptureDraft: Store['restoreCaptureDraft'] = async (draft) => {
    const current = () => {
      const d = dataRef.current;
      const stored = d.captureDrafts?.find(
        (x) => x.id === draft.id && x.scope === draft.scope && x.updatedAt === draft.updatedAt,
      );
      if (!stored || !canAccessCaptureDraft(d, stored, actorNow())) throw new Error('Không còn bản nháp này.');
      return stored;
    };
    const restored = await restoreDraft(draftImageBackend, current(), nowIso());
    current();
    return restored;
  };
  const officialUris = () => new Set(dataRef.current.images.map((i) => i.uri).filter((u): u is string => !!u));
  const dropCaptureDraft: Store['dropCaptureDraft'] = async (id) => {
    const dr = (dataRef.current.captureDrafts ?? []).find((x) => x.id === id);
    await commit((d) => applyDropCaptureDraft(d, id, actorNow()));
    for (const u of draftFiles(dr, officialUris())) void draftImageBackend.remove(u).catch(() => undefined);
  };
  const changeCover: Store['changeCover'] = async (setId, imageId) => {
    await commit((d) => applyDisplayCover(d, setId, imageId, actorNow()));
  };
  const changeRepresentative: Store['changeRepresentative'] = async (setId, imageId) => {
    const now = nowIso();
    await commit((d) => applyChangeRepresentative(d, setId, imageId, { actor: actorNow(), now }));
  };
  const recordExperience: Store['recordExperience'] = (form, submit) =>
    commit((d) => saveExperience(d, actorNow(), form, submit, nowIso()));
  const saveSurveyResponse: Store['saveSurveyResponse'] = async (r) => {
    const now = nowIso();
    await commit((d) => applySaveResponse(d, r, { actor: actorNow(), now }));
  };
  const submitSurveyResponse: Store['submitSurveyResponse'] = async (r) => {
    const now = nowIso();
    await commit((d) => applySubmitResponse(d, r, { actor: actorNow(), now }));
  };
  const discardSurveyEdit: Store['discardSurveyEdit'] = async (campaignId) => {
    const now = nowIso();
    await commit((d) => applyDiscardResponseEdit(d, campaignId, { actor: actorNow(), now }));
  };
  const createSurveyCampaign: Store['createSurveyCampaign'] = async (input) => {
    const id = 'ks-' + Crypto.randomUUID().slice(0, 8);
    const now = nowIso();
    await commit((d) => applyCreateCampaign(d, { id, ...input }, { actor: actorNow(), now }));
    return id;
  };
  const setSurveyCampaignStatus: Store['setSurveyCampaignStatus'] = async (id, status) => {
    const now = nowIso();
    await commit((d) => applyCampaignStatus(d, id, status, { actor: actorNow(), now }));
  };
  const setSurveyCampaignMin: Store['setSurveyCampaignMin'] = async (id, min) => {
    const now = nowIso();
    await commit((d) => applyCampaignMin(d, id, min, { actor: actorNow(), now }));
  };
  const savePlanDraft: Store['savePlanDraft'] = async (input) => {
    const id = 'pd-' + Crypto.randomUUID();
    const now = nowIso();
    let draftId = id;
    await commit((d) => {
      const r = applySavePlanDraft(d, input, { actor: actorNow(), now, id });
      draftId = r.draftId;
      return r.data;
    });
    return draftId;
  };
  const discardPlanDraft: Store['discardPlanDraft'] = async (woundId) => {
    await commit((d) => applyDiscardPlanDraft(d, woundId, actorNow()?.id));
  };
  const discardEvaluationDraft: Store['discardEvaluationDraft'] = async (draftId) => {
    await commit((d) => applyDiscardDraft(d, draftId, actorNow()));
  };
  const finalizeEvaluationDraft: Store['finalizeEvaluationDraft'] = async (draftId, input) => {
    const now = nowIso(),
      today = todayIso();
    let out = { evaluationId: '', duplicate: false };
    await commit((d) => {
      const r = applyFinalizeDraft(d, draftId, input, { actor: actorNow(), now, today });
      out = { evaluationId: r.evaluationId, duplicate: r.duplicate };
      return r.data;
    });
    return out;
  };
  const trackId = () => 'tk-' + Crypto.randomUUID();
  const endWoundTracking: Store['endWoundTracking'] = async (input) => {
    const id = trackId(),
      now = nowIso();
    await commit((d) => applyEndWound(d, input, { actor: actorNow(), now, id }));
    return id;
  };
  const reopenWoundTracking: Store['reopenWoundTracking'] = async (input) => {
    const id = trackId(),
      now = nowIso();
    await commit((d) => applyReopenWound(d, input, { actor: actorNow(), now, id }));
  };
  const archivePatient: Store['archivePatient'] = async (input) => {
    const id = trackId(),
      now = nowIso(),
      today = todayIso();
    await commit((d) => applyArchive(d, input, { actor: actorNow(), now, today, id }));
    return id;
  };
  const restorePatient: Store['restorePatient'] = async (input) => {
    const id = trackId(),
      now = nowIso();
    await commit((d) => applyRestore(d, input, { actor: actorNow(), now, id }));
  };
  const sendPatientImage: Store['sendPatientImage'] = async (imageId) => {
    const im = dataRef.current.images.find((i) => i.id === imageId);
    const actor = actorNow();
    if (!im || im.source !== 'patient') throw new Error('Không tìm thấy ảnh cần gửi.');
    if (!actor || actor.role !== 'patient' || actor.patientId !== im.patientId)
      throw new Error('Chỉ bệnh nhân gửi ảnh của mình.');
    if (im.send?.state === 'sent') return 'sent';
    // Ghi "Đang gửi" trước (chỉ hiển thị), rồi ghi kết quả sau khi nơi nhận trả lời. "Đã gửi" chỉ khi nơi nhận xác nhận.
    await commit((d) => ({
      ...d,
      images: d.images.map((x) =>
        x.id === imageId ? { ...x, send: { ...(x.send ?? { attempts: 0 }), state: 'sending' as const } } : x,
      ),
    }));
    const r = await defaultTransport.send(im).catch(() => ({ ok: false as const, reason: 'offline' as const }));
    const at = nowIso();
    let state: SendState = 'failed';
    await commit((d) => ({
      ...d,
      images: d.images.map((x) => {
        if (x.id !== imageId) return x;
        const send = afterSend(im.send, r, at);
        state = send.state;
        return { ...x, send };
      }),
    }));
    return state;
  };
  // Bỏ tạo, sửa mẫu của khoa và ghi phiếu mới theo mẫu (kể cả bác sĩ có cờ templateEditor). Phiếu cũ vẫn đọc được.
  // Từ chối ở tầng dữ liệu, không chỉ ẩn nút. Hàm thuần applySaveTemplate, applyCustomEvaluation giữ lại để đọc, kiểm thử dữ liệu cũ.
  const saveDeptTemplate: Store['saveDeptTemplate'] = async () => {
    throw new TemplateError(DEPT_TEMPLATES_RETIRED);
  };
  const addCustomEvaluation: Store['addCustomEvaluation'] = async () => {
    throw new TemplateError(DEPT_TEMPLATES_RETIRED);
  };
  const recordDemographics: Store['recordDemographics'] = async (id, age, sex) => {
    const actor = requireDoctor(id);
    if (!Number.isInteger(age) || age < 0 || age > 130 || !['Nam', 'Nữ', 'Chưa rõ'].includes(sex))
      throw new Error('Kiểm tra tuổi và giới tính.');
    await commit((d) => {
      const patient = d.patients.find((p) => p.id === id);
      if (
        !patient ||
        patient.identity !== 'code_only' ||
        patient.archivedAt ||
        !canManagePatient(actorNow(), patient) ||
        actorNow()?.id !== actor.id
      )
        throw new Error('Hồ sơ không còn cho phép cập nhật.');
      return {
        ...d,
        patients: d.patients.map((p) =>
          p.id !== id
            ? p
            : { ...p, demographics: [...(p.demographics ?? []), { age, sex, date: todayIso(), by: actor.id }] },
        ),
      };
    });
  };
  const setPatientCue: Store['setPatientCue'] = async (id, text) => {
    const actor = requireDoctor(id);
    const cue = cleanCue(text);
    await commit((d) => {
      const patient = d.patients.find((p) => p.id === id);
      if (!patient || patient.archivedAt || !canManagePatient(actorNow(), patient) || actorNow()?.id !== actor.id)
        throw new Error('Hồ sơ không còn cho phép cập nhật.');
      return { ...d, patients: d.patients.map((p) => (p.id === id ? { ...p, cue: cue || undefined } : p)) };
    });
  };
  const saveClinicalForm: Store['saveClinicalForm'] = async (input) => {
    const id = 'cf-' + Crypto.randomUUID(),
      now = nowIso(),
      today = todayIso();
    await commit((d) => applyClinicalForm(d, input, { actor: actorNow(), id, now, today }));
  };
  const setWoundCause: Store['setWoundCause'] = async (woundId, cause, onset) => {
    const w = dataRef.current.wounds.find((item) => item.id === woundId);
    if (!w) throw new Error('Không tìm thấy vết thương.');
    requireDoctor(w.patientId);
    const now = nowIso();
    await commit((d) => applyWoundCause(d, woundId, cause, { actor: actorNow(), now, onset, today: todayIso() }));
  };
  const confirmDemoScan: Store['confirmDemoScan'] = async (scan, expected, active, photo) => {
    const actor = actorNow();
    if (!demoBarcodeMode || !actor) throw new BarcodeError('Chỉ hỗ trợ mã thử nghiệm trên bản trình diễn.');
    const current = (d: AppData, request = scan) => {
      if (!active() || meRef.current?.id !== actor.id) throw new BarcodeError('Phiên quét đã kết thúc.');
      return demoPlan(d, actor.id, hospitalSite, request);
    };
    const plan = current(dataRef.current);
    assertSameScan(expected, plan);
    if (plan.action === 'open') return plan.patient;
    if (!photo) throw new BarcodeError('Cần quét lại để lưu ảnh mã.');
    const fileId = Crypto.randomUUID();
    await writeDemoPhoto(fileId, photo);
    try {
      await commit((d) => {
        assertSameScan(expected, current(d));
        return saveDemoLink(
          d,
          actor.id,
          hospitalSite,
          scan,
          nowIso(),
          () => ({
            id: 'p-' + Crypto.randomUUID(),
            today: todayIso(),
            researchCode: 'RS-' + Crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase(),
          }),
          fileId,
        );
      });
    } catch (error) {
      removeDemoPhoto(fileId);
      throw error;
    }
    if (plan.action === 'photo' && scan.target && scan.previous) removeDemoPhoto(scan.previous);
    const resolved = current(dataRef.current, { digest: scan.digest, lookupOnly: true });
    if (resolved.action !== 'open') throw new BarcodeError('Chưa xác định được hồ sơ.');
    return resolved.patient;
  };

  const scanPatient: Store['scanPatient'] = async ({ scan, plan, target, scope, first }, active) => {
    const vault = barcodeVault;
    const actor = actorNow();
    if (!vault || !actor || actor.role !== 'doctor' || actor.locked || actor.pendingApproval)
      throw new BarcodeError('Không thể quét mã.');
    const ensureActive = () => {
      if (!active() || meRef.current?.id !== actor.id) throw new BarcodeError('Phiên quét đã kết thúc.');
    };
    const check = (d: AppData) => {
      ensureActive();
      const current = nativeDecision(d, actor.id, hospitalSite, scan.digest, scope, target);
      assertSameScan(plan, current);
      return current;
    };
    let saved = false;
    try {
      const current = check(dataRef.current);
      if (current.action === 'open') return current.patient;
      const id = plan.action === 'create' ? 'p-' + Crypto.randomUUID() : plan.patient.id;
      const candidate = codeOnlyPatient({
        id,
        code: '',
        doctorId: actor.id,
        today: todayIso(),
        createdAt: vnTimestamp(),
        researchCode: 'RS-' + Crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase(),
      });
      const at = nowIso();
      saved = await vault.save(scan.token, id, scan.digest, first);
      if (!saved) throw new BarcodeError('Chưa lưu được ảnh mã.');
      await commit((d) => {
        check(d);
        return linkBarcode(d, actor.id, hospitalSite, scan, target, candidate, at, () =>
          nextPatientCode(d.patients, d.counters.patient),
        );
      });
      if (target?.previous) await vault.remove(target.previous).catch(() => false);
      ensureActive();
      const resolved = barcodePlan(dataRef.current, actor.id, hospitalSite, scan.digest);
      if (resolved.kind !== 'open') throw new BarcodeError('Chưa xác định được hồ sơ.');
      return resolved.patient;
    } finally {
      await vault.discard(scan.token).catch(() => {});
      if (saved && !dataRef.current.barcodeLinks?.some((b) => b.fileId === scan.token))
        await vault.remove(scan.token).catch(() => false);
    }
  };

  const readBarcode: Store['readBarcode'] = async (id) => {
    const actor = meRef.current?.id;
    if (demoBarcodeMode) {
      const allowed = () => {
        if (!actor || meRef.current?.id !== actor) throw new BarcodeError('Phiên đã kết thúc.');
        barcodeOwner(dataRef.current, actor, id);
        const entries = dataRef.current.demoBarcodeLinks?.filter((l) => l.patientId === id);
        if (entries?.length !== 1 || !entries[0].fileId || entries[0].site !== hospitalSite)
          throw new BarcodeError('Không có ảnh mã trên điện thoại.');
        return entries[0].fileId;
      };
      const fileId = allowed();
      const bytes = await readDemoPhoto(fileId);
      if (allowed() !== fileId) throw new BarcodeError('Ảnh mã đã thay đổi.');
      return bytes;
    }
    const link = dataRef.current.barcodeLinks?.find((b) => b.patientId === id);
    if (!barcodeVault || !actor || !link || link.site !== hospitalSite)
      throw new BarcodeError('Không có ảnh mã trên điện thoại.');
    barcodeOwner(dataRef.current, actor, id);
    const image = await barcodeVault.read(link.fileId, id, link.digest);
    if (
      meRef.current?.id !== actor ||
      !dataRef.current.barcodeLinks?.some((b) => b.patientId === id && b.fileId === link.fileId)
    )
      throw new BarcodeError('Phiên xem đã kết thúc.');
    barcodeOwner(dataRef.current, actor, id);
    return image;
  };

  const savePlan: Store['savePlan'] = (p) => {
    // Mã phiên bản và mã phác đồ mới sinh ngoài hàm commit để commit chạy lại cho cùng kết quả.
    const ids = { planId: 'pl-' + Crypto.randomUUID(), freshProtocol: 'pr-' + Crypto.randomUUID() };
    return commit((d) => {
      requireDoctor(p.patientId);
      return applySavePlan(d, p, { ...ids, by: meRef.current?.id ?? 'unknown', now: nowIso(), today: todayIso() });
    });
  };

  const setPlanPaused: Store['setPlanPaused'] = async (planId, paused, reason) => {
    const plan0 = dataRef.current.plans.find((x) => x.id === planId);
    if (!plan0) throw new Error('Không tìm thấy phiên bản phác đồ.');
    const actor = requireDoctor(plan0.patientId);
    if (!reason.trim()) throw new Error(paused ? 'Nhập lý do tạm dừng.' : 'Nhập lý do tiếp tục.');
    const latest = dataRef.current.plans
      .filter((x) => x.protocolId === plan0.protocolId)
      .sort((a, b) => b.version - a.version)[0];
    if (latest?.id !== planId) throw new Error('Chỉ tạm dừng hoặc tiếp tục phiên bản mới nhất của phác đồ.');
    if (paused && plan0.status !== 'active') throw new Error('Chỉ tạm dừng phác đồ đang áp dụng.');
    if (!paused && plan0.status !== 'paused') throw new Error('Phác đồ không ở trạng thái tạm dừng.');
    const w = dataRef.current.wounds.find((x) => x.id === plan0.woundId);
    // XN-05 giữ nguyên: đợt tạm dừng do ghi nhận lành lần 1 thì tiếp tục bằng "Chưa liền, tiếp tục đợt" ở màn vết thương.
    if (!paused && w?.status === 'awaiting_closure')
      throw new Error('Vết đang chờ xác nhận liền. Hãy chọn “Chưa liền, theo dõi tiếp” ở vết thương.');
    const at = nowIso();
    const ev = { at, by: actor.id, action: paused ? ('pause' as const) : ('resume' as const), reason: reason.trim() };
    await commit((d) => ({
      ...d,
      plans: d.plans.map((x) =>
        x.id === planId
          ? {
              ...x,
              status: paused ? ('paused' as const) : ('active' as const),
              statusLog: [...(x.statusLog ?? []), ev],
            }
          : x,
      ),
      // Dữ liệu cũ: vết bị tạm dừng theo cách cũ (trạng thái vết "Tạm dừng") được mở lại cùng phác đồ.
      wounds:
        !paused && w?.status === 'paused'
          ? d.wounds.map((x) => (x.id === w.id ? { ...x, status: 'active' as const } : x))
          : d.wounds,
    }));
  };

  const deletePlan: Store['deletePlan'] = async (protocolId, reason) => {
    const d0 = dataRef.current;
    const versions = d0.plans.filter((x) => x.protocolId === protocolId);
    if (!versions.length) throw new Error('Không tìm thấy phác đồ.');
    const actor = requireDoctor(versions[0].patientId);
    if (!reason.trim()) throw new Error('Nhập lý do xóa phác đồ.');
    const entryId = 'au-' + Crypto.randomUUID();
    const at = nowIso();
    await commit((d) => {
      const blocker = planDeleteBlocker(d.plans, d.sessions, d.deviceLinks ?? [], protocolId);
      if (blocker) throw new Error(blocker);
      const vs = d.plans.filter((x) => x.protocolId === protocolId);
      const entry: AuditEntry = {
        id: entryId,
        at,
        by: actor.id,
        action: 'plan_delete',
        patientId: vs[0].patientId,
        targetId: protocolId,
        detail: `Xóa phác đồ ${protocolId} (${vs.length} phiên bản: ${vs.map((x) => `v${x.version} ${x.id}`).join(', ')}) của vết ${vs[0].woundId ?? '—'}. Lý do: ${reason.trim()}`,
      };
      return {
        ...d,
        plans: d.plans.filter((x) => x.protocolId !== protocolId),
        auditLog: [...(d.auditLog ?? []), entry],
      };
    });
  };

  const acknowledgePlan: Store['acknowledgePlan'] = async (planId) => {
    const actor = meRef.current;
    const plan = dataRef.current.plans.find((x) => x.id === planId);
    if (!actor || actor.locked || actor.role !== 'patient' || !plan || plan.patientId !== actor.patientId)
      throw new Error('Chỉ bệnh nhân của hồ sơ xác nhận được phiên bản này.');
    if ((plan.status !== 'active' && plan.status !== 'paused') || !plan.confirmed)
      throw new Error('Phiên bản này không còn áp dụng.');
    if (awaitsWrongWoundAnswer(dataRef.current.reports, plan)) throw new Error(WRONG_WOUND_WAITING);
    if (plan.patientAckAt && !pendingExtension(plan)) return;
    const at = nowIso();
    await commit((d) => ({
      ...d,
      plans: d.plans.map((x) =>
        x.id !== planId
          ? x
          : {
              ...x,
              patientAckAt: x.patientAckAt ?? (x.status === 'active' ? at : undefined),
              // M32: xác nhận đã đọc ngày kết thúc mới của lần gia hạn.
              extensions: x.extensions?.map((e) => (e.ackAt ? e : { ...e, ackAt: at })),
            },
      ),
    }));
  };

  // Logic chốt 25/11 (M32): gia hạn không tạo phiên bản. Phiên bản đang có hiệu lực và bản chờ áp dụng cùng đổi ngày kết thúc.
  const extendPlan: Store['extendPlan'] = async (protocolId, toEnd, reason) => {
    const vs0 = protocolVersions(dataRef.current.plans, protocolId);
    if (!vs0.length) throw new Error('Không tìm thấy phác đồ.');
    const actor = requireDoctor(vs0[0].patientId);
    const at = nowIso();
    await commit((d) => {
      const vs = protocolVersions(d.plans, protocolId);
      const cur = vs.find((x) => isOpenStatus(x.status));
      const why = extendBlocker(cur, toEnd, reason, localDay());
      if (why) throw new Error(why);
      return {
        ...d,
        plans: d.plans.map((x) =>
          x.protocolId !== protocolId
            ? x
            : x.id === cur!.id
              ? applyExtension(x, toEnd, reason.trim(), actor.id, at)
              : x.status === 'scheduled'
                ? applyExtension(x, toEnd, reason.trim(), actor.id, at)
                : x,
        ),
      };
    });
  };

  // M22, M34: kết thúc sớm. Phiên bản đang hiệu lực chuyển Kết thúc, ghi nhật ký có lý do; bản chờ áp dụng không còn hiệu lực.
  const endPlan: Store['endPlan'] = async (protocolId, reason) => {
    const vs0 = protocolVersions(dataRef.current.plans, protocolId);
    if (!vs0.length) throw new Error('Không tìm thấy phác đồ.');
    const actor = requireDoctor(vs0[0].patientId);
    if (!reason.trim()) throw new Error('Nhập lý do kết thúc phác đồ.');
    const at = nowIso();
    const ev = { at, by: actor.id, action: 'end' as const, reason: reason.trim() };
    await commit((d) => {
      const vs = protocolVersions(d.plans, protocolId);
      const open = vs.filter((x) => isOpenStatus(x.status) || x.status === 'scheduled' || x.status === 'draft');
      if (!open.length) throw new Error('Phác đồ đã kết thúc.');
      return {
        ...d,
        plans: d.plans.map((x) =>
          !open.some((o) => o.id === x.id)
            ? x
            : {
                ...x,
                status: 'ended' as const,
                endReason: x.endReason ?? 'stopped',
                statusLog: [...(x.statusLog ?? []), ev],
              },
        ),
      };
    });
  };

  // M29: hoãn hoặc hủy phiên dự kiến (chỉ thêm bản ghi thay đổi, không sửa phiên máy báo về).
  const changeSessionSlot: Store['changeSessionSlot'] = async ({ protocolId, date, kind, newDate, reason }) => {
    const vs0 = protocolVersions(dataRef.current.plans, protocolId);
    if (!vs0.length) throw new Error('Không tìm thấy phác đồ.');
    const actor = requireDoctor(vs0[0].patientId);
    const id = 'sc-' + Crypto.randomUUID();
    const at = nowIso();
    await commit((d) => {
      const today = todayIso();
      const slots = protocolSlots({
        versions: protocolVersions(d.plans, protocolId),
        sessions: d.sessions,
        changes: d.sessionChanges ?? [],
        live: d.liveSessions,
        today,
      });
      const why = slotChangeBlocker(
        slots.find((s) => s.date === date),
        kind,
        reason,
        newDate ?? null,
        today,
      );
      if (why) throw new Error(why);
      const change = {
        id,
        protocolId,
        patientId: vs0[0].patientId,
        woundId: vs0[0].woundId ?? '',
        date,
        kind,
        ...(kind === 'postpone' ? { newDate } : {}),
        reason: reason.trim(),
        at,
        by: actor.id,
      };
      return { ...d, sessionChanges: [...(d.sessionChanges ?? []), change] };
    });
  };

  // M27: mốc "Đang thực hiện" từ STA running trên điện thoại bệnh nhân. Ghi nền (không chờ), không đổi lớp USB/UART.
  const setSessionLive: Store['setSessionLive'] = (input) => {
    const actor = meRef.current;
    if (!actor || actor.role !== 'patient') return;
    const dev = dataRef.current.devices.find(
      (x) => x.id === dataRef.current.patients.find((p) => p.id === actor.patientId)?.deviceId,
    );
    if (!dev) return;
    if (input && input.patientId !== actor.patientId) return;
    // Mốc "Đang thực hiện" chỉ gắn vết khi vết thuộc hồ sơ; không có vết thì không hiện Đang thực hiện cho vết nào.
    if (input?.woundId && dataRef.current.wounds.find((w) => w.id === input.woundId)?.patientId !== actor.patientId)
      return;
    update((d) => ({
      ...d,
      liveSessions: [
        ...(d.liveSessions ?? []).filter((l) => l.deviceId !== dev.id),
        ...(input
          ? [{ deviceId: dev.id, patientId: input.patientId, woundId: input.woundId, startedAt: input.startedAt }]
          : []),
      ],
    }));
  };

  const setDevicePower: Store['setDevicePower'] = (deviceId, on) => {
    const dev = dataRef.current.devices.find((x) => x.id === deviceId);
    if (!dev) return;
    // Giai đoạn B (AU-03): bác sĩ không điều khiển thiết bị. Chỉ bệnh nhân đang giữ máy được gửi lệnh nguồn (mô phỏng).
    const actor = meRef.current;
    if (!actor || actor.locked || actor.role !== 'patient' || actor.patientId !== dev.patientId)
      throw new Error('Chỉ bệnh nhân đang giữ máy điều khiển được máy.');
    update((d) => ({ ...d, devices: d.devices.map((x) => (x.id === deviceId ? { ...x, power: 'pending' } : x)) }));
    // Mô phỏng: chỉ cập nhật trạng thái khi "thiết bị" xác nhận; thiết bị offline thì không xác nhận.
    setTimeout(() => {
      update((d) => ({
        ...d,
        devices: d.devices.map((x) =>
          x.id !== deviceId
            ? x
            : x.online
              ? { ...x, power: on ? 'on' : 'off', lastSync: nowIso() }
              : { ...x, power: dev.power },
        ),
        syncErrors: dev.online
          ? d.syncErrors
          : [
              ...d.syncErrors,
              {
                id: `s-${Date.now()}`,
                at: nowIso(),
                deviceId,
                message: `${dev.code} chưa kết nối nên không ${on ? 'bật' : 'tắt'} được nguồn, dữ liệu mô phỏng.`,
                resolved: false,
              },
            ],
      }));
    }, 1500);
  };

  /**
   * Mô phỏng thiết bị IoMT gửi một phiên điều trị lên máy chủ. Thiết bị đọc liệu trình và
   * tự ngắt khi vượt số lần/ngày hoặc chưa đủ giãn cách (slide 24). Đôi khi gửi lại trùng
   * mã phiên để minh họa việc khử trùng (đặc tả 7.2).
   */
  const simulateSession: Store['simulateSession'] = (deviceId) => {
    const d0 = dataRef.current;
    const dev = d0.devices.find((x) => x.id === deviceId);
    if (!dev) return { ok: false, message: 'Không tìm thấy máy.' };
    if (!dev.online) {
      update((d) => ({
        ...d,
        syncErrors: [
          ...d.syncErrors,
          {
            id: `s-${Date.now()}`,
            at: nowIso(),
            deviceId,
            message: `${dev.code} chưa kết nối nên chưa đồng bộ được phiên điều trị, dữ liệu mô phỏng.`,
            resolved: false,
          },
        ],
      }));
      return { ok: false, message: `${dev.code} chưa kết nối. Phiên sẽ được gửi khi máy kết nối lại.` };
    }
    // Giai đoạn B (AU-04): máy chỉ chạy phiên bản bệnh nhân đã xác nhận đọc.
    const plan = d0.plans
      .filter((p) => p.patientId === dev.patientId && canLoadPlan(p) && !awaitsWrongWoundAnswer(d0.reports, p))
      .sort((a, b) => b.version - a.version)[0];
    const perVisit = plan?.sessionsPerDay ?? 1;
    const now = new Date();
    const today = localDay(now);
    const seen = new Set<string>();
    const mine = d0.sessions
      .filter((s) => s.deviceId === deviceId)
      .filter((s) => (seen.has(s.sessionId) ? false : (seen.add(s.sessionId), true)));
    const todayCount = mine.filter((s) => localDay(s.start) === today && s.status !== 'over_limit').length;
    const last = [...mine].sort((a, b) => b.start.localeCompare(a.start))[0];
    const gapMin = last ? (now.getTime() - new Date(last.start).getTime()) / 60000 - last.durationMin : Infinity;

    // Thiết bị tại nhà bị khóa thông số theo y lệnh (slide 24): không có đợt đang áp dụng, ngày nghỉ theo lịch
    // hoặc đã đủ số lần của buổi thì thiết bị không phát.
    let status: 'completed' | 'over_limit' = 'completed';
    let message = `Máy đã điều trị ở mức ${plan?.doseLevel ?? '—'} trong ${plan?.durationSec != null ? Math.round(plan.durationSec / 6) / 10 : '—'} phút và gửi phiên hoàn tất.`;
    if (!plan) {
      status = 'over_limit';
      message = 'Chưa có phác đồ đang áp dụng mà bệnh nhân đã xác nhận đọc nên máy không chạy.';
    } else if (runBlocker(plan, d0.sessionChanges ?? [], today)) {
      // Logic chốt 25/11 (M29, M32): phiên bác sĩ đã hoãn, hủy hoặc gia hạn chưa được đọc thì máy giả lập không phát.
      status = 'over_limit';
      message = `${runBlocker(plan, d0.sessionChanges ?? [], today)} Máy không chạy.`;
    } else if (
      !isScheduled(plan, today) &&
      !(d0.sessionChanges ?? []).some(
        (c) => c.protocolId === plan.protocolId && c.kind === 'postpone' && c.newDate === today,
      )
    ) {
      status = 'over_limit';
      message = 'Hôm nay là ngày nghỉ theo lịch nên máy không chạy.';
    } else if (todayCount >= perVisit) {
      status = 'over_limit';
      message = `Đã đủ ${perVisit} lần của buổi hôm nay nên máy không chạy thêm.`;
    } else if (plan?.minIntervalMin != null && gapMin < plan.minIntervalMin) {
      status = 'over_limit';
      message = `Hai lần phải cách nhau ${plan.minIntervalMin} phút, mới được ${Math.max(0, Math.round(gapMin))} phút nên máy ngắt nguồn.`;
    }
    const session: DeviceSession = {
      sessionId: `${dev.code}-${now.getTime()}`,
      deviceId,
      start: now.toISOString(),
      durationMin: status === 'completed' ? Math.round((plan?.durationSec ?? 180) / 6) / 10 : 0,
      energyWh: null,
      status,
      source: 'simulated',
      patientId: dev.patientId,
      woundId: plan?.woundId,
      ...(plan ? { planId: plan.id, planVersion: plan.version, protocolId: plan.protocolId } : {}),
    };
    const resend = Math.random() < 0.3;
    update((d) => ({
      ...d,
      sessions: resend ? [...d.sessions, session, { ...session }] : [...d.sessions, session],
      devices: d.devices.map((x) => (x.id === deviceId ? { ...x, lastSync: nowIso(), power: 'off' } : x)),
    }));
    return {
      ok: status === 'completed',
      message: resend ? `${message} Máy gửi trùng 2 lần, ứng dụng chỉ tính 1.` : message,
    };
  };

  const requireAdmin = () => {
    if (meRef.current?.role !== 'admin' || meRef.current.locked)
      throw new Error('Chỉ quản trị viên làm được việc này.');
  };

  // Giai đoạn B (CN4 XN-09): việc với máy không gắn bệnh nhân (khử khuẩn, chăm sóc, xử lý lỗi máy ở phòng khám) do bác sĩ bất kỳ làm.
  // Máy đang giao thì chỉ bác sĩ phụ trách bệnh nhân giữ máy. Chỉ là kiểm tra phía ứng dụng, không thay phân quyền máy chủ.
  const requireDeviceDoctor = (dev: Device) => {
    if (dev.patientId) return requireDoctor(dev.patientId, { allowArchived: true });
    const actor = dataRef.current.accounts.find((a) => a.id === meRef.current?.id);
    if (!actor || actor.locked || actor.role !== 'doctor')
      throw new Error('Chỉ bác sĩ thao tác được với máy. Quản trị viên chỉ quản lý danh sách máy.');
    return actor;
  };
  const deviceEvent = (
    deviceId: string,
    kind: DeviceEvent['kind'],
    extra?: Pick<DeviceEvent, 'patientId' | 'detail'>,
  ): DeviceEvent => ({
    id: 'de-' + Crypto.randomUUID(),
    deviceId,
    at: nowIso(),
    by: meRef.current?.id ?? '',
    kind,
    ...extra,
  });
  const withEvent = (d: AppData, e: DeviceEvent): AppData['deviceEvents'] => [...(d.deviceEvents ?? []), e];

  const registerDevice: Store['registerDevice'] = async (input) => {
    requireAdmin();
    const err = catalogErrors(input, dataRef.current.devices);
    const first = err.code ?? err.serial;
    if (first) throw new Error(first);
    const device: Device = {
      id: `d-${Date.now()}`,
      code: input.code.trim().toUpperCase(),
      serial: input.serial.trim(),
      model: DEVICE_MODEL,
      online: false,
      lastSync: null,
      firmware: '—',
      power: 'off',
      simulated: true,
      lifecycle: 'ready',
    };
    const e = deviceEvent(device.id, 'register', { detail: `${device.code}, sê-ri ${device.serial}, ${device.model}` });
    await commit((d) => ({ ...d, devices: [...d.devices, device], deviceEvents: withEvent(d, e) }));
  };

  const updateDevice: Store['updateDevice'] = async (deviceId, input) => {
    requireAdmin();
    const dev = dataRef.current.devices.find((x) => x.id === deviceId);
    if (!dev) throw new Error('Không tìm thấy máy.');
    const err = catalogErrors(input, dataRef.current.devices, deviceId);
    const first = err.code ?? err.serial;
    if (first) throw new Error(first);
    // Dòng máy không sửa được (DEVICE_MODEL); máy có sẵn giữ dòng máy đang ghi.
    const next = { code: input.code.trim().toUpperCase(), serial: input.serial.trim() };
    const changes = (
      [
        ['Mã', dev.code, next.code],
        ['Sê-ri', dev.serial ?? '', next.serial],
      ] as const
    )
      .filter(([, a, b]) => a !== b)
      .map(([k, a, b]) => `${k}: ${a || '—'} → ${b}`);
    if (!changes.length) return;
    const e = deviceEvent(deviceId, 'edit', { detail: changes.join('; ') });
    await commit((d) => ({
      ...d,
      devices: d.devices.map((x) => (x.id === deviceId ? { ...x, ...next } : x)),
      deviceEvents: withEvent(d, e),
    }));
  };

  // Giai đoạn B (CN4 D2, D8, AU-26): giao máy thuộc bác sĩ phụ trách (UR11). Không tự gỡ máy cũ của bệnh nhân như trước:
  // bệnh nhân đang giữ máy khác thì phải thu hồi máy đó trước. Chỉ giao khi bệnh nhân có phác đồ đang hoạt động.
  const assignDevice: Store['assignDevice'] = async (deviceId, patientId) => {
    const dev = dataRef.current.devices.find((x) => x.id === deviceId);
    if (!dev) throw new Error('Không tìm thấy máy.');
    if (!patientId) {
      if (!dev.patientId) return;
      return setLifecycle(deviceId, 'returned');
    }
    const actor = requireDoctor(patientId);
    const d0 = dataRef.current;
    const why = assignBlocker(
      dev,
      d0.patients.find((p) => p.id === patientId),
      d0.devices,
      d0.plans,
    );
    if (why) throw new Error(why);
    if (dev.patientId === patientId) return;
    const at = nowIso();
    const e = deviceEvent(deviceId, 'assign', { patientId });
    await commit((d) => {
      const linked = reassignDevice(d.devices, d.patients, deviceId, patientId);
      // Giao thiết bị kèm một đầu phát mới dùng riêng cho bệnh nhân (slide 25).
      const n = d.devices.filter((x) => x.tip).length + 1;
      const devices = linked.devices.map((x) =>
        x.id === deviceId
          ? {
              ...x,
              lifecycle: 'in_use' as const,
              assignedAt: at,
              assignedBy: actor.id,
              tip: { code: `ĐP-${String(n).padStart(4, '0')}`, issuedAt: todayIso() },
            }
          : x,
      );
      return { ...d, devices, patients: linked.patients, deviceEvents: withEvent(d, e) };
    });
  };

  // Giai đoạn B (CN4 D3, XN-09): bác sĩ phụ trách thu hồi (Đang giao → Đã thu hồi); bác sĩ đánh dấu Đã khử khuẩn (→ Sẵn sàng).
  // Quản trị không thao tác với máy. Máy cũ chưa có vòng đời mà đang giao được coi là Đang giao.
  const setLifecycle: Store['setLifecycle'] = async (deviceId, next) => {
    const dev = dataRef.current.devices.find((x) => x.id === deviceId);
    if (!dev) throw new Error('Không tìm thấy máy.');
    const current = dev.lifecycle ?? (dev.patientId ? 'in_use' : 'ready');
    if (next === 'returned' && !dev.patientId) throw new Error('Máy chưa giao cho bệnh nhân nào.');
    requireDeviceDoctor(dev);
    if (LIFECYCLE[current]?.next !== next) throw new Error('Bước này chưa làm được ở trạng thái hiện tại.');
    const e = deviceEvent(
      deviceId,
      next === 'returned' ? 'return' : 'disinfect',
      next === 'returned' ? { patientId: dev.patientId } : undefined,
    );
    await commit((d) => {
      // Thu hồi: gỡ khỏi bệnh nhân, bỏ đầu phát cũ (đầu phát dùng riêng không cấp lại).
      const base =
        next === 'returned'
          ? reassignDevice(d.devices, d.patients, deviceId, null)
          : { devices: d.devices, patients: d.patients };
      return {
        ...d,
        patients: base.patients,
        devices: base.devices.map((x) =>
          x.id === deviceId
            ? {
                ...x,
                lifecycle: next,
                ...(next === 'returned'
                  ? { tip: undefined, power: 'off' as const, assignedAt: undefined, assignedBy: undefined }
                  : {}),
              }
            : x,
        ),
        deviceEvents: withEvent(d, e),
      };
    });
  };

  // Giai đoạn B (CN4 D5): ghi đã xử lý lỗi máy. Chỉ ghi nhận việc bác sĩ đã làm ngoài ứng dụng; không gửi lệnh nào xuống máy.
  const clearDeviceFault: Store['clearDeviceFault'] = async (deviceId, note) => {
    const dev = dataRef.current.devices.find((x) => x.id === deviceId);
    if (!dev) throw new Error('Không tìm thấy máy.');
    if (!dev.fault) throw new Error('Máy không có lỗi đang mở.');
    if (!note.trim()) throw new Error('Nhập ghi chú xử lý lỗi.');
    requireDeviceDoctor(dev);
    const e = deviceEvent(deviceId, 'fault_clear', { patientId: dev.patientId, detail: note.trim() });
    await commit((d) => ({
      ...d,
      devices: d.devices.map((x) => (x.id === deviceId ? { ...x, fault: undefined } : x)),
      deviceEvents: withEvent(d, e),
    }));
  };

  const recordDeviceConnection: Store['recordDeviceConnection'] = async (kind, transport) => {
    const actor = meRef.current;
    if (!actor || actor.locked || actor.role !== 'patient') return;
    const p = dataRef.current.patients.find((x) => x.id === actor.patientId);
    const dev = dataRef.current.devices.find((x) => x.id === p?.deviceId);
    if (!p || !dev) return;
    const e = deviceEvent(dev.id, kind, { patientId: p.id, detail: transport });
    await commit((d) => ({ ...d, deviceEvents: withEvent(d, e) }));
  };

  const recordClosure: Store['recordClosure'] = async (woundId, step) => {
    const w = dataRef.current.wounds.find((x) => x.id === woundId);
    if (!w) throw new Error('Không tìm thấy vết thương.');
    requireDoctor(w.patientId);
    const today = todayIso();
    if (step === 'confirm' && (!w.closureCheck1 || today < addDays(w.closureCheck1, CLOSURE_CONFIRM_DAYS))) {
      throw new Error(`Xác nhận lần 2 cần cách lần 1 ít nhất ${CLOSURE_CONFIRM_DAYS} ngày.`);
    }
    const nextWound: Record<typeof step, Partial<Wound>> = {
      check1: { status: 'awaiting_closure', closureCheck1: today },
      confirm: { status: 'follow_up', followUpFrom: today },
      not_healed: { status: 'active', closureCheck1: undefined },
      reopen: { status: 'active', closureCheck1: undefined, followUpFrom: undefined },
      end_follow_up: { status: 'closed' },
      pause: { status: 'paused' },
      resume: { status: 'active' },
    };
    const planChange: Partial<Record<typeof step, Partial<TreatmentPlan>>> = {
      check1: { status: 'paused' },
      confirm: { status: 'ended', endReason: 'healed' },
      not_healed: { status: 'active' },
      pause: { status: 'paused' },
      resume: { status: 'active' },
    };
    await commit((d) => {
      const course = d.plans
        .filter(
          (p) =>
            p.patientId === w.patientId &&
            (p.woundId ?? null) === woundId &&
            p.status !== 'draft' &&
            p.status !== 'ended',
        )
        .sort((a, b) => b.version - a.version)[0];
      const pc = planChange[step];
      return {
        ...d,
        wounds: d.wounds.map((x) => (x.id === woundId ? { ...x, ...nextWound[step] } : x)),
        plans: pc && course ? d.plans.map((p) => (p.id === course.id ? { ...p, ...pc } : p)) : d.plans,
      };
    });
  };

  // Stage 9B (S8-B05): kiểm vai trò như các thao tác khác. Chính sách ở access.ts; chỉ là kiểm tra phía ứng dụng, không thay phân quyền máy chủ.
  const addReport: Store['addReport'] = async (r) => {
    const actor = dataRef.current.accounts.find((a) => a.id === meRef.current?.id);
    if (!canAddReport(actor, r.patientId)) throw new Error('Chỉ bệnh nhân gửi được báo cáo cho hồ sơ của mình.');
    // Mã và giờ tạo ngoài hàm commit: commit có thể chạy lại hàm trên bản mới nhất, kết quả phải như nhau.
    // FR10, FR15, FR18: sự cố thiết bị lưu mã máy bệnh nhân đang giữ lúc báo; chưa giữ máy (đã thu hồi) thì để trống
    // (máy chưa xác định), không gán cho máy đã giao người khác. Báo bất thường vết chỉ nhận vết thuộc hồ sơ.
    const date = nowIso();
    const report: SymptomReport = {
      ...r,
      ...reportTarget(dataRef.current, r),
      id: `r-${Date.now()}`,
      date,
      occurredAt: r.occurredAt ?? date,
      recordedAt: date,
      handled: false,
    };
    await commit((d) => ({ ...d, reports: [report, ...d.reports] }));
    return null;
  };

  const setReportHandled: Store['setReportHandled'] = async (id, outcome) => {
    const report = dataRef.current.reports.find((r) => r.id === id);
    if (!report) throw new Error('Không tìm thấy báo cáo.');
    const actor = dataRef.current.accounts.find((a) => a.id === meRef.current?.id);
    // Giữ hành vi cũ với hồ sơ đã lưu trữ (B04 vẫn cho bác sĩ phụ trách đánh dấu): chỉ kiểm bác sĩ phụ trách, không chặn theo lưu trữ.
    if (
      !canHandleReport(
        actor,
        dataRef.current.patients.find((p) => p.id === report.patientId),
      )
    )
      throw new Error('Chỉ bác sĩ phụ trách được đánh dấu báo cáo đã xử lý.');
    if (report.kind === 'wrong_wound') {
      if (!outcome) throw new Error('Chọn phác đồ sai vết hay đúng vết.');
      if (report.handled) throw new Error('Báo cáo này đã được trả lời.');
      const ref = { id: report.planId!, protocolId: report.protocolId };
      const ev = {
        at: nowIso(),
        by: actor!.id,
        action: 'end' as const,
        reason: 'Bệnh nhân báo phác đồ không đúng vết thương',
      };
      await commit((d) => {
        const open = new Set(
          wrongWoundReports(d.reports, ref)
            .filter((r) => !r.handled)
            .map((r) => r.id),
        );
        return {
          ...d,
          reports: d.reports.map((r) => (open.has(r.id) ? { ...r, handled: true, outcome } : r)),
          plans:
            outcome === 'plan_correct'
              ? d.plans
              : d.plans.map((p) =>
                  (p.id === ref.id || (!!ref.protocolId && p.protocolId === ref.protocolId)) &&
                  (isOpenStatus(p.status) || p.status === 'scheduled' || p.status === 'draft')
                    ? {
                        ...p,
                        status: 'ended' as const,
                        endReason: p.endReason ?? 'stopped',
                        statusLog: [...(p.statusLog ?? []), ev],
                      }
                    : p,
                ),
        };
      });
      return;
    }
    await commit((d) => ({ ...d, reports: d.reports.map((r) => (r.id === id ? { ...r, handled: true } : r)) }));
  };

  const updateAccount: Store['updateAccount'] = async (id, patch) => {
    if (meRef.current?.role !== 'admin' || meRef.current.locked)
      throw new Error('Chỉ quản trị viên làm được việc này.');
    await commit((d) => ({
      ...d,
      accounts: d.accounts.map((a) =>
        a.id === id
          ? {
              ...a,
              locked: patch.locked ?? a.locked,
              pendingApproval: patch.pendingApproval ?? a.pendingApproval,
              researchAccess: patch.researchAccess ?? a.researchAccess,
              templateEditor: patch.templateEditor ?? a.templateEditor,
            }
          : a,
      ),
    }));
  };

  const resolveSyncError: Store['resolveSyncError'] = async (id) => {
    if (!canResolveSyncError(meRef.current)) throw new Error('Chỉ quản trị viên làm được việc này.');
    await commit((d) => ({ ...d, syncErrors: d.syncErrors.map((s) => (s.id === id ? { ...s, resolved: true } : s)) }));
  };

  // Bệnh nhân ghi mức đau cho phiên của thiết bị mình đang được gán.
  const setSessionPain: Store['setSessionPain'] = async (sessionId, pain) => {
    const actor = meRef.current;
    const d0 = dataRef.current;
    const ses = d0.sessions.find((x) => x.sessionId === sessionId);
    const owner = d0.devices.find((x) => x.id === ses?.deviceId)?.patientId;
    if (!actor || actor.role !== 'patient' || !ses || owner !== actor.patientId)
      throw new Error('Không ghi được mức đau cho phiên này.');
    const ok = (v?: number) => v === undefined || (Number.isInteger(v) && v >= 0 && v <= 10);
    const prevNote = d0.sessionNotes.find((n) => n.sessionId === sessionId);
    if (!ok(pain.painBefore) || !ok(pain.painAfter)) throw new Error('Mức đau từ 0 đến 10.');
    await commit((d) => ({
      ...d,
      sessionNotes: [
        ...d.sessionNotes.filter((n) => n.sessionId !== sessionId),
        { ...prevNote, sessionId, ...pain, at: nowIso() },
      ],
    }));
  };
  // Bệnh nhân chỉ đánh dấu mục tự làm trên thiết bị của mình; mục thay linh kiện do quản trị kỹ thuật.
  const markCareDone: Store['markCareDone'] = async (deviceId, itemId) => {
    const actor = meRef.current;
    const dev = dataRef.current.devices.find((x) => x.id === deviceId);
    const item = CARE_ITEMS.find((x) => x.id === itemId);
    if (!actor || !dev || !item) throw new Error('Không tìm thấy mục chăm sóc.');
    // Giai đoạn B (CN4 D3, XN-09): mục chăm sóc, thay linh kiện do bác sĩ; bệnh nhân tự làm mục của mình. Quản trị không thao tác với máy.
    if (actor.role === 'patient') {
      if (item.doneBy !== 'patient' || dev.patientId !== actor.patientId)
        throw new Error('Mục này do bác sĩ thực hiện.');
    } else requireDeviceDoctor(dev);
    const e = deviceEvent(deviceId, 'care', { patientId: dev.patientId, detail: item.label });
    // Bệnh nhân vệ sinh sau mỗi phiên: chỉ ghi mốc, không ghi nhật ký máy để lịch sử không bị lấp bởi việc lặp lại hằng ngày.
    await commit((d) => ({
      ...d,
      devices: d.devices.map((x) => (x.id === deviceId ? { ...x, care: { ...x.care, [itemId]: nowIso() } } : x)),
      deviceEvents: actor.role === 'patient' ? d.deviceEvents : withEvent(d, e),
    }));
  };

  const recordDeviceLink: Store['recordDeviceLink'] = async (entry) => {
    const log = buildDeviceLink(dataRef.current, meRef.current, entry, 'dl-' + Crypto.randomUUID(), nowIso());
    await commit((d) => ({ ...d, deviceLinks: [...(d.deviceLinks ?? []), log] }));
    return log;
  };

  const loadBlockerNow: Store['loadBlockerNow'] = (input) =>
    loadBlocker(dataRef.current, meRef.current, {
      ...input,
      today: localDay(),
      changes: dataRef.current.sessionChanges ?? [],
    });
  const startBlockerNow: Store['startBlockerNow'] = (input) =>
    startBlocker(dataRef.current, meRef.current, { ...input, now: nowIso() });

  const setImageSharedWithPatient: Store['setImageSharedWithPatient'] = async (imageId, shared) => {
    const im0 = dataRef.current.images.find((i) => i.id === imageId);
    if (!im0) throw new Error('Không tìm thấy ảnh.');
    const actor = requireDoctor(im0.patientId);
    if (shared && im0.status === 'excluded')
      throw new Error('Ảnh đã đánh dấu Không sử dụng nên không hiện cho bệnh nhân.');
    const at = nowIso();
    await commit((d) => ({
      ...d,
      images: d.images.map((im) =>
        im.id !== imageId
          ? im
          : shared
            ? {
                ...im,
                sharedWithPatientAt: im.sharedWithPatientAt ?? at,
                sharedWithPatientBy: im.sharedWithPatientBy ?? actor.id,
              }
            : { ...im, sharedWithPatientAt: undefined, sharedWithPatientBy: undefined },
      ),
    }));
  };

  const shareEvaluation: Store['shareEvaluation'] = async (evaluationId, share) => {
    const ev = dataRef.current.evaluations.find((e) => e.id === evaluationId);
    if (!ev) throw new Error('Không tìm thấy phiếu đánh giá.');
    const actor = requireDoctor(ev.patientId ?? dataRef.current.wounds.find((w) => w.id === ev.woundId)!.patientId);
    const at = nowIso();
    const by = actor.id;
    await commit((d) => applyShareEvaluation(d, evaluationId, share, { by, now: at }));
  };

  const recordDeviceSession: Store['recordDeviceSession'] = async (entry) => {
    const session = buildDeviceSession(dataRef.current, meRef.current, entry);
    if (!session) return false;
    const dev = dataRef.current.devices.find((x) => x.id === session.deviceId)!;
    // Giai đoạn B (CN4 D5, D9, AU-28): máy báo lỗi thì máy tự chuyển Lỗi, lưu mã, mô tả, thời điểm, bệnh nhân đang giữ. Không gửi lệnh khắc phục.
    const isError = entry.outcome === 'error';
    const at = nowIso();
    const fault = isError
      ? { ...STA_ERROR_FAULT, at, patientId: entry.patientId, sessionId: session.sessionId }
      : undefined;
    const e = isError
      ? deviceEvent(dev.id, 'error', { patientId: entry.patientId, detail: STA_ERROR_FAULT.message })
      : null;
    await commit((d) => {
      // Bản ghi gửi lại cùng mã phiên: không ghi phiên, lỗi hay nhật ký lần hai (FR11, NFR4).
      const sessions = recordSession(d.sessions, session);
      const dup = sessions === d.sessions;
      return {
        ...d,
        sessions,
        liveSessions: (d.liveSessions ?? []).filter((l) => l.deviceId !== dev.id),
        devices: d.devices.map((x) =>
          x.id === dev.id ? { ...x, lastSync: at, ...(fault && !dup ? { fault } : {}) } : x,
        ),
        ...(e && !dup ? { deviceEvents: withEvent(d, e) } : {}),
      };
    });
    return true;
  };

  // Ghi lại bản đang hiển thị qua đúng hàng commit (hàm đồng nhất): lỗi ghi ném PersistError, thành công thì bỏ thông báo.
  const retryPersist = useCallback(async () => {
    await commit((d) => d);
    setPersistIssue((x) => (x?.kind === 'write_failed' ? null : x));
  }, [commit]);
  const dismissPersistIssue = () => setPersistIssue((x) => (x?.kind === 'unreadable' ? null : x));

  const value: DeviceStore = {
    ready,
    data,
    me,
    loginDemo,
    setupDoctor,
    setResearchConsent,
    recordPaperConsent,
    logout,
    finishOnboarding,
    resetDemo,
    addPatient,
    updatePatient,
    setPatientArchived,
    addWound,
    updateWound,
    addImage,
    labelImage,
    setExcluded,
    requestRetake,
    addEvaluation,
    saveCaptureRecord,
    saveImageMarks,
    setLabelDraft,
    addLabeledEvaluation,
    saveDeptTemplate,
    addCustomEvaluation,
    recordDemographics,
    setPatientCue,
    setWoundCause,
    saveClinicalForm,
    scanPatient,
    confirmDemoScan,
    readBarcode,
    savePlan,
    setPlanPaused,
    deletePlan,
    acknowledgePlan,
    extendPlan,
    endPlan,
    changeSessionSlot,
    setSessionLive,
    saveImageLabel,
    confirmImageLabel,
    deleteWound,
    setWoundRevisit,
    setDevicePower,
    simulateSession,
    registerDevice,
    updateDevice,
    assignDevice,
    clearDeviceFault,
    recordDeviceConnection,
    addReport,
    resolveHeld: notConnected,
    dismissServerNotice: () => {},
    saveEvaluationDraft,
    discardEvaluationDraft,
    saveCriteriaDraft,
    finalizeCriteria,
    editCriteriaCatalog,
    saveCaptureDraft,
    restoreCaptureDraft,
    dropCaptureDraft,
    changeCover,
    changeRepresentative,
    recordExperience,
    saveSurveyResponse,
    submitSurveyResponse,
    discardSurveyEdit,
    createSurveyCampaign,
    setSurveyCampaignStatus,
    setSurveyCampaignMin,
    publishPreparedCatalog,
    savePlanDraft,
    discardPlanDraft,
    finalizeEvaluationDraft,
    endWoundTracking,
    reopenWoundTracking,
    archivePatient,
    restorePatient,
    sendPatientImage,
    setReportHandled,
    updateAccount,
    resolveSyncError,
    setSessionPain,
    markCareDone,
    recordClosure,
    setLifecycle,
    recordDeviceLink,
    loadBlockerNow,
    startBlockerNow,
    setImageSharedWithPatient,
    shareEvaluation,
    recordDeviceSession,
    persistIssue,
    retryPersist,
    dismissPersistIssue,
  };
  return (
    <DeviceCtx.Provider value={value}>
      <ServerLayer>{children}</ServerLayer>
    </DeviceCtx.Provider>
  );
}

/** Chọn nguồn cho mọi màn hình: hồ sơ máy chủ khi đang mở, còn lại là dữ liệu trên máy. */
function ServerLayer({ children }: { children: ReactNode }) {
  const device = useContext(DeviceCtx)!;
  const server = useSyncExternalStore(workspace.subscribe, workspace.state, workspace.state);
  const data = useMemo(() => (server ? serverData() : null), [server]);
  const actions: ServerActions = {
    openServer: async () => {
      await workspace.open();
      // Đăng xuất máy chủ thì về màn chọn vai trò, không rơi vào vai trò mẫu đang mở trước đó.
      device.logout();
    },
    refreshServer,
    holdRecord: workspace.hold,
    openRecord,
    createServerPatient: workspace.createPatient,
    getDraftSyncInfo: (kind, id) => (server ? draftSyncInfo(server, kind, id) : undefined),
    getDraftSummary: () => (server ? draftSummary(server) : { atRiskCount: 0, savingCount: 0, syncedCount: 0 }),
    getDraftsOnDevice: () => (server ? draftsOnDevice(server) : 0),
    retryDraftSync: async (kind, id) => {
      if (server) await workspace.retryDraft(kind, id);
    },
    resolveDraftConflict: async (kind, id, keep) => {
      if (server) await workspace.resolveDraft(kind, id, keep);
    },
  };
  const value: Store =
    server && data
      ? { ...serverStore(device, server, data), ...actions, server }
      : { ...device, ...actions, server: null };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

/** Truy vấn dùng chung giữa các màn hình. */
export function useLookups() {
  const { data, me } = useStore();
  const viewerIsPatient = me?.role === 'patient';
  const viewerIsDoctor = me?.role === 'doctor';
  return useMemo(() => {
    const patient = (id?: string) => data.patients.find((p) => p.id === id);
    const wound = (id?: string) => data.wounds.find((w) => w.id === id);
    // Trong lịch sử ảnh và phiên, chỉ nêu vai trò người ghi cho bác sĩ.
    const account = (id?: string) => {
      const a = data.accounts.find((x) => x.id === id);
      if (!a || !viewerIsDoctor || a.role !== 'patient') return a;
      return { ...a, name: 'Bệnh nhân' };
    };
    const device = (id?: string) => data.devices.find((x) => x.id === id);
    const woundsOf = (patientId: string) => data.wounds.filter((w) => w.patientId === patientId);
    // FR14: bệnh nhân chỉ thấy ảnh bác sĩ đã duyệt cho xem. Lọc ở đây để danh sách, ảnh gần nhất, số ảnh, so sánh và
    // trình xem ảnh của bệnh nhân dùng cùng một điều kiện (patientView.patientCanSeeImage).
    const imagesOf = (woundId: string) =>
      data.images
        .filter((i) => i.woundId === woundId && (!viewerIsPatient || patientCanSeeImage(i)))
        .sort((a, b) => a.captureDate.localeCompare(b.captureDate));
    const activePlan = (patientId: string) =>
      data.plans
        .filter((p) => p.patientId === patientId)
        .sort((a, b) => b.version - a.version)
        .find((p) => p.status !== 'draft') ??
      data.plans.filter((p) => p.patientId === patientId).sort((a, b) => b.version - a.version)[0];
    /** Phiên sử dụng đã loại bản ghi gửi trùng theo sessionId (đặc tả 7.2). */
    const sessionsOf = (deviceId: string) => {
      const seen = new Set<string>();
      return data.sessions
        .filter((s) => s.deviceId === deviceId)
        .filter((s) => (seen.has(s.sessionId) ? false : (seen.add(s.sessionId), true)))
        .sort((a, b) => b.start.localeCompare(a.start));
    };
    /** NFR3: phiên của một bệnh nhân trên mọi máy bệnh nhân từng giữ, theo bản ghi (không theo người đang giữ máy). */
    const sessionsOfPatient = (patientId: string) =>
      patientSessionsOf(data.sessions, patientId, { devices: data.devices, deviceEvents: data.deviceEvents });
    /** Bệnh nhân sở hữu một phiên (undefined khi chưa xác định được, cần đối soát). */
    const ownerOf = (s: DeviceSession) => sessionOwner(s, { devices: data.devices, deviceEvents: data.deviceEvents });
    /**
     * Đợt điều trị đang có hiệu lực (không tính nháp, không tính bản chờ áp dụng) của một vết thương.
     * Giai đoạn B (AU-05): phiên bản cũ không có woundId đã được gán khi đọc dữ liệu (migratePlans); không suy theo vị trí trong mảng.
     */
    const coursePlan = (woundId: string, opts?: { patientView?: boolean }) => {
      const w = data.wounds.find((x) => x.id === woundId);
      if (!w) return undefined;
      return inEffectVersion(data.plans, w.patientId, woundId, opts);
    };
    return {
      patient,
      wound,
      account,
      device,
      woundsOf,
      imagesOf,
      activePlan,
      sessionsOf,
      sessionsOfPatient,
      ownerOf,
      coursePlan,
    };
  }, [data, viewerIsPatient, viewerIsDoctor]);
}

// Tùy chọn giao diện của thiết bị, độc lập với hồ sơ, bản nháp và dữ liệu xuất.
const guideKey = 'plasmapro.capture.guidance.v1';
const guideSeenKey = 'plasmapro.capture.guidance.seen.v1';
export const captureGuidance = {
  read: async () => (await AsyncStorage.getItem(guideKey)) !== 'off',
  write: (enabled: boolean) => AsyncStorage.setItem(guideKey, enabled ? 'on' : 'off'),
  /** Các thao tác đã xem hướng dẫn trên máy này. Dữ liệu hỏng thì coi như chưa xem. */
  readSeen: async (): Promise<string[]> => {
    try {
      const seen: unknown = JSON.parse((await AsyncStorage.getItem(guideSeenKey)) ?? '[]');
      return Array.isArray(seen) ? seen.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  },
  writeSeen: (seen: string[]) => AsyncStorage.setItem(guideSeenKey, JSON.stringify(seen)),
};

// Không dùng cờ hướng dẫn cũ để bỏ qua thực hành V5. Mỗi bác sĩ học một lần trên máy.
export const captureTraining = {
  read: async (id: string) =>
    readLessons(
      await AsyncStorage.getItem('plasmapro.capture.training.v5.' + id),
      await AsyncStorage.getItem('plasmapro.capture.training.v6.' + id),
    ),
  /** Ghi các bài đã học xong, gộp với tiến độ đang có. */
  complete: async (id: string, lessons: readonly Lesson[]) => {
    const done = await captureTraining.read(id);
    if (lessons.some((x) => !done.includes(x)))
      await AsyncStorage.setItem(
        'plasmapro.capture.training.v6.' + id,
        JSON.stringify([...new Set([...done, ...lessons])]),
      );
  },
};
