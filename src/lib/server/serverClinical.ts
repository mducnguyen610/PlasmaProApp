/**
 * Ảnh, phiếu đánh giá, phác đồ, thiết bị của hồ sơ máy chủ.
 * Đọc: dựng đúng kiểu dữ liệu ứng dụng. Ghi: chạy cùng hàm nghiệp vụ với dữ liệu trên máy trên bản trong bộ nhớ,
 * rồi gửi bản ghi mới lên máy chủ. Máy chủ giữ nguyên nội dung ứng dụng (marks, content, extra) để đọc lại không mất trường.
 * Chạy được bằng node để kiểm thử.
 */
import { applyShareEvaluation, type EvaluationShare } from '../assessment/shareEvaluation.ts';
import { capabilitiesFor, SIM_MODEL } from '../device/capabilities.ts';
import { applyCompletedCapture, applyPhotosOnly, captureSaveIds, withoutHalfSaved } from '../capture/captureAssessment.ts';
import { applyFinalizeCriteria } from '../assessment/criteriaAssessment.ts';
import { planDraftOf } from '../plan/planCard.ts';
import { applySavePlan, type PlanInput } from '../plan/planSave.ts';
import { annotationFor, annotationProblem } from './labelSync.ts';
import { NO_IMAGE } from '../capture/draftSync.ts';
import {
  applyClinicalForm,
  latestForm,
  QUESTION_VERSION,
  type Answers,
  type ClinicalForm,
  type FormTarget,
} from '../assessment/clinicalQuestions.ts';
import { vnTimestamp, type CaptureRecordInput } from '../capture/captureRecord.ts';
import type { DraftRef } from '../capture/captureAssessment';
import type { createServerWorkspace, LocalDrafts } from './serverWorkspace';
import type {
  Account,
  AppData,
  CaptureSet,
  Device,
  DeviceLifecycle,
  DeviceLinkLog,
  DeviceSession,
  Evaluation,
  EvaluationRevision,
  HeldChange,
  SessionNote,
  SymptomReport,
  TreatmentPlan,
  VisitRecord,
  WoundImage,
} from '../types';

type Row = Record<string, any>;
/** Phần của GET /patients/mine ngoài hồ sơ và vết thương. */
export interface ServerChildren {
  visits?: Row[];
  captureSets?: Row[];
  images?: Row[];
  evaluations?: Row[];
  evaluationRevisions?: Row[];
  plans?: Row[];
  sessions?: Row[];
  sessionNotes?: Row[];
  clinicalForms?: Row[];
  deviceLinks?: Row[];
  reports?: Row[];
  heldChanges?: Row[];
}
export interface ServerDevice {
  id: string;
  code: string;
  serial: string;
  model: string;
  lifecycle: DeviceLifecycle;
  patientId: string | null;
  assignedAt: string | null;
}

const EXT: Record<string, WoundImage['ext']> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
};
const compact = (row: Row) =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined)) as Row;
const vnDay = (iso: string) => new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 10);

function toImage(row: Row, files: Record<string, string>, thumbs: Record<string, string>, code: string): WoundImage {
  const marks = (row.marks ?? {}) as Row;
  const { set: _set, ...own } = marks;
  const day = vnDay(row.capturedAt ?? row.uploadedAt);
  return {
    filename: `${code}_${String(row.id).slice(-6)}.${EXT[row.mime]}`,
    captureDate: day,
    areaCm2: null,
    status: 'unlabeled',
    history: [],
    ...own,
    id: row.id,
    woundId: row.woundId,
    patientId: row.patientId,
    uri: files[row.id] ?? NO_IMAGE,
    ext: EXT[row.mime],
    source: row.source,
    uploadDate: vnDay(row.uploadedAt),
    uploadedBy: row.uploadedBy,
    ...compact({
      capturedAt: row.capturedAt,
      visitId: row.visitId,
      capture: row.capture,
      captureSetId: row.captureSetId,
      setSeq: row.setSeq,
      thumbUri: thumbs[row.id] ?? NO_IMAGE,
      setRole: row.captureSetId ? (row.representative ? 'representative' : 'supporting') : null,
      sharedWithPatientAt: row.sharedAt,
      research: row.research,
    }),
  } as WoundImage;
}

