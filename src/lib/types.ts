import type { CustomAssessment, Department, DeptCriterion, DeptTemplate } from './deptTemplate';
import type { CaptureMetadata } from './capture/types';
import type { SendResult } from './device/sender';
import type { TransportKind } from './device/transport';
import type { PatientEditEntry } from './patientIdentity';
import type { ImageLabel, LabelEvent } from './imageLabel';
import type { TissueLabel } from './tissueRegions';
import type { AssessmentDraft, AssessmentField, AssessmentLabels, LocationCode, WoundCause } from './clinicalCatalog';
import type { PwatAiPrediction } from './pwat';
import type { CriteriaAssessment, CriteriaDraft } from './criteriaAssessment';
import type { CriteriaCatalog } from './criteriaCatalog';
import type { SurveyCampaign, SurveyResponse } from './criteriaSurvey';
import type { FrameFit, HeadMark, ManualDims, MeasureLines, TargetMark } from './photoMarks';
import type { StampCalibration, StampEstimate } from './stampCalibration';
export type { PatientEditEntry };
export type Role = 'doctor' | 'patient' | 'admin';

/** Giai đoạn B: một dòng nhật ký thao tác. action là mã ngắn (ví dụ wound_delete); detail là câu đọc được. */
export interface AuditEntry {
  id: string;
  at: string;
  by: string;
  action: string;
  patientId?: string;
  targetId?: string;
  detail: string;
}

export interface Account {
  id: string;
  role: Role;
  name: string;
  username: string;
  title?: string;
  passwordHash?: string;
  passwordSalt?: string;
  pendingApproval?: boolean;
  termsVersion?: string;
  termsAcceptedAt?: string;
  /** Thời điểm bệnh nhân xem xong hoặc bỏ qua hướng dẫn lần đầu (đề xuất 3 của bản đánh giá trải nghiệm). */
  onboardingDoneAt?: string;
  locked: boolean;
  /** Logic chốt 25/11 (TC-11, mục 2.7): email liên hệ hiển thị ở Cài đặt, mục Cá nhân. Tài khoản cũ để trống. */
  email?: string;
  /** Bác sĩ được cấp quyền xuất dữ liệu nghiên cứu (đặc tả mục 9). */
  researchAccess?: boolean;
  /** 08/12/2026 (mẫu đánh giá theo khoa): mã khoa của bác sĩ. Trống là chưa gắn khoa, không dùng được mẫu của khoa. */
  departmentCode?: string;
  /** 08/12/2026: quản trị cấp quyền tạo, sửa mẫu dùng chung của khoa (khác quyền dùng mẫu). */
  templateEditor?: boolean;
  /** Tài khoản bệnh nhân liên kết tới hồ sơ nào. */
  patientId?: string;
  /** Mã kích hoạt (đã băm) bác sĩ cấp khi tạo hồ sơ; bệnh nhân dùng một lần để tự đặt mật khẩu. */
  activationHash?: string;
  activationSalt?: string;
  activationExpiresAt?: string;
  activationAttempts?: number;
}

/**
 * active: đang trong đợt điều trị. awaiting_closure: bác sĩ ghi nhận biểu mô đã khép lần 1, chờ xác nhận lần 2.
 * follow_up: đã xác nhận liền, đang theo dõi sau điều trị (không còn phiên chiếu). closed: kết thúc theo dõi.
 */
export type WoundStatus = 'active' | 'paused' | 'awaiting_closure' | 'follow_up' | 'closed';

export interface Patient {
  id: string;
  /** Mã hồ sơ dùng trong tên ảnh, ví dụ BN001; không dùng họ tên. */
  code: string;
  researchCode?: string;
  /**
   * 01/12/2026 (demo ĐH Y Hà Nội, mục 8): hồ sơ mới chỉ tạo theo mã (identity: 'code_only'), không thu họ tên, điện thoại,
   * năm sinh, ngày sinh hay giới. Hồ sơ cũ giữ nguyên các trường này (không tự xóa). Không có công tắc chuyển giữa hai kiểu.
   */
  identity?: 'code_only';
  name?: string;
  /** Năm sinh. Giữ cho dữ liệu cũ và các màn đang dùng; hồ sơ mới suy từ birthDate. Hồ sơ theo mã để trống. */
  birthYear?: number;
  /** Giai đoạn B (CN1 H1): ngày sinh đầy đủ yyyy-mm-dd. Hồ sơ cũ chỉ có năm thì trống (hiện "Chưa đủ ngày sinh"). */
  birthDate?: string;
  sex?: 'Nam' | 'Nữ';
  demographics?: { age: number; sex: 'Nam' | 'Nữ' | 'Chưa rõ'; date: string; by: string }[];
  phone?: string;
  doctorId: string;
  deviceId?: string;
  /** Đồng ý cho phép dùng ảnh (đã mã hóa) để nghiên cứu, huấn luyện mô hình. */
  researchConsent: boolean;
  consentDate?: string;
  /** Dữ liệu cũ của bản thu thập (trước 28/12/2026): phiếu đồng ý trên giấy. Không ghi mới; giữ để tôn trọng hồ sơ đã rút đồng ý. */
  consentForm?: { code: string; by: string; at: string };
  createdAt: string;
  /**
   * Lưu trữ hồ sơ (xóa mềm): thời điểm bác sĩ phụ trách lưu trữ. Có giá trị thì hồ sơ rời danh sách đang theo dõi,
   * mọi dữ liệu lâm sàng giữ nguyên. Trường tùy chọn để dữ liệu cũ đọc được, không cần chuyển đổi.
   */
  archivedAt?: string;
  /** Tài khoản đã lưu trữ hồ sơ. */
  archivedBy?: string;
  /** 08/12/2026: lý do và ngày hiệu lực của lần lưu trữ đang áp dụng (lịch sử đầy đủ ở AppData.trackingEvents). */
  archiveReason?: string;
  archiveEffectiveDate?: string;
  /** 27/12/2026: ghi chú nhận diện do bác sĩ đặt, ví dụ "đi nạng, khám sáng thứ hai". Không ghi họ tên, không đưa vào tệp xuất. */
  cue?: string;
}

