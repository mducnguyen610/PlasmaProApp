import { isStampMethod, stampLabel, withAreaStatus } from '@/lib/wound/areaLabel';
import { methodOfArea } from '@/lib/wound/visits';
import { confirm, notify, success } from '@/lib/dialog';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AppIcon } from '@/components/base/AppIcon';
import { OutlineEditor } from '@/components/images/OutlineEditor';
import { Text } from '@/components/base/Text';
import {
  Button,
  Chip,
  Choices,
  Disclosure,
  Divider,
  Field,
  InfoRow,
  Muted,
  Notice,
  StepRow,
  TextLink,
} from '@/components/base/ui';
import { fmtDateTime } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import {
  defaultOutline,
  IMAGE_TYPE_LABEL,
  IMAGE_TYPES,
  LABEL_STATE,
  labelState,
  missingForConfirm,
  QUALITY_REASONS,
  simplifyOutline,
  suggestImageType,
  TRAIT_LEVEL_LABEL,
  TRAIT_LEVELS,
  TRAITS,
  type ImageLabel,
  type Point,
  type TraitKey,
  type TraitLevel,
} from '@/lib/images/imageLabel';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, WoundImage } from '@/lib/types';
import { REGION_CHOICES, TISSUE_COLOR, tissueState } from '@/lib/measure/tissueRegions';
import { features } from '@/lib/variant';
import { C, radius, size, space, T } from '@/theme';

type Draft = Omit<ImageLabel, 'confirmedAt' | 'confirmedBy' | 'updatedAt' | 'updatedBy'>;
const toDraft = (l: ImageLabel | undefined): Draft => {
  const { confirmedAt: _a, confirmedBy: _b, updatedAt: _c, updatedBy: _d, ...rest } = l ?? {};
  return { ...rest, traits: { ...rest.traits } };
};
const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

/** Logic chốt 25/11/2026 (mục 6, G4): 5 màn nối tiếp; phải xong bước trước mới sang bước sau; mọi bước có Lưu nháp. */
export const LABEL_STEPS = [
  'Loại ảnh',
  'Đường viền và diện tích',
  'Tính chất vết thương',
  'Chất lượng và độ tin cậy',
  'Xem lại nhãn',
];
/** Nhãn ngắn trên thanh bước để không vỡ chữ ở máy 320 px; tên đầy đủ vẫn là LABEL_STEPS. */
const LABEL_STEPS_SHORT = ['Loại', 'Vùng vết', 'Tính chất', 'Chất lượng', 'Xem lại'];
/** Bước đã xong của bản đang gán (0..3). Bước 4 là xem lại. */
export function labelStepDone(
  d: Pick<ImageLabel, 'imageType' | 'outline' | 'traits' | 'quality' | 'qualityReason' | 'confidence'>,
): boolean[] {
  return [
    !!d.imageType,
    (d.outline?.length ?? 0) >= 3,
    TRAITS.every((t) => !!d.traits?.[t.key]?.level),
    !!d.confidence && (d.quality === 'pass' || (d.quality === 'fail' && !!d.qualityReason)),
  ];
}
// Bước đang mở của từng ảnh, giữ khi màn chuyển sang chế độ đo diện tích rồi quay lại.
const lastStep = new Map<string, number>();

/** Việc còn thiếu của từng bước, hiện ngay trên nút khi nút còn khóa. */
const STEP_NEED = [
  'Chọn loại ảnh để tiếp tục.',
  'Khoanh đường viền vết để tiếp tục.',
  'Chọn mức cho đủ 5 tính chất để tiếp tục.',
  'Chọn mức tin cậy và chất lượng ảnh để tiếp tục.',
];
/** Nút của bước đang mở. Thẻ báo lên màn để đặt ở chân màn, nên nút luôn thấy được khi cuộn. */
export type LabelFooter = {
  first: boolean;
  last: boolean;
  label: string;
  disabled: boolean;
  reason?: string;
  loading: boolean;
  onNext: () => void;
  onBack: () => void;
};