function toEvaluation(row: Row): Evaluation {
  const content = row.content as Row;
  return {
    date: vnDay(row.evaluatedAt),
    characteristics: '',
    symptoms: '',
    symptomSource: '',
    instructions: '',
    ...content,
    id: row.id,
    woundId: row.woundId,
    patientId: row.patientId,
    doctorId: row.doctorId,
    evaluatedAt: content.evaluatedAt ?? row.evaluatedAt,
    areaCm2: row.areaCm2,
    trend: row.trend,
    visibleToPatient: row.visibleToPatient,
    revision: row.revision,
    ...compact({ imageId: row.imageId, visitId: row.visitId, severity: row.severity, nextReview: row.nextReview }),
  } as Evaluation;
}

/** So nội dung, không xét thứ tự trường (jsonb đổi thứ tự), thời điểm ghi, và mã khung hình tạm (sinh lại mỗi lần mở nháp). */
const contentKey = (value: unknown): string =>
  JSON.stringify(value, (key, v) => {
    if (key === 'selectedFrameId') return undefined;
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return undefined;
    return v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v;
  });

/** Trường của biểu mẫu phác đồ máy chủ không có cột riêng. */
const EXTRA = [
  'targetEnergyWh',
  'reviewSchedule',
  'timeWindow',
  'secondsPerCm2',
  'areaAtStart',
  'reviewAtDay',
  'confirmed',
  'basisImageId',
  'suggestedBasisImageId',
  'checks',
  'checksFrom',
] as const;

function toPlan(row: Row): TreatmentPlan {
  const { extra, planKey, createdBy, createdAt, patientAckAt, supersededBy, title, endedAt, ...rest } = row;
  return {
    targetEnergyWh: null,
    reviewSchedule: '',
    confirmed: true,
    ...(extra ?? {}),
    ...rest,
    ...(rest.extensions?.length ? {} : { extensions: undefined }),
    protocolId: planKey,
    editedBy: createdBy,
    editedAt: createdAt,
    ...compact({
      patientAckAt,
      supersededBy,
      title,
      endedAt,
      endReason: rest.status === 'ended' && !supersededBy ? 'stopped' : null,
    }),
  } as TreatmentPlan;
}

