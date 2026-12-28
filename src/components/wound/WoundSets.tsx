import { router } from 'expo-router';

import { BottomActionBar, Button } from '@/components/base/ui';
import {
  captureDraftVisit,
  isHistoricalSource,
  activeAssessment,
  markSourceProblem,
  setOf,
} from '@/lib/capture/captureSet';
import { draftsOf } from '@/lib/assessment/evaluationDraft';
import { evaluationsOf } from '@/lib/assessment/evaluationView';
import { useStore } from '@/lib/store';
import type { AppData, Wound } from '@/lib/types';
import { visitPhoto, type Visit } from '@/lib/wound/visits';

/** Ảnh nguồn, bộ ảnh, phiếu hiện hành và phiếu nháp của một lần khám. Danh sách lần khám và màn một lần khám dùng chung. */
export function visitRecords(data: AppData, meId: string | undefined, w: Wound, visit?: Visit) {
  const rep = visit && visitPhoto(visit, data.images);
  const set = setOf(data, rep?.captureSetId);
  const evaluation = set
    ? activeAssessment(data, set)
    : evaluationsOf(data, w.id).find((e) => visit?.evaluationIds.includes(e.id) && !e.criteria?.captureSetId);
  const draft = draftsOf(data, w.id, meId).find(
    (d) =>
      !isHistoricalSource(data, d) &&
      (set
        ? d.captureSetId === set.id || (!!d.imageId && set.imageIds.includes(d.imageId))
        : rep
          ? d.imageId === rep.id || (!d.imageId && d.visitId === visit?.key)
          : !d.imageId && (!d.visitId || d.visitId === visit?.key)),
  );
  return { rep, set, evaluation, draft };
}

/** Cùng nguồn ảnh và cùng phiếu hiện hành, kể cả khi người xem đổi góc chụp. */
export function useVisitWork(w: Wound, visit?: Visit, explicitVisit = false) {
  const { data, me } = useStore();
  const { rep, set, evaluation, draft } = visitRecords(data, me?.id, w, visit);
  // Nháp chụp ở lượt khác không được thay nút tiếp tục của lượt đang chọn.
  const capture = data.captureDrafts
    ?.filter(
      (d) =>
        d.by === me?.id &&
        d.woundId === w.id &&
        d.shots.length &&
        (!explicitVisit || captureDraftVisit(d) === visit?.key),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const marking = rep && data.labelDrafts?.some((d) => d.by === me?.id && d.imageId === rep.id);
  const marked = !!(
    rep?.frameFit ||
    rep?.label?.outline?.length ||
    rep?.tissue?.regions.length ||
    visit?.areaCm2 != null
  );
  const mark = () =>
    rep && router.push({ pathname: '/guided-capture', params: { woundId: w.id, anh: rep.id, tu: 'ho-so' } });
  const assess = () =>
    router.push({
      pathname: '/evaluate/[woundId]',
      params: {
        woundId: w.id,
        ...(rep ? { imageId: rep.id } : {}),
        ...(rep?.visitId ? { visitId: rep.visitId } : {}),
        ...(draft ? { nhap: draft.id } : {}),
      },
    });
  const start = () => router.push({ pathname: '/guided-capture', params: { woundId: w.id, tu: 'ho-so' } });
  const resume = () => capture && router.push({ pathname: '/guided-capture', params: capture.params });
  const blocked = rep ? markSourceProblem(data, rep.id) : null;
  return { rep, set, evaluation, draft, capture, marking, marked, mark, assess, start, resume, blocked };
}

/** Nút chính theo việc còn thiếu. `withCapture`: thêm nút phụ "Chụp" khi nút chính không phải là chụp. */
export function visitFooter(work: ReturnType<typeof useVisitWork>, canEdit: boolean, withCapture = false) {
  const { evaluation, set, rep, draft, capture, marking, marked } = work;
  const action =
    !canEdit || set?.needsReconfirm || work.blocked
      ? null
      : capture
        ? { label: 'Làm tiếp lần khám', onPress: work.resume }
        : draft
          ? { label: 'Điền tiếp phiếu', onPress: work.assess }
          : marking
            ? { label: 'Tiếp tục gán nhãn', onPress: work.mark }
            : evaluation
              ? { label: 'Chụp lần khám mới', onPress: work.start }
              : !rep
                ? { label: 'Chụp lần khám mới', onPress: work.start }
                : !marked
                  ? { label: 'Gán nhãn', onPress: work.mark, open: true }
                  : { label: 'Điền phiếu', onPress: work.assess, open: true };
  if (!action) return null;
  const main = (
    <Button
      label={action.label}
      icon={action.onPress === work.start ? 'camera-outline' : undefined}
      onPress={action.onPress}
    />
  );
  return withCapture && action.open ? (
    <BottomActionBar>
      <Button variant="secondary" label="Chụp" accessibilityLabel="Chụp lần khám mới" onPress={work.start} />
      {main}
    </BottomActionBar>
  ) : (
    main
  );
}