export interface Wound {
  id: string;
  patientId: string;
  /** Mã vết thương trong hồ sơ, ví dụ VT01. */
  code: string;
  location: string;
  group?: string;
  startDate: string;
  status: WoundStatus;
  /** Ngày bác sĩ ghi nhận biểu mô đã khép lần 1 (chờ xác nhận lần 2 sau 14 ngày, theo FDA 2006). */
  closureCheck1?: string;
  /** Ngày xác nhận liền lần 2, bắt đầu theo dõi sau điều trị. */
  followUpFrom?: string;
  /** Giai đoạn B (CN1 H7): thời điểm bác sĩ đặt "Cần tái khám" thủ công; trống là không đặt. */
  revisitAt?: string;
  /** 26/12/2026: ngày hẹn tái khám (yyyy-mm-dd), không bắt buộc, đặt cùng dấu trên. */
  revisitDate?: string;
  /** Lần sửa vị trí, nhóm hoặc trạng thái tái khám gần nhất (để xếp vết mới cập nhật trước). */
  updatedAt?: string;
  /** 01/12/2026: vị trí theo danh mục (clinicalCatalog). location vẫn giữ câu hiển thị. Vết cũ để trống. */
  locationCode?: LocationCode;
  locationBy?: string;
  /** 01/12/2026: nguyên nhân theo danh mục, thuộc vết thương (không nhập lại mỗi lần chụp). Vết cũ để trống. */
  cause?: WoundCause;
  /** Các lần ghi nguyên nhân trước đó (chỉ thêm), để sửa nguyên nhân không làm mất lịch sử. */
  causeHistory?: WoundCause[];
  /**
   * Ngày xuất hiện yyyy-mm-dd. Giữ yyyy-mm của hồ sơ cũ. onsetUnknown chỉ bật khi bác sĩ chọn không rõ.
   * Khác startDate (ngày bắt đầu theo dõi trong ứng dụng).
   */
  onsetDate?: string;
  onsetUnknown?: boolean;
  onsetHistory?: { before?: string; after?: string; by: string; at: string }[];
}

/** 01/12/2026: kiểm chứng kết quả nhận diện và diện tích AI/AR của bác sĩ. */
export type VerificationStatus = 'not_reviewed' | 'match' | 'mismatch' | 'no_result';
export interface ImageVerification {
  status: VerificationStatus;
  /** Diện tích tham chiếu bác sĩ đo (cm²), không bao giờ chép từ AI. null là không đo. */
  referenceAreaCm2: number | null;
  referenceMethod: string | null;
  by: string;
  at: string;
}

export type LabelStatus = 'unlabeled' | 'labeled' | 'excluded';

export interface LabelChange {
  at: string;
  by: string;
  fromName: string;
  toName: string;
  fromArea: number | null;
  toArea: number | null;
  fromMethod?: string;
  toMethod?: string;
  note?: string;
}