export function toClinical(
  records: (ServerChildren & { id: string; code: string })[],
  devices: ServerDevice[],
  files: Record<string, string>,
  thumbs: Record<string, string> = {},
) {
  const all = <K extends keyof ServerChildren>(key: K) => records.flatMap((r) => r[key] ?? []);
  const images = records.flatMap((r) => (r.images ?? []).map((i) => toImage(i, files, thumbs, r.code)));
  const evaluations = all('evaluations').map(toEvaluation);
  const plans = all('plans').map(toPlan);
  // Dựng lại mỗi khi một lượt ảnh tải xong, nên tra theo mã, không dò cả danh sách cho từng dòng.
  const inSet = new Map<string, WoundImage[]>();
  for (const i of images) if (i.captureSetId) inSet.set(i.captureSetId, [...(inSet.get(i.captureSetId) ?? []), i]);
  const rawImage = new Map(all('images').map((i) => [i.id, i]));
  const ofSet = new Map(
    all('evaluations')
      .filter((e) => e.captureSetId)
      .reverse()
      .map((e) => [e.captureSetId, e]),
  );
  const planOf = new Map(plans.map((p) => [p.id, p]));
  const lastSync = new Map<string, string>();
  for (const s of all('sessions')) {
    const at = s.receivedAt ?? s.endedAt ?? s.startedAt;
    if (at > (lastSync.get(s.deviceId) ?? '')) lastSync.set(s.deviceId, at);
  }
  const captureSets: CaptureSet[] = all('captureSets').map((s) => {
    const own = (inSet.get(s.id) ?? []).sort((a, b) => a.setSeq! - b.setSeq!);
    const saved = (rawImage.get(s.representativeImageId)?.marks?.set ?? {}) as Partial<CaptureSet>;
    const assessment = ofSet.get(s.id);
    return {
      ...saved,
      id: s.id,
      patientId: s.patientId,
      woundId: s.woundId,
      doctorId: s.doctorId,
      representativeImageId: s.representativeImageId,
      imageIds: own.map((i) => i.id),
      status: s.status,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      ...compact({ visitId: s.visitId, capturedAt: s.capturedAt, assessmentId: assessment?.id }),
    } as CaptureSet;
  });
  const holders = new Map(devices.filter((d) => d.patientId).map((d) => [d.patientId!, d.id]));
  const byDeviceSession = new Map(all('sessions').map((s) => [s.id, s.deviceSessionId as string]));
  return {
    images,
    evaluations,
    plans,
    captureSets,
    holders,
    deviceLinks: all('deviceLinks').map((l) => {
      const plan = planOf.get(l.planId);
      return compact({
        id: l.id,
        deviceId: l.deviceId,
        patientId: l.patientId,
        planId: l.planId,
        planVersion: plan?.version,
        woundId: plan?.woundId,
        protocolId: plan?.protocolId,
        at: new Date(l.at).toISOString(),
        by: l.accountId,
        transport: l.transport,
        result: l.result,
        attempts: l.attempts,
        code: l.code,
      }) as unknown as DeviceLinkLog;
    }),
    // Phiên trên màn hình mang mã do máy phát sinh, bản ghi của máy chủ trỏ tới khóa của phiên.
    clinicalForms: all('clinicalForms').map(
      (f) => compact({ ...f, sessionId: f.sessionId && byDeviceSession.get(f.sessionId) }) as ClinicalForm,
    ),
    visits: all('visits') as VisitRecord[],
    reports: all('reports').map(
      (r) =>
        compact({
          id: r.id,
          patientId: r.patientId,
          date: vnTimestamp(Date.parse(r.createdAt)),
          kind: r.kind,
          content: r.content,
          painLevel: r.painLevel,
          occurredAt: r.occurredAt,
          recordedAt: r.recordedAt,
          clockSkewSec: r.clockSkewSec,
          woundId: r.woundId,
          deviceId: r.deviceId,
          handled: !!r.handledAt,
          planId: r.planId,
          protocolId: r.planKey,
          outcome: r.outcome,
        }) as SymptomReport,
    ),
    heldChanges: all('heldChanges') as HeldChange[],
    evaluationRevisions: all('evaluationRevisions').map((r): EvaluationRevision => ({
      ...toEvaluation({
        ...((r.data as Row).content && r.data),
        id: r.evaluationId,
        patientId: r.patientId,
        woundId: r.data.wound_id,
        doctorId: r.data.doctor_id,
        evaluatedAt: r.data.evaluated_at,
        areaCm2: r.data.area_cm2 === null ? null : Number(r.data.area_cm2),
        trend: r.data.trend,
        visibleToPatient: r.data.visible_to_patient,
        revision: r.revision,
        imageId: r.data.image_id,
        content: r.data.content,
      }),
      revisionId: `${r.evaluationId}@${r.revision}`,
      supersededAt: r.supersededAt,
      supersededBy: r.supersededBy,
    })),
    devices: devices.map((d): Device => ({
      id: d.id,
      code: d.code,
      model: capabilitiesFor(d.model) ? d.model : SIM_MODEL,
      online: false,
      lastSync: lastSync.get(d.id) ?? null,
      firmware: 'Chưa có',
      power: 'off',
      simulated: true,
      lifecycle: d.lifecycle,
      ...compact({ patientId: d.patientId, assignedAt: d.assignedAt }),
    })),
    sessions: all('sessions').map((s): DeviceSession => {
      const plan = planOf.get(s.planId);
      return {
        sessionId: s.deviceSessionId,
        deviceId: s.deviceId,
        start: s.startedAt,
        durationMin: s.durationSec / 60,
        energyWh: s.energyWh,
        status: s.status,
        source: s.source,
        patientId: s.patientId,
        syncedAt: s.receivedAt,
        ...compact({
          woundId: s.woundId,
          planId: s.planId,
          planVersion: plan?.version,
          protocolId: plan?.protocolId,
          endedAt: s.endedAt,
          endState: s.endState,
          stopCause: s.stopCause,
        }),
      } as DeviceSession;
    }),
    sessionNotes: all('sessionNotes').map(
      (n) =>
        compact({
          ...n,
          patientId: null,
          updatedAt: null,
          at: n.updatedAt,
          sessionId: byDeviceSession.get(n.sessionId),
        }) as unknown as SessionNote,
    ),
  };
}