/** Một nhóm ở bước xem lại, khớp với một bước gán: tên nhóm, nút Sửa, nội dung. */
function ReviewGroup({ title, onEdit, children }: { title: string; onEdit?: () => void; children: ReactNode }) {
  return (
    <View style={{ gap: space.xs, borderTopWidth: 1, borderTopColor: C.divider, paddingTop: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontSize: T.body, fontWeight: '700' }}>
          {title}
        </Text>
        {onEdit && <TextLink end label="Sửa" accessibilityLabel={`Sửa ${title.toLowerCase()}`} onPress={onEdit} />}
      </View>
      {children}
    </View>
  );
}

/** Gọi trước khi mở phần gán nhãn: vào bước còn thiếu; nhãn đã xác nhận thì sửa từ bước đầu. Chân màn đổi thì thẻ được gắn lại nên bước phải giữ ở lastStep. */
export function startLabeling(im: WoundImage) {
  const open = labelStepDone(toDraft(im.label)).findIndex((x) => !x);
  lastStep.set(im.id, im.label?.confirmedAt ? 0 : open < 0 ? 4 : open);
}

/** Tên nút gán nhãn ở chân màn Chi tiết ảnh, theo trạng thái nhãn đã lưu. */
export function labelActionText(im: WoundImage): string {
  const state = labelState(im);
  return im.label?.confirmedAt || state === 'rejected'
    ? 'Sửa nhãn'
    : state === 'unlabeled'
      ? 'Gán nhãn'
      : labelStepDone(toDraft(im.label)).every(Boolean)
        ? 'Xem lại nhãn'
        : 'Tiếp tục gán nhãn';
}

/**
 * Giai đoạn B (CN2, N3..N9, K1..K4, XN-08, XN-14, XN-15): gán nhãn theo ảnh.
 * Loại ảnh, vùng vết (kéo điểm viền AI hoặc viền mặc định), 5 tính chất có ghi chú, ghi chú chung, mức tin cậy, chất lượng.
 * "Lưu nhãn" lưu bản đang gán; "Xác nhận nhãn" chỉ bật khi đủ điều kiện. Sửa nhãn đã xác nhận đưa về Đang gán (store ghi lịch sử).
 * Bác sĩ khác xem nhãn, không sửa.
 */