export interface WoundImage {
  /** Mã ảnh ổn định, không đổi khi sửa tên tệp, ví dụ IMG0001. */
  id: string;
  /**
   * 02/12/2026 (revPWAT): chỗ lưu dự đoán PWAT của mô-đun AI trong tương lai, theo ảnh, tách khỏi điểm bác sĩ (Evaluation.labels.pwat).
   * Hiện chưa có mô-đun nên không bản ghi nào có trường này; không tạo điểm giả, không làm tròn, không tự xác nhận thành điểm bác sĩ.
   */
  pwatAi?: PwatAiPrediction[];
  woundId: string;
  patientId: string;
  /** Đường dẫn tệp trên máy; null nếu là ảnh mẫu đóng gói sẵn. */
  uri: string | null;
  /** Ảnh thu nhỏ của hồ sơ máy chủ, chỉ để xem trong danh sách (photoFiles.ts). Không có ở ảnh lưu trên máy. */
  thumbUri?: string;
  /** Mã ảnh trong assets/public-wounds. Các mã 1 đến 6 là ảnh mẫu đã ngừng sử dụng. */
  demoAsset?: number;
  ext: 'jpg' | 'jpeg' | 'png' | 'heic' | 'webp';
  filename: string;
  captureDate: string;
  uploadDate: string;
  uploadedBy: string;
  source: 'doctor' | 'patient' | 'demo';
  areaCm2: number | null;
  measureMethod?: string;
  status: LabelStatus;
  excludeReason?: string;
  retakeRequested?: string;
  history: LabelChange[];
  researchReady?: boolean;
  researchUri?: string;
  researchReviewedBy?: string;
  researchReviewedAt?: string;
  capture?: CaptureMetadata;
  /** Giai đoạn B (CN2): nhãn theo ảnh để huấn luyện lại mô-đun nhận diện (imageLabel.ts). Ảnh gốc và capture không đổi. */
  label?: ImageLabel;
  /** Chỉ ảnh của hồ sơ máy chủ: phiên bản nhãn nghiên cứu và lý do chưa vào bộ dữ liệu (labelSync.ts). Không ghi ngược lên máy chủ. */
  research?: import('./labelSync').ImageResearch;
  /** Lịch sử sửa và xác nhận nhãn (N6). Chỉ thêm. */
  labelHistory?: LabelEvent[];
  /** A9: ảnh sau điều trị bệnh nhân chụp, gắn phiên điều trị (DeviceSession.sessionId). */
  sessionId?: string;
  /**
   * 27/11/2026 (FR14, UR18): bác sĩ phụ trách duyệt cho bệnh nhân xem ảnh này trong hồ sơ. Trống là chưa duyệt: bệnh nhân không thấy.
   * Tách khỏi xác nhận nhãn nghiên cứu (label.confirmedAt) và đồng ý nghiên cứu (Patient.researchConsent).
   */
  sharedWithPatientAt?: string;
  sharedWithPatientBy?: string;
  /** 01/12/2026: kết quả kiểm chứng của bác sĩ. Dữ liệu AI trong capture giữ nguyên, không bị ghi đè. Ảnh cũ để trống. */
  verification?: ImageVerification;
  /**
   * 08/12/2026: lần khám (visits.ts). Ảnh và đánh giá lưu cùng một lần chụp có chung mã; ảnh thêm vào lần khám đang mở dùng lại mã đó.
   * Ảnh cũ để trống (gom theo ngày chụp).
   */
  visitId?: string;
  /** 08/12/2026: vết nằm trọn khung, vượt khung, đã đóng hoặc bỏ qua đo (photoMarks.ts). Vượt khung không vào tập huấn luyện. Ảnh cũ để trống. */
  frameFit?: FrameFit;
  /** 09/12/2026: điểm bác sĩ chạm bên trong vết cần đánh giá (ảnh có hai vết gần nhau). Không tạo mã vết, mô-đun AI không dùng điểm này. */
  target?: TargetMark;
  /**
   * 09/12/2026: số đo diện tích toàn vết bác sĩ đo độc lập (không tính từ ảnh), ghi kèm ảnh một phần ở bước Kiểm chứng.
   * Ảnh vẫn là "Ảnh một phần" (areaCm2 null). Biểu đồ dùng số này khi lần khám không có ảnh toàn cảnh đã xác nhận, và chạm điểm
   * mở bản ghi đo thủ công (/images/[id], id là mã ảnh) để xem phương pháp.
   */
  independentArea?: IndependentArea;
  /** 08/12/2026: hướng đầu bệnh nhân trên ảnh gốc (0..359 độ), do bác sĩ đặt hoặc xác nhận. */
  head?: HeadMark;
  /** 08/12/2026: hai đường đo dài, rộng trên ảnh gốc (tọa độ 0..1). Không đổi sang cm khi chưa có hiệu chuẩn hợp lệ. */
  lines?: MeasureLines;
  /** 08/12/2026: chiều dài, rộng bác sĩ nhập tay (cm). Không dùng để suy diện tích. */
  dims?: ManualDims;
  /**
   * 15/12/2026 (PR 98, mục 6): hiệu chuẩn bằng tem tham chiếu của ảnh này (stampCalibration.ts). Ảnh cũ để trống ("Chưa hiệu chuẩn").
   * Thay ảnh thì bản ghi của ảnh cũ bị vô hiệu (invalidatedAt), ảnh mới có bản ghi riêng.
   */
  stamp?: StampCalibration;
  /**
   * 15/12/2026: số đo ƯỚC TÍNH từ tem (chưa kiểm chứng), lưu riêng: không ghi vào areaCm2, dims, verification hay số đo AR trong capture,
   * không vào biểu đồ diễn tiến chính thức. Tính lại mỗi khi tem, đường đo hoặc đường viền đổi.
   */
  stampEstimate?: StampEstimate;
  stampReview?: {
    areaCm2: number; accepted: boolean; by: string; at: string; version: string;
    secondaryCm2: (number | null)[]; segment?: import('./photoMarks').Segment; distanceCm?: number;
  };
  /**
   * 08/12/2026: trạng thái gửi ảnh bệnh nhân chụp tại nhà. Ảnh luôn lưu trên máy trước. 'sent' chỉ khi máy chủ xác nhận đã nhận
   * (sentAt); dự án chưa có máy chủ nên ảnh dừng ở "Đã lưu trên máy" hoặc "Gửi thất bại" (photoSend.ts).
   */
  send?: { state: 'saved_local' | 'sending' | 'failed' | 'sent'; attempts: number; lastError?: string; lastTryAt?: string; sentAt?: string };
  /**
   * 09/12/2026: vùng mô bác sĩ gán trên ảnh (tissueRegions.ts): mỗi vùng có mã vùng, mã mô, đa giác chuẩn hóa theo ảnh gốc;
   * kèm phiên bản, người sửa, thời điểm, phiên bản đã xác nhận. Ảnh cũ để trống ("Chưa gán vùng mô"); không tự tạo vùng.
   */
  tissue?: TissueLabel;
  /** 09/12/2026: thời điểm chụp (ISO). Ảnh bác sĩ chụp lấy capture.capturedAt hoặc giờ lượt khám; ảnh cũ không có thì hiện "Gửi lúc". */
  capturedAt?: string;
  /** 09/12/2026: ảnh này đã được thay bằng ảnh chụp lại trong cùng lượt khám (ảnh cũ chuyển Không sử dụng, không xóa). */
  replacedBy?: string;
  /** 09/12/2026: ảnh này chụp lại thay cho ảnh khác cùng lượt khám. */
  replaces?: string;
  /**
   * 16/12/2026: bộ 1–5 ảnh của một vết trong một lần khám (captureSet.ts). Ảnh cũ (trước bộ ảnh) để trống: đọc như bộ một ảnh.
   * setRole 'representative': ảnh đại diện, nơi duy nhất có đo, hiệu chuẩn, gán nhãn. 'supporting': ảnh bổ sung, chỉ ảnh gốc,
   * không nhãn hình học (không chép từ ảnh đại diện), không tính là ảnh thiếu nhãn, không vào tập có nhãn.
   */
  captureSetId?: string;
  /** Bìa của bộ, độc lập với ảnh nguồn đo và phiếu. */
  displayCover?: boolean;
  unavailableAreaReason?: string;
  setSeq?: number;
  setRole?: 'representative' | 'supporting';
}

/** 16/12/2026: một bộ ảnh (1–5 ảnh) của một vết thương trong một lần khám. */
export interface CaptureSet {
  id: string;
  patientId: string;
  woundId: string;
  /** Chỉ có trên dữ liệu cũ. Bộ mới liên kết bằng id và xếp theo thời gian chụp. */
  visitId?: string;
  capturedAt?: string;
  doctorId: string;
  /** Theo thứ tự chụp (setSeq 1..5). */
  imageIds: string[];
  representativeImageId: string;
  /** Bác sĩ đã đối chiếu vùng chồng lấn và độ phủ toàn vết của bộ ảnh từng phần. */
  coverageReview?: { by: string; at: string; checkedPairs?: string[]; status?: 'full' | 'partial'; reason?: string; captureIds?: string[] };
  /** Phiếu đánh giá chính thức đang có hiệu lực của bộ ảnh (nếu đã đánh giá). */
  assessmentId?: string;
  /** complete: đang dùng; replaced: đã được thay bằng bộ chụp lại trong cùng lần khám. */
  status: 'complete' | 'replaced';
  createdAt: string;
  updatedAt: string;
  replacedBy?: string;
  /** Lịch sử đổi ảnh đại diện (chỉ thêm). Nhãn hình học ở lại với ảnh cũ, không chép sang ảnh mới. */
  repHistory?: { at: string; by: string; from: string; to: string }[];
  /** Đổi ảnh đại diện sau khi đã đo: các thông tin phụ thuộc ảnh cần xác nhận lại (đo, gán nhãn, phiếu). */
  needsReconfirm?: boolean;
  /** Lịch sử chụp của bộ (thêm, chụp lại, xóa, chọn đại diện) lúc còn là nháp. */
  shotHistory?: ShotEvent[];
}