export interface ClinicalDeps {
  workspace: ReturnType<typeof createServerWorkspace>;
  /** Dữ liệu đang hiện trên màn (toAppData). */
  data: () => AppData;
  actorId: () => string;
  newId: () => string;
  /** Tệp ảnh đang ở bộ nhớ hoặc trên máy → Blob để gửi. */
  readFile: (uri: string) => Promise<Blob>;
  now: () => string;
  today: () => string;
}

export function serverClinical({ workspace, data, actorId, newId, readFile, now, today }: ClinicalDeps) {
  const actor = (): Account | null => data().accounts.find((a) => a.id === actorId()) ?? null;
  const evaluationBody = (ev: Evaluation) => ({
    content: ev,
    areaCm2: ev.areaCm2,
    trend: ev.trend,
    severity: ev.severity,
    nextReview: ev.nextReview,
    visibleToPatient: ev.visibleToPatient,
  });
  const createEvaluation = (
    request: (path: string, method?: string, body?: unknown) => Promise<any>,
    ev: Evaluation,
    captureSetId?: string | null,
    draft: object = {},
  ) =>
    request(`/wounds/${ev.woundId}/evaluations`, 'POST', {
      ...evaluationBody(ev),
      id: ev.id,
      captureSetId: captureSetId ?? undefined,
      imageId: ev.imageId,
      evaluatedAt: ev.evaluatedAt ?? now(),
      formKind: 'criteria',
      catalogVersion: String(ev.criteria?.catalogVersion ?? 1),
      ...draft,
    });
  /**
   * Mã của một lần lưu bộ ảnh, suy ra từ mã nháp: gửi lại sau khi đứt mạng, đóng mở ứng dụng hoặc từ máy khác
   * đều dùng cùng mã, không tạo vết, bộ ảnh, phiếu thứ hai.
   */
  const captures = new Map<string, string>();
  const captureIds = (draftId: string) => {
    const own = captureSaveIds(draftId);
    if (own) return own;
    if (!captures.has(draftId)) captures.set(draftId, newId());
    return captureSaveIds(captures.get(draftId)!)!;
  };
  /**
   * Chốt cuối cho thao tác sửa nội dung cũ. Gửi lại từ bản gọn sẽ xóa viền, vùng mô, nội dung phiếu, nên hồ sơ phải đã tải đủ trước lúc bác sĩ xem và sửa.
   * Không tự tải rồi ghi luôn: máy khác có thể vừa sửa phần bác sĩ chưa nhìn thấy.
   */
  const assertFull = async (patientId?: string) => {
    if (!workspace.state()?.records.find((r) => r.id === patientId)?.summary) return;
    await workspace.openRecord(patientId!);
    throw new Error('Hồ sơ vừa được tải đủ. Xem lại rồi lưu.');
  };
  const holderOf = (deviceId: string) => data().devices.find((d) => d.id === deviceId)?.patientId;
  const latestPlan = (protocolId: string) =>
    data()
      .plans.filter((p) => p.protocolId === protocolId)
      .sort((a, b) => b.version - a.version)[0];

  return {
    async finalizeCriteria(draftId: string) {
      await assertFull(data().evaluationDrafts?.find((d) => d.id === draftId)?.patientId);
      const r = applyFinalizeCriteria(data(), draftId, { actor: actor(), now: now(), today: today() });
      const ev = r.data.evaluations.find((e: Evaluation) => e.id === r.evaluationId)!;
      const drop = (drafts: LocalDrafts) => ({
        evaluationDrafts: drafts.evaluationDrafts?.filter((x) => x.id !== draftId),
      });
      if (r.duplicate) workspace.editDrafts(drop);
      else {
        await workspace.send(
          async ({ request }) => {
            const old = data().evaluations.find((e) => e.id === ev.id);
            const draft = workspace.draftRef('evaluation', draftId);
            if (old)
              await request(`/evaluations/${ev.id}`, 'PATCH', {
                ...evaluationBody(ev),
                revision: old.revision,
                ...draft,
              });
            else await createEvaluation(request, ev, ev.criteria?.captureSetId, draft);
          },
          drop,
          ev.patientId,
        );
      }
      return { evaluationId: r.evaluationId, duplicate: r.duplicate };
    },

    async saveCaptureRecord(input: CaptureRecordInput, ref: DraftRef, photosOnly = false) {
      if (!input.set) throw new Error(photosOnly ? 'Cần đủ bộ ảnh.' : 'Cần đánh giá trên bộ ảnh đại diện.');
      if (input.patient.kind !== 'existing')
        throw new Error('Tạo hồ sơ trên máy chủ trước, rồi chụp ảnh cho hồ sơ đó.');
      if ([input.photo, ...input.set.supporting.map((s) => s.photo)].some((p) => p.uri === NO_IMAGE))
        throw new Error('Ảnh của nháp chưa tải xong. Kiểm tra mạng rồi mở lại nháp.');
      // Kiểm tra bộ ảnh, vết và lần khám trước cần hồ sơ đầy đủ, không tính trên bản gọn của danh sách.
      await workspace.openRecord(input.patient.id);
      const ids = captureIds(ref.id);
      const set = {
        ...input.set,
        id: ids.setId,
        supporting: input.set.supporting.map((s, i) => ({ ...s, id: ids.imageIds[i + 1] })),
      };
      // Lần trước máy chủ đã nhận bộ ảnh nhưng chưa nhận phiếu: tính lại như chưa lưu, các bước đã xong gửi lại cùng mã nên không tạo thêm.
      const all = data();
      const before = withoutHalfSaved(all, ids);
      const half = before !== all;
      const r = (photosOnly ? applyPhotosOnly : applyCompletedCapture)(
        before,
        { ...input, set },
        {
          actor: actor(),
          now: now(),
          today: today(),
          ids: {
            patientId: newId(),
            researchCode: '',
            woundId: ids.woundId,
            imageId: ids.imageIds[0],
            evaluationId: ids.evaluationId,
            visitId: ids.visitId,
          },
        },
        ref,
      );
      const out = {
        patientId: r.patientId,
        woundId: r.woundId,
        imageId: r.imageId,
        evaluationId: r.evaluationId,
        duplicate: r.duplicate,
        ...(r.duplicate ? {} : { captureSetId: ids.setId }),
      };
      const drop = (drafts: LocalDrafts) => ({ captureDrafts: drafts.captureDrafts?.filter((x) => x.id !== ref.id) });
      // Không có phiếu để máy chủ đóng nháp kèm theo nên đóng riêng. Ảnh đã vào hồ sơ, đóng lỗi thì chỉ bỏ nháp trên máy này.
      const closeDraft = () => workspace.dropDraft('capture', ref.id).catch(() => workspace.editDrafts(drop));
      if (r.duplicate) {
        if (photosOnly) await closeDraft();
        else workspace.editDrafts(drop);
        return out;
      }
      const captureSet = r.data.captureSets!.find((s: CaptureSet) => s.id === ids.setId)!;
      const images = captureSet.imageIds.map((id: string) => r.data.images.find((i: WoundImage) => i.id === id)!);
      const evaluation = photosOnly ? null : r.data.evaluations.find((e: Evaluation) => e.id === r.evaluationId)!;
      const wound = r.data.wounds.find((w) => w.id === r.woundId)!;
      const toMeta = (image: WoundImage) => {
        const {
          id: _id,
          patientId: _p,
          woundId: _w,
          imageIds: _i,
          representativeImageId: _r,
          status: _s,
          createdAt: _c,
          updatedAt: _u,
          visitId: _v,
          capturedAt: _t,
          assessmentId: _a,
          doctorId: _d,
          ...set
        } = captureSet;
        const {
          uri: _uri,
          thumbUri: _thumb,
          research: _research,
          capture,
          id,
          patientId: _pid,
          woundId: _wid,
          source: _src,
          capturedAt: at,
          captureSetId: _cs,
          setSeq: _seq,
          setRole: _role,
          visitId: _iv,
          ...marks
        } = image;
        return {
          id,
          width: capture!.width,
          height: capture!.height,
          capturedAt: at,
          capture,
          marks: id === captureSet.representativeImageId ? { ...marks, set } : marks,
        };
      };
      if (half) {
        const stored = workspace.state()!.records.flatMap((x) => x.images ?? []);
        const unchanged = images.map(toMeta).every(({ id, capture, marks }) => {
          const old = stored.find((x) => x.id === id);
          return old && contentKey([old.capture, old.marks]) === contentKey([capture, marks]);
        });
        if (!unchanged)
          throw new Error(
            'Máy chủ đã nhận bộ ảnh này ở lần lưu trước, còn ảnh hoặc dấu đo đã đổi sau lần đó. Mở bộ ảnh trong hồ sơ để đánh giá, rồi bỏ nháp này.',
          );
      }
      // Đọc tệp bên trong thao tác: phiên đóng trong lúc đọc thì không gửi bằng phiên khác.
      await workspace.send(
        async ({ request }) => {
          const blobs = await Promise.all(images.map((i: WoundImage) => readFile(i.uri!)));
          if (!before.wounds.some((w) => w.id === wound.id)) {
            await request(`/patients/${wound.patientId}/wounds`, 'POST', {
              id: wound.id,
              location: wound.location,
              locationCode: wound.locationCode,
              ...(wound.cause ? { cause: { group: wound.cause.group, subtype: wound.cause.subtype } } : {}),
              ...(wound.onsetDate ? { onsetDate: wound.onsetDate } : wound.onsetUnknown ? { onsetUnknown: true } : {}),
            });
          }
          const form = new FormData();
          const { visitId, capturedAt } = captureSet;
          form.append(
            'meta',
            JSON.stringify({
              id: captureSet.id,
              visitId,
              capturedAt: capturedAt ?? now(),
              representative: images.findIndex((i: WoundImage) => i.id === captureSet.representativeImageId) + 1,
              images: images.map((image: WoundImage) => {
                // Nhãn quá giới hạn của máy chủ thì chỉ lưu cùng ảnh, không chặn việc lưu bộ ảnh vừa chụp.
                const annotation =
                  image.label && !annotationProblem(image.label) ? annotationFor(undefined, image.label, 0) : null;
                return {
                  ...toMeta(image),
                  ...(annotation && image.id === captureSet.representativeImageId ? { annotation } : {}),
                };
              }),
            }),
          );
          blobs.forEach((blob, i) => form.append('files', blob, `anh${i + 1}.${images[i].ext}`));
          await request(`/wounds/${wound.id}/capture-sets`, 'POST', form);
          if (evaluation)
            await createEvaluation(request, evaluation, captureSet.id, workspace.draftRef('capture', ref.id));
        },
        evaluation ? drop : undefined,
        r.patientId,
      );
      if (photosOnly) {
        const form = r.data.evaluationDrafts?.find((x) => x.captureSetId === ids.setId);
        if (form)
          workspace.editDrafts((drafts) => ({
            evaluationDrafts: [...(drafts.evaluationDrafts ?? []).filter((x) => x.id !== form.id), form],
          }));
        await closeDraft();
      }
      return out;
    },

    /** Bản cũ giữ nguyên, mỗi lần lưu thêm một bản ghi. Máy khác vừa lưu bản mới hơn thì máy chủ trả 409. */
    async saveClinicalForm(input: FormTarget & { answers: Answers }) {
      await assertFull(input.patientId);
      const next = applyClinicalForm(data(), input, { actor: actor(), id: '', now: now(), today: today() });
      const { answers } = next.clinicalForms!.at(-1)!;
      const session = input.sessionId
        ? workspace
            .state()!
            .records.flatMap((r) => r.sessions ?? [])
            .find((s) => s.deviceSessionId === input.sessionId && s.patientId === input.patientId)
        : undefined;
      await workspace.send(
        ({ create }) =>
          create(`/patients/${input.patientId}/clinical-forms`, {
            kind: input.kind,
            woundId: input.woundId,
            sessionId: session?.id,
            version: QUESTION_VERSION,
            answers,
            basedOn: latestForm(data(), input)?.id,
          }),
        undefined,
        input.patientId,
      );
    },

    async savePlan(input: PlanInput) {
      const ids = { planId: newId(), freshProtocol: newId() };
      // Cùng điều kiện với dữ liệu trên máy (ảnh căn cứ, mức năng lượng, ngày áp dụng).
      await workspace.openRecord(input.patientId);
      const next = applySavePlan(data(), input, { ...ids, by: actorId(), now: now(), today: today() });
      const plan = next.plans.find((p: TreatmentPlan) => p.id === ids.planId)!;
      const versions = data().plans.filter((p) => p.protocolId === plan.protocolId);
      // Chỉ phác đồ mới có nháp. Sửa phiên bản không đụng nháp của vết.
      const draft = versions.length ? undefined : planDraftOf(data(), plan.woundId!, actorId());
      await workspace.send(
        ({ create }) =>
          create('/plans', {
            woundId: plan.woundId,
            ...(versions.length
              ? { planKey: plan.protocolId, baseVersion: Math.max(...versions.map((p) => p.version)) }
              : {}),
            title: plan.title,
            startDate: plan.startDate,
            endDate: plan.endDate,
            effectiveFrom: plan.effectiveFrom,
            sessionsPerDay: plan.sessionsPerDay ?? undefined,
            minIntervalMin: plan.minIntervalMin ?? undefined,
            durationSec: plan.durationSec ?? undefined,
            doseLevel: plan.doseLevel ?? undefined,
            treatmentMode: plan.treatmentMode ?? undefined,
            phases: plan.phases,
            notes: plan.notes,
            reason: plan.reason,
            extra: Object.fromEntries(EXTRA.map((k) => [k, plan[k]])),
            ...workspace.draftRef('plan', draft?.id),
          }),
        (drafts) => (draft ? { planDrafts: drafts.planDrafts?.filter((x) => x.id !== draft.id) } : {}),
        plan.patientId,
      );
    },
    async setPlanPaused(planId: string, paused: boolean, reason: string) {
      await workspace.send(
        ({ request }) => request(`/plans/${planId}`, 'PATCH', { action: paused ? 'pause' : 'resume', reason }),
        undefined,
        data().plans.find((p) => p.id === planId)?.patientId,
      );
    },
    async extendPlan(protocolId: string, toEnd: string, reason: string) {
      const open = data()
        .plans.filter((p) => p.protocolId === protocolId)
        .sort((a, b) => b.version - a.version);
      const plan = open.find((p) => p.status === 'active' || p.status === 'paused') ?? open[0];
      if (!plan) throw new Error('Không tìm thấy phác đồ.');
      await workspace.send(
        ({ request }) => request(`/plans/${plan.id}`, 'PATCH', { action: 'extend', toEnd, reason }),
        undefined,
        plan.patientId,
      );
    },
    async deletePlan(protocolId: string, reason: string) {
      const plan = latestPlan(protocolId);
      if (!plan) throw new Error('Không tìm thấy phác đồ.');
      await workspace.send(
        ({ request }) => request(`/plans/${plan.id}`, 'PATCH', { action: 'delete', reason }),
        undefined,
        plan.patientId,
      );
    },
    async endPlan(protocolId: string, reason: string) {
      const plan = latestPlan(protocolId);
      if (!plan) throw new Error('Không tìm thấy phác đồ.');
      await workspace.send(
        ({ request }) => request(`/plans/${plan.id}`, 'PATCH', { action: 'end', reason }),
        undefined,
        plan.patientId,
      );
    },

    async assignDevice(deviceId: string, patientId: string | null) {
      await workspace.send(
        ({ request }) =>
          patientId
            ? request(`/devices/${deviceId}/assign`, 'POST', { patientId })
            : request(`/devices/${deviceId}/return`, 'POST'),
        undefined,
        patientId ?? holderOf(deviceId),
      );
    },
    async setLifecycle(deviceId: string, next: DeviceLifecycle) {
      const current = data().devices.find((d) => d.id === deviceId)?.lifecycle;
      await workspace.send(
        async ({ request }) => {
          if (next === 'returned') return request(`/devices/${deviceId}/return`, 'POST');
          // Ứng dụng gộp "Đã khử khuẩn" và "Sẵn sàng" thành một nút; máy chủ ghi đủ hai bước.
          if (current === 'returned')
            await request(`/devices/${deviceId}/lifecycle`, 'PATCH', { lifecycle: 'disinfected' });
          return request(`/devices/${deviceId}/lifecycle`, 'PATCH', { lifecycle: 'ready' });
        },
        undefined,
        holderOf(deviceId),
      );
    },

    /** Đổi phần gán trên một ảnh đã lưu (nhãn). Người khác đã sửa thì máy chủ trả 409 và ứng dụng tải lại. */
    async updateImage(imageId: string, change: (image: WoundImage) => WoundImage) {
      await assertFull(data().images.find((i) => i.id === imageId)?.patientId);
      const image = data().images.find((i) => i.id === imageId);
      if (!image) throw new Error('Không tìm thấy ảnh.');
      // "Đã xác nhận" còn lại từ bản cũ mà máy chủ không có bản xác nhận: bác sĩ bấm lại thì tính là xác nhận mới.
      let next = change(image);
      if (next === image && image.label?.confirmedAt && image.research?.blockers.includes('label_unsynced')) {
        const { confirmedAt: _at, confirmedBy: _by, ...label } = image.label;
        const open = { ...image, label };
        next = change(open);
        if (next === open) return;
      }
      if (next === image) return;
      const row = workspace
        .state()!
        .records.flatMap((r) => r.images ?? [])
        .find((i) => i.id === imageId)!;
      const own = {
        ...(row.marks as Row),
        filename: next.filename,
        captureDate: next.captureDate,
        areaCm2: next.areaCm2,
        status: next.status,
        history: next.history,
        label: next.label,
        labelHistory: next.labelHistory,
      };
      const annotation = annotationFor(image.label, next.label, image.research?.version ?? 0);
      await workspace.send(
        ({ request }) =>
          request(`/images/${imageId}/marks`, 'PATCH', {
            version: row.version,
            marks: own,
            ...(annotation ? { annotation } : {}),
          }),
        undefined,
        image.patientId,
      );
    },

    async shareEvaluation(evaluationId: string, share: EvaluationShare) {
      await assertFull(data().evaluations.find((e) => e.id === evaluationId)?.patientId);
      const before = data();
      const old = before.evaluations.find((e) => e.id === evaluationId);
      const after = applyShareEvaluation(before, evaluationId, share, { by: actorId(), now: now() });
      const ev = after.evaluations.find((e) => e.id === evaluationId)!;
      const imageId = ev.criteria?.imageId ?? ev.imageId;
      const shown = (d: AppData) => !!d.images.find((i) => i.id === imageId)?.sharedWithPatientAt;
      await workspace.send(
        async ({ request }) => {
          await request(`/evaluations/${evaluationId}`, 'PATCH', { ...evaluationBody(ev), revision: old!.revision });
          if (shown(before) !== shown(after))
            await request(`/images/${imageId}/share`, 'PATCH', { shared: share.shared });
        },
        undefined,
        ev.patientId,
      );
    },

    async shareImage(imageId: string, shared: boolean) {
      await workspace.send(
        ({ request }) => request(`/images/${imageId}/share`, 'PATCH', { shared }),
        undefined,
        data().images.find((i) => i.id === imageId)?.patientId,
      );
    },

    async handleReport(reportId: string, outcome?: SymptomReport['outcome']) {
      const report = data().reports.find((r) => r.id === reportId);
      if (!report) throw new Error('Không tìm thấy báo cáo.');
      await workspace.send(
        ({ request }) => request(`/reports/${reportId}`, 'PATCH', { handled: true, outcome }),
        undefined,
        report.patientId,
      );
    },

    async resolveHeld(id: string, action: 'accept' | 'dismiss', note?: string) {
      const held = data().heldChanges?.find((h) => h.id === id);
      if (!held) throw new Error('Không tìm thấy bản ghi.');
      await workspace.send(
        ({ request }) => request(`/sync/held/${id}`, 'PATCH', { action, note }),
        undefined,
        held.patientId,
      );
    },
  };
}
