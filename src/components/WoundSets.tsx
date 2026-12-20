import { router } from 'expo-router';

import { Button, TextLink } from '@/components/ui';
import { captureDraftVisit, isHistoricalSource, activeAssessment, markSourceProblem, setOf } from '@/lib/captureSet';
import { draftsOf } from '@/lib/evaluationDraft';
import { evaluationsOf } from '@/lib/evaluationView';
import { useStore } from '@/lib/store';
import type { Wound } from '@/lib/types';
import { visitWoundImage } from '@/lib/captureRecord';
import { localDay } from '@/lib/course';
import { openVisit, visitPhoto, type Visit } from '@/lib/visits';

/** Hai tab dùng cùng nguồn ảnh và cùng phiếu hiện hành, kể cả khi người xem đổi góc chụp. */
export function useVisitWork(w: Wound, visit?: Visit, explicitVisit = false) {
  const { data, me } = useStore();
  const rep = visit && visitPhoto(visit, data.images);
  const set = setOf(data, rep?.captureSetId);
  const evaluation = set ? activeAssessment(data, set) : evaluationsOf(data, w.id).find(e =>
    visit?.evaluationIds.includes(e.id) && !e.criteria?.captureSetId);
  const draft = draftsOf(data, w.id, me?.id).find(d => !isHistoricalSource(data, d) && (set
    ? d.captureSetId === set.id || (!!d.imageId && set.imageIds.includes(d.imageId))
    : rep ? d.imageId === rep.id || (!d.imageId && d.visitId === visit?.key) : !d.imageId && (!d.visitId || d.visitId === visit?.key)));
  // Nháp chụp ở lượt khác không được thay nút tiếp tục của lượt đang chọn.
  const capture = data.captureDrafts?.filter(d => d.by === me?.id && d.woundId === w.id && d.shots.length &&
    (!explicitVisit || captureDraftVisit(d) === visit?.key))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const marking = rep && data.labelDrafts?.some(d => d.by === me?.id && d.imageId === rep.id);
  const marked = !!(rep?.frameFit || rep?.label?.outline?.length || rep?.tissue?.regions.length || visit?.areaCm2 != null);
  const mark = () => rep && router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: rep.id, tu: 'ho-so' } });
  const assess = () => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id,
    ...(rep ? { imageId: rep.id } : {}), ...(visit && !visit.inferred ? { visitId: visit.key } : {}),
    ...(draft ? { nhap: draft.id } : {}) } });
  const current = openVisit(data.visits ?? [], w.patientId, localDay());
  const reuse = !rep && current && !visitWoundImage(data.images, w.id, current.id);
  const start = () => router.push({ pathname: '/guided-capture', params: { woundId: w.id, ...(reuse ? { visitId: current.id } : { lanKham: 'moi' }), tu: 'ho-so' } });
  const resume = () => capture && router.push({ pathname: '/guided-capture', params: capture.params });
  const blocked = rep ? markSourceProblem(data, rep.id) : null;
  return { rep, set, evaluation, draft, capture, marking, marked, mark, assess, start, resume, blocked };
}

export function visitFooter(work: ReturnType<typeof useVisitWork>, canEdit: boolean, photo: boolean) {
  const { evaluation, set, rep, draft, capture, marking, marked } = work;
  const action = !canEdit || set?.needsReconfirm || work.blocked ? null
    : capture ? { label: 'Tiếp tục chụp', onPress: work.resume }
    : draft ? { label: 'Tiếp tục đánh giá', onPress: work.assess }
    : marking ? { label: 'Tiếp tục gán nhãn', onPress: work.mark }
    : evaluation ? { label: photo ? 'Chụp lần khám mới' : 'Tạo đánh giá lần khám mới', onPress: work.start }
    : !rep ? { label: photo ? 'Chụp ảnh' : 'Chụp ảnh và đánh giá', onPress: work.start }
    : photo && !marked ? { label: 'Gán nhãn', onPress: work.mark }
    : { label: photo ? 'Đánh giá vết thương' : 'Tạo phiếu đánh giá', onPress: work.assess };
  return action ? <Button label={action.label} onPress={action.onPress} /> : null;
}

export function VisitLink({ work: { evaluation, set } }: { work: ReturnType<typeof useVisitWork> }) {
  return evaluation ? <TextLink label={set?.needsReconfirm ? 'Xem phiếu trước khi đổi ảnh' : 'Xem phiếu đánh giá'}
    onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: evaluation.id } })} /> : null;
}