/**
 * 16/12/2026: bộ ảnh đang chụp dở (tự lưu sau mỗi ảnh hợp lệ). Chưa phải dữ liệu chính thức: không vào hồ sơ, biểu đồ, phiếu đánh giá.
 * Tiếp tục đúng bệnh nhân, vết thương (hoặc vị trí vết mới) và lần khám; lưu bộ ảnh thì xóa nháp.
 */
export interface CaptureSetDraft {
  scanEdge?: 0 | 1 | 2 | 3;
  coverage?: {status:'full'|'partial';reason:string;captureIds:string[]};
  /** Phần nhập tay cùng vết, chờ đo lại trên ảnh thay thế. */
  retainedCriteria?: CriteriaDraft;
  annotation?: { captureId: string; state: string; criteria?: CriteriaDraft; inForm?: boolean };
  id: string;
  by: string;
  /** Tham số mở buồng chụp (luồng, bệnh nhân, vết, vị trí, nguyên nhân, lần khám) để mở lại đúng ngữ cảnh. */
  params: Record<string, string>;
  woundId: string | null;
  patientId: string | null;
  visitId: string | null;
  /** Khóa ngữ cảnh (bác sĩ, bệnh nhân, vết hoặc vị trí vết mới, lần khám): mỗi ngữ cảnh một nháp, không tạo bộ trùng. */
  scope: string;
  shots: CaptureShot[];
  coverKey?: string;
  checkedPairs?: string[];
  coveredIds?: string[];
  representativeKey: string | null;
  /** Lịch sử thêm, chụp lại, xóa, chọn đại diện (chỉ thêm), chép sang bộ ảnh khi lưu. */
  history: ShotEvent[];
  createdAt: string;
  updatedAt: string;
}
/** 16/12/2026: một thao tác trên bộ ảnh đang chụp. replace giữ uri ảnh cũ để truy vết; ảnh cũ không còn trong bộ. */
export interface ShotEvent { at: string; action: 'add' | 'replace' | 'remove' | 'representative' | 'missing'; key: string; oldKey?: string; oldUri?: string }
/** 16/12/2026: một ảnh hợp lệ trong bộ ảnh đang chụp (đã qua kiểm tra chất lượng). */
export interface CaptureShot {
  previewGrid?: number[];
  key: string; uri: string; ext: WoundImage['ext']; takenAt: string; width: number; height: number; capture: CaptureMetadata; captureDate?: string;
  /**
   * 16/12/2026 (review PR 101, P1-03): nơi lưu bền của ảnh nháp: "idb:nhap-<key>" (IndexedDB trên web) hoặc tệp trong bộ nhớ ứng dụng
   * (wound-images/nhap-<key>.<ext>). Không có là ảnh vừa chụp, chưa lưu nháp (uri tạm của camera).
   */
  storedUri?: string;
  /** Điểm bác sĩ chạm để chỉ vết, tọa độ 0..1 của ảnh này. */
  target?: [number, number];
}

/** 08/12/2026: phiếu đánh giá nháp (evaluationDraft.ts). Không phải lần khám, không vào diễn tiến. */
export interface EvaluationDraftRecord {
  id: string;
  /** Mã đánh giá chính thức cấp sẵn, dùng khi hoàn tất để bấm lặp không tạo bản trùng. */
  evaluationId: string;
  woundId: string;
  patientId: string;
  doctorId: string;
  createdAt: string;
  updatedAt: string;
  imageId?: string;
  /** 08/12/2026: lượt khám của phiếu (mở từ một lượt hoặc ảnh); mở lại nháp khôi phục đúng lượt. */
  visitId?: string;
  draft: AssessmentDraft;
  /** Phần điền sẵn từ phiếu trước (để ghi "Từ lần khám ngày …"); null là phiếu trống. */
  prefill: { fromEvaluationId: string; fromDate: string; fields: AssessmentField[] } | null;
  catalogVersion: string;
  /** 14/12/2026: phiếu 6 bước theo danh mục tiêu chí dùng chung (criteriaAssessment.ts). Nháp cũ không có. */
  criteria?: CriteriaDraft;
  /** 16/12/2026 (review PR 101): bộ ảnh của nháp; mỗi bộ tối đa một nháp đang tiếp tục. Không bỏ liên kết ảnh khi đã thuộc bộ. */
  captureSetId?: string;
  /** 16/12/2026: nháp là chỉnh sửa phiếu chính thức đang có hiệu lực (mã phiếu, phiên bản lúc mở). */
  revisionOf?: { evaluationId: string; revision: number };
}

/**
 * 09/12/2026: lượt khám có mã (LK01, LK02... theo hồ sơ). Một lượt có thể gồm nhiều vết thương; ảnh và đánh giá gắn lượt qua visitId.
 * Bác sĩ bắt đầu lượt mới hoặc thêm ảnh vào lượt đang mở; ứng dụng không tự nhập lượt chiều vào lượt sáng.
 */
/** 09/12/2026: bản ghi đo thủ công độc lập (nguồn: bác sĩ đo trực tiếp, không từ ảnh). */
export interface IndependentArea { areaCm2: number; method: string; source: 'independent'; confirmedBy: string; confirmedAt: string }

export interface VisitRecord {
  id: string;
  patientId: string;
  code: string;
  startedAt: string;
  startedBy: string;
}