export function ImageLabelCard({
  im,
  patient,
  canEdit,
  onDirty,
  onRetake,
  onEditArea,
  editing,
  onEditing,
  onStepChange,
  onFooter,
}: {
  onFooter: (footer: LabelFooter | null) => void;
  editing: boolean;
  onEditing: (open: boolean) => void;
  onStepChange: () => void;
  im: WoundImage;
  patient: Patient;
  canEdit: boolean;
  onDirty: (dirty: boolean) => void;
  onRetake: (reason: string) => void;
  /** Mở khối nhập diện tích của màn ảnh (bước 2). Bản nháp nhãn được lưu trước. */
  onEditArea?: () => void;
}) {
  const { data, saveImageLabel, confirmImageLabel } = useStore();
  const { account } = useLookups();
  const saved = toDraft(im.label);
  const [draft, setDraft] = useState<Draft>(saved);
  const [editingOutline, setEditingOutline] = useState(false);
  // FR17: hình trước khi mở công cụ chỉnh viền, để "Hủy" khôi phục đúng hình đó.
  const outlineBefore = useRef<{ outline?: Point[]; outlineSource?: ImageLabel['outlineSource'] } | null>(null);
  const busy = useRef(false);
  const [working, setWorking] = useState(false);
  const dirty = canEdit && editing && !same(draft, saved);
  const done = labelStepDone(draft);
  const firstOpen = done.findIndex((x) => !x);
  const [step, setStepState] = useState(() => Math.min(lastStep.get(im.id) ?? 4, firstOpen < 0 ? 4 : firstOpen));
  const setStep = (n: number) => {
    lastStep.set(im.id, n);
    setStepState(n);
    onStepChange();
  };
  // Bước được mở khi mọi bước trước đã xong.
  const reachable = (n: number) => done.slice(0, n).every(Boolean);
  // Nhãn đã xác nhận mở ở dạng tóm tắt chỉ đọc; bấm "Sửa nhãn" mới hiện các bước gán.
  // Hành vi lưu và quy tắc "sửa nhãn đã xác nhận đưa về Đang gán" giữ nguyên (store).
  const editable = canEdit && im.status !== 'excluded' && editing;
  const close = () => {
    setDraft(saved);
    setEditingOutline(false);
    outlineBefore.current = null;
    onEditing(false);
    onStepChange();
  };
  const closeEditor = () =>
    dirty
      ? confirm(
          'Bỏ thay đổi nhãn?',
          'Các thay đổi chưa lưu sẽ mất. Nhãn đã lưu được giữ nguyên.',
          close,
          'Bỏ thay đổi',
          'Ở lại',
        )
      : close();
  const show = (n: number) => editable && step === n;
  useEffect(() => {
    onDirty(dirty);
  }, [dirty, onDirty]);

  const state = labelState(im);
  const st = LABEL_STATE[state];
  const aiHull = im.capture?.wound?.hull as Point[] | undefined;
  const sameWound = data.images.filter((x) => x.woundId === im.woundId);
  const suggested = suggestImageType(im, sameWound);
  const draftMissing = missingForConfirm(draft);
  const unused = im.status === 'excluded';
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setTrait = (k: TraitKey, patch: { level?: TraitLevel; note?: string }) =>
    setDraft((d) => ({ ...d, traits: { ...d.traits, [k]: { ...d.traits?.[k], ...patch } } }));

  const run = async (op: () => Promise<void>, done?: string) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    try {
      await op();
      if (done) success(done, '');
    } catch (e) {
      notify('Chưa lưu được nhãn', e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
      setWorking(false);
    }
  };
  const save = () =>
    run(async () => {
      await saveImageLabel(im.id, draft);
      setEditingOutline(false);
      outlineBefore.current = null;
    }, 'Đã lưu nháp');
  const doConfirm = () =>
    confirm(
      'Xác nhận nhãn?',
      'Bác sĩ đã kiểm tra ảnh không chứa khuôn mặt, tên, giấy tờ hoặc thông tin nhận dạng cá nhân.\n' +
        (features.consent
          ? 'Nhãn sẽ vào tập huấn luyện nếu bệnh nhân đồng ý dùng dữ liệu.'
          : 'Nhãn sẽ vào tập huấn luyện.'),
      () =>
        run(async () => {
          if (!same(draft, saved)) await saveImageLabel(im.id, draft);
          await confirmImageLabel(im.id);
          onEditing(false);
          onStepChange();
        }, 'Đã xác nhận nhãn'),
      'Xác nhận nhãn',
    );

  const outline = draft.outline ?? [];
  const openOutline = () => {
    if (!editingOutline) outlineBefore.current = { outline: draft.outline, outlineSource: draft.outlineSource };
    setEditingOutline(true);
  };
  const cancelOutline = () => {
    const b = outlineBefore.current;
    if (b) set({ outline: b.outline, outlineSource: b.outlineSource });
    outlineBefore.current = null;
    setEditingOutline(false);
  };
  const startOutline = (from: 'ai' | 'manual') => {
    if (!editingOutline) outlineBefore.current = { outline: draft.outline, outlineSource: draft.outlineSource };
    set({ outline: from === 'ai' && aiHull?.length ? simplifyOutline(aiHull) : defaultOutline(), outlineSource: from });
    setEditingOutline(true);
  };
  const moveOutline = (pts: Point[]) =>
    set({
      outline: pts,
      outlineSource: draft.outlineSource === 'ai' || draft.outlineSource === 'ai_edited' ? 'ai_edited' : 'manual',
    });

  const confirmed = !!im.label?.confirmedAt && !dirty;
  const last = step === 4;
  const blocked = last ? draftMissing.length > 0 || confirmed : !done[step];
  const reason = !blocked
    ? undefined
    : !last
      ? STEP_NEED[step]
      : draftMissing.length
        ? `Còn thiếu: ${draftMissing.join(', ')}.`
        : 'Nhãn đã xác nhận.';
  const press = useRef({ next: () => {}, back: () => {} });
  useEffect(() => {
    press.current = {
      next: () => (last ? doConfirm() : setStep(step + 1)),
      back: () => setStep(step - 1),
    };
  });
  // Chạy trước khi vẽ để nút ở chân màn đổi cùng lúc với lựa chọn trong thẻ.
  useLayoutEffect(() => {
    onFooter(
      editable
        ? {
            first: step === 0,
            last,
            label: !last ? 'Tiếp' : confirmed ? 'Đã xác nhận' : 'Xác nhận nhãn',
            disabled: blocked || working,
            reason,
            loading: last && working,
            onNext: () => press.current.next(),
            onBack: () => press.current.back(),
          }
        : null,
    );
  }, [onFooter, editable, step, last, confirmed, blocked, reason, working]);

  const by = (id?: string) => (id ? (account(id)?.name ?? 'Tài khoản không còn trong danh sách') : '—');

  const regions = im.tissue?.regions ?? [];
  const partial = im.frameFit && im.frameFit !== 'within';
  const area = partial
    ? im.frameFit === 'beyond'
      ? im.independentArea?.areaCm2
      : null
    : im.stampReview?.accepted &&
        im.status !== 'excluded' &&
        !im.stamp?.invalidatedAt &&
        im.stampEstimate?.areaCm2 === im.stampReview.areaCm2
      ? im.stampReview.areaCm2
      : im.areaCm2;
  const areaText =
    area != null ? withAreaStatus(formatAreaDisplay(area), methodOfArea(im)) : partial ? 'Không đo' : 'Chưa nhập';
  const traitCount = TRAITS.filter((t) => draft.traits?.[t.key]?.level).length;
  const outlineSource =
    draft.outlineSource === 'ai'
      ? 'Viền AI giữ nguyên'
      : draft.outlineSource === 'ai_edited'
        ? 'Viền AI đã chỉnh'
        : draft.outlineSource === 'seeded'
          ? 'Viền gợi ý'
          : 'Bác sĩ khoanh';
  const reviewRows = (
    <>
      {TRAITS.map(({ key, label }) => {
        const value = draft.traits?.[key];
        return (
          <View key={key}>
            <InfoRow label={label} value={value?.level ? TRAIT_LEVEL_LABEL[value.level] : 'Chưa gán'} />
            {!!value?.note && <Muted>{value.note}</Muted>}
          </View>
        );
      })}
      {!!draft.note && <InfoRow label="Ghi chú chung" stack value={draft.note} />}
    </>
  );
  const heading = { color: C.text, fontSize: T.body, fontWeight: '700' } as const;
  const qualityText = draft.quality === 'pass' ? 'Đạt' : draft.quality === 'fail' ? 'Không đạt' : 'Chưa đánh giá';
  const confidenceText =
    draft.confidence === 'certain' ? 'Chắc chắn' : draft.confidence === 'uncertain' ? 'Không chắc' : 'Chưa chọn';
  const failed = draft.quality === 'fail' && !!draft.qualityReason && (
    <Notice tone="amber">{draft.qualityReason}</Notice>
  );
  const tissueLegend = regions.length > 0 && (
    <View testID="chu-thich-vung-mo" style={{ gap: space.s }}>
      <Text
        style={heading}
      >{`${regions.length} vùng mô · ${tissueState(im.tissue) === 'confirmed' ? 'Đã xác nhận' : 'Chưa xác nhận'}`}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
        {REGION_CHOICES.map(({ code, label }) => {
          const count = regions.filter((r) => r.tissue === code).length;
          return count ? (
            <View key={code} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, maxWidth: '100%' }}>
              <View
                style={{
                  width: size.icon.s,
                  height: size.icon.s,
                  borderRadius: radius.s,
                  backgroundColor: TISSUE_COLOR[code],
                }}
              />
              <Text style={{ flexShrink: 1, fontSize: T.small, color: C.textBody }}>
                {count > 1 ? `${label} (${count})` : label}
              </Text>
            </View>
          ) : null;
        })}
      </View>
    </View>
  );
  return (
    <View testID="the-gan-nhan" style={{ gap: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: space.s,
            alignItems: 'center',
            flex: 1,
            minHeight: editable ? size.touch : undefined,
          }}
        >
          <Text accessibilityRole="header" style={{ ...heading, fontSize: T.titleM }}>
            Nhãn ảnh
          </Text>
          {dirty ? (
            <Chip label="Chưa lưu" tone="amber" icon="create-outline" />
          ) : (
            <Chip
              label={st.label}
              tone={st.tone}
              icon={
                state === 'confirmed'
                  ? 'checkmark-circle-outline'
                  : state === 'rejected'
                    ? 'alert-circle-outline'
                    : 'pricetags-outline'
              }
            />
          )}
        </View>
        {editable && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng phần gán nhãn"
            accessibilityState={{ disabled: working }}
            disabled={working}
            onPress={closeEditor}
            style={({ pressed }) => ({
              minWidth: size.touch,
              minHeight: size.touch,
              marginRight: -space.s,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <AppIcon name="close" size={size.icon.l} color={C.textBody} />
          </Pressable>
        )}
      </View>
      {unused && (
        <Notice
          tone="gray"
          icon="eye-off-outline"
        >{`Ảnh không sử dụng${im.excludeReason ? '. ' + im.excludeReason : ''}. Ảnh vẫn được lưu nhưng không tính vào phác đồ, biểu đồ và tập huấn luyện.`}</Notice>
      )}

      {editable && (
        <View style={{ gap: space.xs }}>
          <StepRow
            compact
            steps={LABEL_STEPS_SHORT}
            step={step + 1}
            onStep={(n) => {
              if (!working && reachable(n - 1)) setStep(n - 1);
            }}
            marks={[...done.map((x, i) => (x && i !== step ? ('ok' as const) : null)), null]}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: size.touch }}>
            <Text accessibilityRole="header" style={{ ...heading, flex: 1 }}>
              {LABEL_STEPS[step]}
            </Text>
            {dirty && !working && <TextLink end label="Lưu nháp" onPress={save} />}
          </View>
          {!!im.label?.confirmedAt && <Muted>Sau khi sửa, cần xác nhận lại nhãn.</Muted>}
        </View>
      )}
      {show(0) && (
        <View accessibilityRole="radiogroup" style={{ gap: space.s }}>
          {IMAGE_TYPES.map(({ label, value }) => {
            const selected = draft.imageType === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ checked: selected }}
                onPress={() => set({ imageType: value })}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.s,
                  minHeight: size.input,
                  padding: space.m,
                  borderWidth: 1,
                  borderRadius: radius.m,
                  borderColor: selected ? C.primary : C.border,
                  backgroundColor: selected || pressed ? C.primarySoft : C.card,
                })}
              >
                <AppIcon
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={size.icon.m}
                  color={selected ? C.primary : C.textSoft}
                />
                <Text
                  style={{
                    flex: 1,
                    fontSize: T.body,
                    fontWeight: selected ? '700' : '500',
                    color: selected ? C.primary : C.text,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
          {!draft.imageType && <Muted>{`Gợi ý theo hồ sơ · ${IMAGE_TYPE_LABEL[suggested]}`}</Muted>}
        </View>
      )}

      {/* N4, XN-08 vùng vết */}
      {show(1) && (
        <>
          <Muted>Kiểm tra đường viền gợi ý hoặc tự khoanh theo bờ vết thương.</Muted>
          {outline.length >= 3 || editingOutline ? (
            <OutlineEditor
              image={im}
              value={outline}
              aiHull={aiHull}
              readOnly={!editable || !editingOutline}
              onChange={moveOutline}
            />
          ) : (
            <Muted>{aiHull?.length ? 'Chưa xác nhận vùng vết.' : 'Ảnh không có viền AI.'}</Muted>
          )}
          {editable && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {outline.length >= 3 && !editingOutline && (
                <Button label="Chỉnh viền" variant="secondary" icon="capture-edit-outline" onPress={openOutline} />
              )}
              {!!aiHull?.length && (
                <Button
                  label={outline.length ? 'Lấy lại viền AI' : 'Dùng viền AI'}
                  variant="secondary"
                  icon="sparkles-outline"
                  onPress={() => startOutline('ai')}
                />
              )}
              {!outline.length && (
                <Button
                  label="Khoanh từ viền mặc định"
                  variant="secondary"
                  icon="capture-draw-outline"
                  onPress={() => startOutline('manual')}
                />
              )}
              {editingOutline && <Button label="Hủy chỉnh viền" variant="ghost" icon="close" onPress={cancelOutline} />}
              {editingOutline && (
                <Button
                  label="Xong chỉnh viền"
                  variant="secondary"
                  icon="checkmark"
                  onPress={() => {
                    outlineBefore.current = null;
                    setEditingOutline(false);
                  }}
                />
              )}
            </View>
          )}
          {draft.outlineSource && outline.length >= 3 && <Muted>{`${outlineSource} · ${outline.length} điểm`}</Muted>}
          <InfoRow label={partial ? 'Số đo độc lập' : 'Diện tích'} value={areaText} />
          {!partial && area == null && <Muted>Có thể tiếp tục gán nhãn khi chưa nhập diện tích.</Muted>}
          {editable && onEditArea && (
            <Button
              label={im.areaCm2 !== null ? 'Sửa diện tích' : 'Nhập diện tích'}
              variant="secondary"
              icon="resize-outline"
              onPress={() =>
                run(async () => {
                  if (dirty) await saveImageLabel(im.id, draft);
                  onEditArea();
                })
              }
            />
          )}
        </>
      )}

      {/* G1, G2 năm tính chất */}
      {show(2) && (
        <>
          {TRAITS.map((t) => {
            const v = draft.traits?.[t.key];
            return (
              <View key={t.key} style={{ gap: space.s }}>
                <Divider />
                <Text style={heading}>{t.label}</Text>
                <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                  {TRAIT_LEVELS.map(({ label, value }) => {
                    const selected = v?.level === value;
                    return (
                      <Pressable
                        key={value}
                        accessibilityRole="radio"
                        accessibilityLabel={`${t.label}: ${label}`}
                        accessibilityState={{ checked: selected }}
                        onPress={() => setTrait(t.key, { level: value })}
                        style={({ pressed }) => ({
                          flexGrow: 1,
                          flexBasis: '45%',
                          minHeight: size.input,
                          padding: space.s,
                          justifyContent: 'center',
                          borderRadius: radius.m,
                          borderWidth: 1,
                          borderColor: selected ? C.primary : C.border,
                          backgroundColor: selected ? C.primary : pressed ? C.primarySoft : C.card,
                        })}
                      >
                        <Text
                          style={{
                            textAlign: 'center',
                            color: selected ? C.onPrimary : C.text,
                            fontSize: T.small,
                            fontWeight: selected ? '700' : '500',
                          }}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Disclosure icon="create-outline" title={`Ghi chú ${t.label.toLowerCase()}`} initiallyOpen={!!v?.note}>
                  <Field
                    label={`Ghi chú ${t.label.toLowerCase()}`}
                    optional
                    value={v?.note ?? ''}
                    onChangeText={(note) => setTrait(t.key, { note })}
                  />
                </Disclosure>
              </View>
            );
          })}
          <Field label="Ghi chú chung" optional value={draft.note ?? ''} onChangeText={(note) => set({ note })} />
        </>
      )}

      {/* K4 mức tin cậy, K2 chất lượng */}
      {show(3) && (
        <>
          <Text style={heading}>Mức tin cậy của nhãn</Text>
          <Choices<'certain' | 'uncertain'>
            value={draft.confidence ?? ('' as 'certain')}
            onChange={(confidence) => set({ confidence })}
            options={[
              { value: 'certain', label: 'Chắc chắn' },
              { value: 'uncertain', label: 'Không chắc' },
            ]}
          />
          <Text style={heading}>Chất lượng ảnh</Text>
          <Choices<'pass' | 'fail'>
            value={draft.quality ?? ('' as 'pass')}
            onChange={(quality) =>
              set({ quality, qualityReason: quality === 'pass' ? undefined : draft.qualityReason })
            }
            options={[
              { value: 'pass', label: 'Đạt' },
              { value: 'fail', label: 'Không đạt' },
            ]}
          />
          {draft.quality === 'fail' && (
            <>
              <Choices<string>
                value={draft.qualityReason ?? ''}
                onChange={(qualityReason) => set({ qualityReason })}
                options={QUALITY_REASONS.map((r) => ({ value: r, label: r }))}
              />
              {/* XN-14: ảnh không đạt thì gợi ý yêu cầu chụp lại; ảnh vẫn được giữ. */}
              <Notice icon="refresh-outline">
                Ảnh không đạt nên chưa thể xác nhận nhãn hoặc đưa vào tập huấn luyện. Hãy yêu cầu chụp lại.
              </Notice>
              {!im.retakeRequested && (
                <Button
                  label="Yêu cầu chụp lại"
                  variant="secondary"
                  icon="camera-outline"
                  disabled={!draft.qualityReason}
                  reason="Chọn lý do Không đạt trước khi yêu cầu chụp lại."
                  onPress={() => onRetake(draft.qualityReason ?? '')}
                />
              )}
            </>
          )}
        </>
      )}

      {show(4) && (
        <View testID="xem-lai-nhan" style={{ gap: space.m }}>
          <ReviewGroup title="Loại ảnh" onEdit={() => setStep(0)}>
            <Text style={{ color: C.text }}>{draft.imageType ? IMAGE_TYPE_LABEL[draft.imageType] : 'Chưa chọn'}</Text>
          </ReviewGroup>
          <ReviewGroup title="Vùng vết" onEdit={() => setStep(1)}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              {outline.length >= 3 && (
                <View style={{ width: '38%' }}>
                  <OutlineEditor image={im} value={outline} readOnly bare />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <InfoRow stack label="Đường viền" value={outline.length >= 3 ? outlineSource : 'Chưa khoanh'} />
                <InfoRow
                  stack
                  label={partial ? 'Số đo độc lập' : 'Diện tích'}
                  value={area != null ? formatAreaDisplay(area) : areaText}
                />
                {area != null && isStampMethod(methodOfArea(im)) && <Muted>{stampLabel(methodOfArea(im))}</Muted>}
              </View>
            </View>
          </ReviewGroup>
          {tissueLegend}
          <ReviewGroup title="Tính chất vết thương" onEdit={() => setStep(2)}>
            {reviewRows}
          </ReviewGroup>
          <ReviewGroup title="Chất lượng và độ tin cậy" onEdit={() => setStep(3)}>
            <InfoRow label="Chất lượng ảnh" value={qualityText} />
            {failed}
            <InfoRow label="Mức tin cậy" value={confidenceText} />
          </ReviewGroup>
        </View>
      )}
      {!editable && (
        <View testID="xem-lai-nhan" style={{ gap: space.s }}>
          {state !== 'unlabeled' || regions.length > 0 ? (
            <>
              {!im.label?.confirmedAt && !unused && draftMissing.length > 0 && (
                <Text
                  testID="nhan-con-thieu"
                  style={{ color: C.textBody }}
                >{`Còn thiếu: ${draftMissing.join(', ')}.`}</Text>
              )}
              <View>
                {draft.imageType && <InfoRow label="Loại ảnh" value={IMAGE_TYPE_LABEL[draft.imageType]} />}
                {outline.length >= 3 && <InfoRow label="Đường viền" value="Đã khoanh" />}
                {draft.quality && <InfoRow label="Chất lượng ảnh" value={qualityText} />}
              </View>
              {tissueLegend}
              {failed}
              {(traitCount > 0 || !!draft.note) && (
                <Disclosure
                  icon="list-outline"
                  title="Tính chất vết thương"
                  summary={`Đã gán ${traitCount}/${TRAITS.length}${draft.note ? ' · Có ghi chú' : ''}`}
                >
                  {!!draft.confidence && <InfoRow label="Mức tin cậy" value={confidenceText} />}
                  {reviewRows}
                </Disclosure>
              )}
              {outline.length >= 3 && (
                <Disclosure icon="capture-edit-outline" title="Xem vùng khoanh" summary={outlineSource}>
                  <OutlineEditor image={im} value={outline} aiHull={aiHull} readOnly />
                </Disclosure>
              )}
              {!!im.label?.confirmedAt && !dirty && (
                <Muted>{`${by(im.label.confirmedBy)} xác nhận lúc ${fmtDateTime(im.label.confirmedAt)}`}</Muted>
              )}
            </>
          ) : (
            <Muted>Ảnh này chưa có thông tin gán nhãn.</Muted>
          )}
        </View>
      )}
      {features.consent && !patient.researchConsent && editable && step === 4 && (
        <Muted>Bệnh nhân chưa đồng ý dùng dữ liệu. Nhãn chỉ lưu trong hồ sơ, ảnh không dùng cho nghiên cứu.</Muted>
      )}
    </View>
  );
}

/** Các lần sửa và xác nhận nhãn của một ảnh, mới nhất trước. */
export function LabelHistory({ im }: { im: WoundImage }) {
  const { account } = useLookups();
  const history = [...(im.labelHistory ?? [])].reverse();
  const by = (id?: string) => (id ? (account(id)?.name ?? 'Tài khoản không còn trong danh sách') : '—');
  return (
    <Disclosure
      icon="time-outline"
      title="Lịch sử nhãn"
      summary={history.length ? `${history.length} thay đổi` : 'Chưa có thay đổi'}
    >
      {history.length === 0 && <Muted>Chưa có thay đổi.</Muted>}
      {history.map((h, i) => (
        <View
          key={i}
          style={{ gap: space.xxs, paddingVertical: space.s, borderBottomWidth: 1, borderBottomColor: C.border }}
        >
          <Text
            style={{ color: C.text, fontWeight: '600', fontSize: T.small }}
          >{`${fmtDateTime(h.at)} · ${by(h.by)} · ${h.action === 'confirm' ? 'Xác nhận' : h.action === 'unconfirm' ? 'Bỏ xác nhận' : 'Lưu nhãn'}`}</Text>
          <Muted>{h.detail}</Muted>
          {/* FR17: lần đổi đường viền xem lại được hình trước và sau, kể cả khi chỉ dời một điểm. */}
          {h.outlineAfter && h.outlineAfter.length >= 3 ? (
            <Disclosure
              icon="git-compare-outline"
              title="Xem hình trước và sau"
              summary={`${h.outlineBefore?.length ?? 0} → ${h.outlineAfter.length} điểm`}
            >
              <View testID="vien-truoc-sau">
                <OutlineEditor image={im} value={h.outlineAfter} before={h.outlineBefore ?? null} readOnly />
              </View>
            </Disclosure>
          ) : null}
        </View>
      ))}
    </Disclosure>
  );
}