/** 09/12/2026: bản nháp biểu mẫu phác đồ (chưa phải phiên bản phác đồ, không gửi bệnh nhân, không vào vòng đời). */
export interface PlanDraftRecord {
  id: string;
  patientId: string;
  woundId: string;
  doctorId: string;
  createdAt: string;
  updatedAt: string;
  /** Giá trị các ô của biểu mẫu phác đồ, giữ nguyên dạng chuỗi như khi nhập. */
  form: Record<string, unknown>;
}

/** 08/12/2026: kết thúc, mở lại theo dõi vết; lưu trữ, khôi phục hồ sơ (tracking.ts). Chỉ thêm, không sửa. */
export interface TrackingEvent {
  id: string;
  kind: 'wound_end' | 'wound_reopen' | 'patient_archive' | 'patient_restore';
  patientId: string;
  woundId?: string;
  at: string;
  by: string;
  reason: string;
  note?: string;
  effectiveDate?: string;
  /** Trạng thái ngay trước thao tác. */
  before: { woundStatus?: WoundStatus; archived?: boolean; archivedAt?: string; archivedBy?: string };
  /** Sự kiện bị thao tác này đảo lại (hoàn tác, mở lại, khôi phục). */
  undoOf?: string;
}

export type Severity = 'mild' | 'moderate' | 'severe';

export type Trend = 'improving' | 'stable' | 'worsening' | 'insufficient';

/** Mức đau bệnh nhân tự ghi cho một phiên điều trị (mẫu Nerivio). Lưu riêng để không sửa nhật ký thiết bị gửi lên. */
export interface SessionNote {
  sessionId: string;
  painBefore?: number;
  painAfter?: number;
  /** Dung nạp trong lúc chiếu (slide 35: "sans douleurs, ni brûlant ou piquant"). */
  burning?: boolean;
  stinging?: boolean;
  /** Phản ứng da quanh vết thương ngày hôm sau (slide 29: ban đỏ, phù). */
  rednessNextDay?: boolean;
  swellingNextDay?: boolean;
  at: string;
}

/** Trường đánh giá có cấu trúc (mẫu Swift). Danh mục là bản nháp, chờ bác sĩ trong nhóm chọn thang. */
export interface WoundAssessment {
  woundType: string;
  pressureStage?: string;
  granulation?: string;
  epithelial?: string;
  exudate: string;
  infection: string;
}

export interface Evaluation {
  id: string;
  woundId: string;
  imageId?: string;
  date: string;
  doctorId: string;
  areaCm2: number | null;
  characteristics: string;
  symptoms: string;
  symptomSource: string;
  trend: Trend;
  severity?: Severity;
  instructions: string;
  nextReview?: string;
  visibleToPatient: boolean;
  assessment?: WoundAssessment;
  /**
   * 01/12/2026 (demo ĐH Y Hà Nội): bộ nhãn theo danh mục cố định (clinicalCatalog.ts). Có trường này thì characteristics,
   * symptoms, instructions để trống (không nhập chữ tự do). Đánh giá cũ không có, vẫn đọc như trước; không ánh xạ chữ cũ sang nhãn.
   */
  labels?: AssessmentLabels;
  patientId?: string;
  /** Ảnh chụp lúc nào (ảnh gắn kèm); date là thời điểm đánh giá. */
  capturedAt?: string | null;
  evaluatedAt?: string;
  /** 08/12/2026: lần khám (visits.ts); đánh giá cũ để trống. */
  visitId?: string;
  /** Ảnh chụp tại thời điểm đánh giá: vị trí, nguyên nhân, kết quả nhận diện, diện tích AI/AR và tham chiếu, kiểm chứng. */
  snapshot?: EvaluationSnapshot;
  /** 08/12/2026: đánh giá theo mẫu của khoa (mã, phiên bản mẫu, tiêu chí áp dụng, kết quả từng mục). Không có labels. */
  custom?: CustomAssessment;
  /** 14/12/2026: phiếu theo danh mục tiêu chí dùng chung, giữ phiên bản danh mục và kết quả từng tiêu chí. Không có labels, custom. */
  criteria?: CriteriaAssessment;
  /**
   * 16/12/2026 (review PR 101, P0-03): phiếu của bộ ảnh có một bản đang hiệu lực, giữ mã; mỗi lần chỉnh sửa tăng revision (bắt đầu 1),
   * bản trước chuyển vào AppData.evaluationRevisions (không là lần khám mới, không đếm trùng).
   */
  revision?: number;
  /** Mã bản trước: "<mã phiếu>@<revision>". */
  previousRevisionId?: string;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

/** 16/12/2026: bản cũ của phiếu đã được chỉnh sửa (chỉ đọc, lịch sử). */
export type EvaluationRevision = Evaluation & { revisionId: string; supersededAt: string; supersededBy: string };

export interface EvaluationSnapshot {
  location: string;
  locationCode?: LocationCode;
  cause?: WoundCause;
  detection: { found: boolean; detector: string | null; confidence: number | null } | null;
  aiAreaCm2: number | null;
  aiAreaStatus: 'estimated_unvalidated' | 'unavailable' | 'no_capture';
  referenceAreaCm2: number | null;
  referenceMethod: string | null;
  verification: VerificationStatus | null;
  imageSource: 'live_camera' | 'gallery' | null;
  captureProfile: 'standard_live' | 'ar_live' | 'gallery_static' | null;
}

/**
 * scheduled (logic chốt 25/11, M24): phiên bản mới đã lưu, chờ tới ngày bắt đầu áp dụng (effectiveFrom). Tới ngày đó phiên bản
 * chuyển Đang áp dụng, phiên bản cũ chuyển Kết thúc kèm supersededBy ("Đã thay thế"). planLifecycle.settlePlans làm việc này.
 */
// 'expired' (Hết hạn): logic chốt mục 4.3, người dùng chốt 25/11/2026 làm theo mục 4.3 thay vì bỏ AU-07 ở mục 10.
export type PlanStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'expired' | 'ended';
/**
 * Một giai đoạn của đợt điều trị (slide 39, 40: mỗi ngày rồi thưa dần).
 * - daily: mỗi ngày.
 * - every_n_days: cách n ngày tính từ ngày đầu giai đoạn (n = 2 là cách ngày).
 * - n_per_week: n buổi mỗi tuần vào các thứ cố định (xem WEEK_DAYS trong course.ts).
 */
export type PhasePattern = 'daily' | 'every_n_days' | 'n_per_week';
export interface CoursePhase { from: string; to: string; pattern: PhasePattern; n: number }
export type CourseEndReason = 'healed' | 'stopped' | 'no_progress' | 'other';

export interface TreatmentPlan {
  id: string;
  patientId: string;
  /** Đợt điều trị gắn với một vết thương. Bản cũ không có trường này thì coi là vết đầu tiên của bệnh nhân. */
  woundId?: string;
  /** Các giai đoạn; trống thì coi như mỗi ngày từ startDate đến endDate. */
  phases?: CoursePhase[];
  /** Mức năng lượng trên thiết bị (thiết bị tại nhà bị khóa ở mức này, slide 24). Đây là energy_level gửi firmware. */
  doseLevel?: number | null;
  /** Chế độ điều trị gửi firmware (treatment_mode), ví dụ cold, hybrid, thermal. Bản cũ không có trường này. */
  treatmentMode?: string | null;
  /** Thời gian chiếu mỗi lần, giây. */
  durationSec?: number | null;
  /** Hệ số giây/cm² để gợi ý thời gian theo diện tích (S2k 2022, Stratmann 2020). Chờ nhóm phần cứng xác nhận. */
  secondsPerCm2?: number | null;
  /** Diện tích dùng để so sánh ở mốc xem lại. */
  areaAtStart?: number | null;
  /** Ngày thứ mấy của đợt cần xem lại hiệu quả (mặc định 28, Sheehan 2003). */
  reviewAtDay?: number | null;
  endReason?: CourseEndReason;
  /** 26/12/2026: câu trả lời trước khi kê phiên bản này (clinicalQuestions.ts, planQuestions). Bản cũ để trống. */
  checks?: import('./clinicalQuestions').Answers;
  /** 26/12/2026: phiên bản không đổi liều hay tần suất, dùng câu trả lời của phiên bản này (planChecks.ts). Khi đó checks để trống. */
  checksFrom?: number;
  version: number;
  status: PlanStatus;
  sessionsPerDay: number | null;
  minIntervalMin: number | null;
  targetEnergyWh: number | null;
  startDate: string;
  endDate: string;
  reviewSchedule: string;
  notes: string;
  editedBy: string;
  editedAt: string;
  reason: string;
  confirmed: boolean;
  /**
   * Giai đoạn B (AU-05): mã phác đồ. Các phiên bản sửa của cùng phác đồ chung mã này; phác đồ mới cho vết thương có mã mới.
   * Mã phiên bản là id. Dữ liệu cũ được gán khi đọc (planVersion.ts, migratePlans).
   */
  protocolId?: string;
  /** Giai đoạn B (AU-04): thời điểm bệnh nhân xác nhận đã đọc phiên bản này. Chưa có thì không nạp liệu trình, không ghi phiên. */
  patientAckAt?: string;
  /** Giai đoạn B (CN3 P3, AU-06): ảnh căn cứ khi tạo phác đồ mới: ảnh ứng dụng đề xuất và ảnh bác sĩ chọn. */
  suggestedBasisImageId?: string;
  basisImageId?: string;
  /** Giai đoạn B (CN3 P8, AU-08): nhật ký tạm dừng, tiếp tục của phiên bản này (người, thời điểm, lý do). */
  statusLog?: PlanStatusEvent[];
  /** 27/12/2026: lúc bác sĩ kết thúc, do máy chủ ghi. Hồ sơ trên máy để trống, lấy ở statusLog. */
  endedAt?: string;
  /** Logic chốt 25/11 (P4, M33): tên phác đồ bác sĩ đặt; trống thì hiện "Phác đồ số 00n". */
  title?: string;
  /** M33: khung giờ thực hiện (HH:MM). Chỉ để hiển thị và nhắc, không đổi quy tắc Đã bỏ lỡ, không chặn phiên (giả định 5 mục 8). */
  timeWindow?: { from: string; to: string };
  /** M24: ngày (yyyy-mm-dd, giờ Việt Nam) phiên bản bắt đầu áp dụng. Phiên bản cũ (trước 25/11) để trống: áp dụng từ lúc lưu. */
  effectiveFrom?: string;
  /** M24: phiên bản thay thế phiên bản này (id). Có giá trị thì phiên bản này hiện "Đã thay thế". */
  supersededBy?: string;
  /** M32: các lần gia hạn ngày kết thúc (không tạo phiên bản). Chỉ thêm. */
  extensions?: PlanExtension[];
}

/** M31, M22, M32: nhật ký trạng thái phiên bản: tạm dừng, tiếp tục, kết thúc sớm (lý do bắt buộc). */
/** by = 'system' khi ứng dụng tự chuyển trạng thái (Hết hạn). */
export interface PlanStatusEvent { at: string; by: string; action: 'pause' | 'resume' | 'end' | 'expire'; reason: string }

/** M32: một lần gia hạn. ackAt: thời điểm bệnh nhân xác nhận đã đọc ngày kết thúc mới. */
export interface PlanExtension { at: string; by: string; fromEnd: string; toEnd: string; reason: string; ackAt?: string }

/**
 * M29: bác sĩ hoãn hoặc hủy một phiên dự kiến của phác đồ (theo ngày có lịch). Chỉ thêm, không sửa; bệnh nhân chỉ thấy kết quả.
 * postpone: phiên ngày date chuyển sang newDate. cancel: phiên ngày date không còn cần thực hiện.
 */
export interface SessionChange {
  id: string;
  protocolId: string;
  patientId: string;
  woundId: string;
  date: string;
  kind: 'postpone' | 'cancel';
  newDate?: string;
  reason: string;
  at: string;
  by: string;
}

/**
 * M27 "Đang thực hiện": điện thoại bệnh nhân thấy STA running thì ghi mốc này; phiên kết thúc (done, stopped, error) thì xóa.
 * Máy bác sĩ chỉ thấy khi demo trên cùng một máy (đồng bộ hai máy cần backend).
 */
export interface LiveSession { deviceId: string; patientId: string; woundId?: string; startedAt: string }

export type DeviceLifecycle = 'in_use' | 'returned' | 'disinfected' | 'ready';
export interface Device {
  id: string;
  /** Mã thiết bị in trên vỏ, ví dụ TB-001. */
  code: string;
  model: string;
  patientId?: string;
  online: boolean;
  lastSync: string | null;
  firmware: string;
  power: 'on' | 'off' | 'pending';
  simulated: boolean;
  /** Lần gần nhất làm từng mục chăm sóc (mã mục trong maintenance.ts → thời điểm ISO). */
  care?: Record<string, string>;
  /** Đầu phát dùng riêng cho bệnh nhân đang giữ thiết bị (slide 25 "embouts à usage individuel"). */
  tip?: { code: string; issuedAt: string };
  /** Vòng đời thiết bị cho thuê (slide 24): đang dùng, đã thu hồi, đã khử khuẩn, sẵn sàng cấp. */
  lifecycle?: DeviceLifecycle;
  /** Giai đoạn B (CN4 D1, AU-25): số sê-ri in trên máy. Máy cũ chưa ghi thì để trống. */
  serial?: string;
  /** Giai đoạn B (CN4 D2): người giao và thời điểm giao cho bệnh nhân đang giữ. */
  assignedAt?: string;
  assignedBy?: string;
  /** Giai đoạn B (CN4 D5, D9, AU-28): lỗi máy báo, còn hiệu lực tới khi bác sĩ ghi đã xử lý. Ứng dụng không gửi lệnh khắc phục. */
  fault?: DeviceFault;
}

export interface DeviceFault { message: string; at: string; patientId?: string; sessionId?: string }

/** Giai đoạn B (CN4 D4, AU-27): nhật ký máy, chỉ thêm. Phiên điều trị và lần nạp liệu trình lấy từ sessions, deviceLinks, không ghi lặp ở đây. */
export type DeviceEventKind = 'register' | 'edit' | 'assign' | 'return' | 'disinfect' | 'care' | 'connect' | 'disconnect' | 'error' | 'fault_clear';
export interface DeviceEvent {
  id: string;
  deviceId: string;
  at: string;
  by: string;
  kind: DeviceEventKind;
  patientId?: string;
  detail?: string;
}

export interface DeviceSession {
  /** Mã phiên do thiết bị sinh ra; dùng để loại bản ghi gửi trùng. */
  sessionId: string;
  deviceId: string;
  start: string;
  durationMin: number;
  energyWh: number | null;
  /** unknown (27/11/2026, FR8): phiên đã bắt đầu nhưng không nhận được trạng thái kết thúc (mất cáp, rời màn). Không tính là hoàn thành. */
  status: 'completed' | 'interrupted' | 'over_limit' | 'unknown';
  source: 'device' | 'manual' | 'simulated';
  /** 27/11/2026 (FR8, NFR3): bệnh nhân giữ máy lúc ghi phiên. Phiên cũ để trống: suy theo lịch sử giao máy (patientSessions.sessionOwner). */
  patientId?: string;
  /** Lần nạp liệu trình (DeviceLinkLog.id) máy đang giữ khi chạy phiên. */
  linkId?: string;
  /** Không gắn được phiên bản, vết vì lý do này; phiên cần đối soát (patientSessions.LINK_ISSUE_TEXT). */
  linkIssue?: 'no_load' | 'uncertain_load' | 'wound_mismatch' | 'patient_mismatch';
  /** Thời điểm máy chủ xác nhận đã nhận bản ghi. Chưa có máy chủ nên luôn trống: phiên chỉ nằm trên máy này. */
  syncedAt?: string;
  /** Vết thương được chiếu trong phiên (bệnh nhân chọn trên thiết bị hoặc ứng dụng khi có nhiều vết). */
  woundId?: string;
  /** Giai đoạn B (AU-05): phiên bản phác đồ (TreatmentPlan.id), số phiên bản và mã phác đồ áp dụng khi ghi phiên. Phiên cũ để trống. */
  planId?: string;
  planVersion?: number;
  protocolId?: string;
  /** Logic chốt 25/11 (M28, mục 9 #13): thời điểm máy báo kết thúc (STA done, stopped, error). Phiên cũ để trống: tính từ start + durationMin. */
  endedAt?: string;
  /** M27: trạng thái kết thúc máy báo. error là Thất bại; stopped là Bị gián đoạn. Phiên cũ để trống. */
  endState?: 'done' | 'stopped' | 'error';
  /** M25 (mục 9 #9): nguyên nhân dừng lưu riêng. patient_stop: bệnh nhân bấm Dừng điều trị trên ứng dụng (dừng khẩn cấp). */
  stopCause?: 'patient_stop';
}

export interface SymptomReport {
  id: string;
  patientId: string;
  /** Lúc lưu trên máy này; hồ sơ máy chủ là lúc máy chủ nhận. */
  date: string;
  /** Lúc xảy ra và lúc bấm lưu, theo điện thoại của bệnh nhân. Báo cáo cũ không có. */
  occurredAt?: string;
  recordedAt?: string;
  /** Giờ điện thoại trừ giờ máy chủ lúc gửi, tính bằng giây. Chỉ có ở hồ sơ máy chủ. */
  clockSkewSec?: number;
  /** wrong_wound: phác đồ không phải cho vết thương của bệnh nhân (wrongWound.ts). */
  kind: 'symptom' | 'device' | 'wrong_wound';
  content: string;
  painLevel?: number;
  handled: boolean;
  /** Phiên bản và phác đồ bị báo sai vết. Chỉ có ở wrong_wound. */
  planId?: string;
  protocolId?: string;
  /** Câu trả lời của bác sĩ cho wrong_wound, có khi đã xử lý. */
  outcome?: 'plan_wrong' | 'plan_correct';
  /** 30/11/2026 (FR10, FR15, FR18): máy bệnh nhân giữ lúc báo sự cố. Báo cáo cũ không có trường này: máy chưa xác định. */
  deviceId?: string;
  /** Vết thương của báo bất thường (khi báo từ hồ sơ vết). */
  woundId?: string;
}

/** Bản ghi điện thoại bệnh nhân gửi mà máy chủ chưa đưa vào hồ sơ. data là nội dung gốc, có thể sai kiểu. */
export interface HeldChange {
  id: string;
  patientId: string;
  type: string;
  data: Record<string, unknown>;
  message: string;
  /** Bác sĩ nhận được vào hồ sơ. false: nội dung sai, chỉ xem và ghi lý do không dùng. */
  acceptable: boolean;
  receivedAt: string;
}

export interface SyncError {
  id: string;
  at: string;
  deviceId?: string;
  message: string;
  resolved: boolean;
}

/** Một lần gửi cấu hình điều trị xuống máy qua USB/UART. */
export interface DeviceLinkLog {
  id: string;
  deviceId: string | null;
  patientId: string;
  planId: string;
  planVersion: number;
  at: string;
  by: string;
  transport: TransportKind;
  result: SendResult['kind'];
  attempts: number;
  code?: string;
  protocolVersion: number;
  capsSource: 'device' | 'table' | 'none';
  /** 27/11/2026: vết và phác đồ của phiên bản đã gửi (bản ghi cũ để trống, tra qua planId). */
  woundId?: string;
  protocolId?: string;
}

export interface AppData {
  /** Index riêng, không đưa vào Patient, WoundImage, Drive hoặc tập AI. */
  demoBarcodeLinks?: import('./demoBarcode').DemoLink[];
  barcodeLinks?: import('./barcode').BarcodeLink[];
  accounts: Account[];
  patients: Patient[];
  wounds: Wound[];
  images: WoundImage[];
  evaluations: Evaluation[];
  plans: TreatmentPlan[];
  devices: Device[];
  sessions: DeviceSession[];
  sessionNotes: SessionNote[];
  reports: SymptomReport[];
  /** Chỉ có ở hồ sơ máy chủ. */
  heldChanges?: HeldChange[];
  syncErrors: SyncError[];
  /** Nhật ký gửi cấu hình xuống máy. Tùy chọn để dữ liệu cũ đọc được. */
  deviceLinks?: DeviceLinkLog[];
  /** Giai đoạn B (CN1 H8): nhật ký sửa hồ sơ (cũ, mới, người sửa, thời điểm). */
  patientEdits?: PatientEditEntry[];
  /** Giai đoạn B: nhật ký thao tác quản lý (xóa vết, xóa phác đồ, tạm dừng, giao, thu hồi, khử khuẩn máy...). Chỉ thêm, không sửa. */
  auditLog?: AuditEntry[];
  /** Giai đoạn B (CN4 D4): nhật ký máy (giao, thu hồi, khử khuẩn, kết nối, lỗi...). Tùy chọn để dữ liệu cũ đọc được. */
  deviceEvents?: DeviceEvent[];
  /** M29: hoãn, hủy phiên dự kiến. Tùy chọn để dữ liệu cũ đọc được. */
  sessionChanges?: SessionChange[];
  /** M27: phiên đang chạy trên máy (mốc từ STA running). */
  liveSessions?: LiveSession[];
  /** 08/12/2026: khoa, danh mục tiêu chí và mẫu đánh giá của khoa. Tùy chọn để dữ liệu cũ đọc được. */
  departments?: Department[];
  deptCriteria?: DeptCriterion[];
  deptTemplates?: DeptTemplate[];
  /** 08/12/2026: phiếu đánh giá nháp. Tùy chọn để dữ liệu cũ đọc được. */
  evaluationDrafts?: EvaluationDraftRecord[];
  /** 16/12/2026 (review PR 101): bản cũ của phiếu đã chỉnh sửa. */
  evaluationRevisions?: EvaluationRevision[];
  /** 08/12/2026: lịch sử kết thúc theo dõi, lưu trữ và hoàn tác. Tùy chọn để dữ liệu cũ đọc được. */
  trackingEvents?: TrackingEvent[];
  /** 09/12/2026: lượt khám có mã và giờ bắt đầu. Tùy chọn để dữ liệu cũ đọc được. */
  visits?: VisitRecord[];
  /** 26/12/2026: câu hỏi theo bệnh nhân, vết, phiên và kết cục (clinicalQuestions.ts). Chỉ thêm; bản mới nhất có hiệu lực. */
  clinicalForms?: import('./clinicalQuestions').ClinicalForm[];
  /** 09/12/2026: bản nháp biểu mẫu phác đồ theo vết. Tùy chọn để dữ liệu cũ đọc được. */
  planDrafts?: PlanDraftRecord[];
  /**
   * 09/12/2026: phần gán nhãn ảnh đã có đang làm dở (luồng dùng chung), để mở lại tiếp tục sau gián đoạn. Không phải nhãn: chưa vào ảnh,
   * chưa vào tệp xuất. Hủy hoặc lưu nhãn thì xóa. Tùy chọn để dữ liệu cũ đọc được.
   */
  labelDrafts?: LabelEditDraft[];
  /** 14/12/2026: mọi phiên bản danh mục tiêu chí đánh giá (criteriaCatalog.ts). Trống: dùng danh mục mặc định phiên bản 1. */
  criteriaCatalogs?: CriteriaCatalog[];
  /** 16/12/2026: bộ ảnh 1–5 ảnh và nháp bộ ảnh đang chụp. Tùy chọn để dữ liệu cũ đọc được. */
  captureSets?: CaptureSet[];
  captureDrafts?: CaptureSetDraft[];
  /** 16/12/2026: đợt khảo sát và phản hồi khảo sát bộ tiêu chí (criteriaSurvey.ts). Tùy chọn để dữ liệu cũ đọc được. */
  surveyCampaigns?: SurveyCampaign[];
  experienceResponses?: import("./experienceSurvey").Experience[];
  surveyResponses?: SurveyResponse[];
  counters: { image: number; patient: number };
}

/** 09/12/2026: bản nháp luồng gán nhãn ảnh đã có. state là trạng thái các bước (JSON), chỉ màn gán nhãn đọc. */
export interface LabelEditDraft { imageId: string; by: string; at: string; step: string; state: string }
