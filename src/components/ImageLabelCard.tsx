import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { OutlineEditor } from '@/components/OutlineEditor';
import { Text } from '@/components/Text';
import { Button, Chip, Choices, Disclosure, Divider, Field, InfoRow, Muted, Notice, SectionTitle, StepRow } from '@/components/ui';
import { confirm, notify } from '@/lib/dialog';
import { fmtDateTime } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import {
  defaultOutline, IMAGE_TYPE_LABEL, IMAGE_TYPES, LABEL_STATE, labelState, missingForConfirm, missingLabelParts, QUALITY_REASONS, simplifyOutline,
  suggestImageType, TRAIT_LEVEL_LABEL, TRAIT_LEVELS, TRAITS, type ImageLabel, type ImageType, type Point, type TraitKey, type TraitLevel,
} from '@/lib/imageLabel';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, WoundImage } from '@/lib/types';
import { C, T } from '@/theme';

type Draft = Omit<ImageLabel, 'confirmedAt' | 'confirmedBy' | 'updatedAt' | 'updatedBy'>;
const toDraft = (l: ImageLabel | undefined): Draft => {
  const { confirmedAt: _a, confirmedBy: _b, updatedAt: _c, updatedBy: _d, ...rest } = l ?? {};
  return { ...rest, traits: { ...rest.traits } };
};
const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

/** Logic chốt 25/11/2026 (mục 6, G4): 5 màn nối tiếp; phải xong bước trước mới sang bước sau; mọi bước có Lưu nháp. */
export const LABEL_STEPS = ['Loại ảnh', 'Vùng vết và diện tích', 'Năm tính chất', 'Chất lượng và tin cậy', 'Xem lại'];
/** 02/12/2026 (tối ưu 22 màn, màn 15): nhãn ngắn trên thanh bước để không vỡ chữ ở máy 320 px; tên đầy đủ vẫn là LABEL_STEPS. */
const LABEL_STEPS_SHORT = ['Loại', 'Vùng vết', 'Tính chất', 'Chất lượng', 'Xem lại'];
/** Bước đã xong của bản đang gán (0..3). Bước 4 là xem lại. */
export function labelStepDone(d: Pick<ImageLabel, 'imageType' | 'outline' | 'traits' | 'quality' | 'qualityReason' | 'confidence'>): boolean[] {
  return [
    !!d.imageType,
    (d.outline?.length ?? 0) >= 3,
    TRAITS.every((t) => !!d.traits?.[t.key]?.level),
    !!d.confidence && (d.quality === 'pass' || (d.quality === 'fail' && !!d.qualityReason)),
  ];
}
// Bước đang mở của từng ảnh, giữ khi màn chuyển sang chế độ đo diện tích rồi quay lại.
const lastStep = new Map<string, number>();

/**
 * Giai đoạn B (CN2, N3..N9, K1..K4, XN-08, XN-14, XN-15): gán nhãn theo ảnh.
 * Loại ảnh, vùng vết (kéo điểm viền AI hoặc viền mặc định), 5 tính chất có ghi chú, ghi chú chung, mức tin cậy, chất lượng.
 * "Lưu nhãn" lưu bản đang gán; "Xác nhận nhãn" chỉ bật khi đủ điều kiện. Sửa nhãn đã xác nhận đưa về Đang gán (store ghi lịch sử).
 * Bác sĩ khác xem nhãn, không sửa.
 */
export function ImageLabelCard({ im, patient, canEdit, onDirty, onRetake, onEditArea }: {
  im: WoundImage; patient: Patient; canEdit: boolean; onDirty: (dirty: boolean) => void; onRetake: (reason: string) => void;
  /** Mở khối nhập diện tích của màn ảnh (bước 2). Bản nháp nhãn được lưu trước. */
  onEditArea?: () => void;
}) {
  const { data, saveImageLabel, confirmImageLabel } = useStore();
  const { account } = useLookups();
  const saved = toDraft(im.label);
  const [draft, setDraft] = useState<Draft>(saved);
  const [editingOutline, setEditingOutline] = useState(false);
  // 07/12/2026 (FR17): hình trước khi mở công cụ chỉnh viền, để "Hủy" khôi phục đúng hình đó.
  const outlineBefore = useRef<{ outline?: Point[]; outlineSource?: ImageLabel['outlineSource'] } | null>(null);
  const busy = useRef(false);
  const [working, setWorking] = useState(false);
  const dirty = canEdit && !same(draft, saved);
  const done = labelStepDone(draft);
  const firstOpen = done.findIndex((x) => !x);
  const [step, setStepState] = useState(() => lastStep.get(im.id) ?? (firstOpen < 0 ? 4 : firstOpen));
  const setStep = (n: number) => { lastStep.set(im.id, n); setStepState(n); };
  // Bước được mở khi mọi bước trước đã xong.
  const reachable = (n: number) => done.slice(0, n).every(Boolean);
  // 02/12/2026 (tối ưu 22 màn, màn 15): nhãn đã xác nhận mở ở dạng tóm tắt chỉ đọc; bấm "Sửa nhãn" mới hiện các bước gán.
  // Hành vi lưu và quy tắc "sửa nhãn đã xác nhận đưa về Đang gán" giữ nguyên (store).
  const [reopened, setReopened] = useState(false);
  const editable = canEdit && (!im.label?.confirmedAt || reopened || dirty);
  const show = (n: number) => editable && step === n;
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);

  const state = labelState(im);
  const st = LABEL_STATE[state];
  const aiHull = im.capture?.wound?.hull as Point[] | undefined;
  const sameWound = data.images.filter((x) => x.woundId === im.woundId);
  const suggested = suggestImageType(im, sameWound);
  const draftMissing = missingForConfirm(draft);
  const unused = im.status === 'excluded';
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setTrait = (k: TraitKey, patch: { level?: TraitLevel; note?: string }) => setDraft((d) => ({ ...d, traits: { ...d.traits, [k]: { ...d.traits?.[k], ...patch } } }));

  const run = async (op: () => Promise<void>, done?: string) => {
    if (busy.current) return;
    busy.current = true; setWorking(true);
    try { await op(); if (done) notify(done, ''); }
    catch (e) { notify('Chưa lưu được nhãn', e instanceof Error ? e.message : String(e)); }
    finally { busy.current = false; setWorking(false); }
  };
  const save = () => run(() => saveImageLabel(im.id, draft), 'Đã lưu nháp');
  const doConfirm = () => confirm('Xác nhận nhãn',
    'Nhãn đã xác nhận sẽ vào tập huấn luyện nếu bệnh nhân đồng ý dùng dữ liệu. Bác sĩ đã kiểm tra ảnh không chứa khuôn mặt, tên, giấy tờ hoặc thông tin nhận dạng cá nhân?',
    () => run(async () => { if (!same(draft, saved)) await saveImageLabel(im.id, draft); await confirmImageLabel(im.id); }, 'Đã xác nhận nhãn'), 'Xác nhận nhãn');

  const outline = draft.outline ?? [];
  const openOutline = () => { if (!editingOutline) outlineBefore.current = { outline: draft.outline, outlineSource: draft.outlineSource }; setEditingOutline(true); };
  const cancelOutline = () => { const b = outlineBefore.current; if (b) set({ outline: b.outline, outlineSource: b.outlineSource }); outlineBefore.current = null; setEditingOutline(false); };
  const startOutline = (from: 'ai' | 'manual') => {
    if (!editingOutline) outlineBefore.current = { outline: draft.outline, outlineSource: draft.outlineSource };
    set({ outline: from === 'ai' && aiHull?.length ? simplifyOutline(aiHull) : defaultOutline(), outlineSource: from });
    setEditingOutline(true);
  };
  const moveOutline = (pts: Point[]) => set({ outline: pts, outlineSource: draft.outlineSource === 'ai' || draft.outlineSource === 'ai_edited' ? 'ai_edited' : 'manual' });

  const history = [...(im.labelHistory ?? [])].reverse();
  const by = (id?: string) => (id ? account(id)?.name ?? 'Tài khoản không còn trong danh sách' : '—');

  return (
    <View testID="the-gan-nhan" style={{ gap: 10 }}>
      <SectionTitle icon="pricetags-outline">Nhãn ảnh</SectionTitle>
      {/* Trạng thái nhãn là dòng nổi nhất của thẻ; người xác nhận và thời điểm là chữ phụ ngay dưới. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <Chip label={st.label} tone={st.tone} icon={im.label?.confirmedAt ? 'checkmark-circle-outline' : undefined} />
        {dirty && <Chip label="Có thay đổi chưa lưu" tone="amber" icon="create-outline" />}
      </View>
      {im.label?.confirmedAt && <Muted>{`Xác nhận bởi ${by(im.label.confirmedBy)} · ${fmtDateTime(im.label.confirmedAt)}`}</Muted>}
      {unused && <Notice tone="gray" icon="eye-off-outline">{`Ảnh đã đánh dấu Không sử dụng${im.excludeReason ? `: ${im.excludeReason}` : ''}. Ảnh được giữ lại nhưng không tính cho phác đồ, biểu đồ và tập huấn luyện.`}</Notice>}
      {!patient.researchConsent && <Muted>Bệnh nhân chưa đồng ý dùng dữ liệu: nhãn vẫn lưu cho hồ sơ, ảnh không vào tập huấn luyện.</Muted>}

      {editable && <StepRow steps={LABEL_STEPS_SHORT} step={step + 1} onStep={(n) => { if (reachable(n - 1)) setStep(n - 1); }} marks={[...done.map((x) => (x ? 'ok' as const : null)), null]} />}
      {/* L1 loại ảnh */}
      {show(0) && <>
      <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>Loại ảnh</Text>
      {editable ? <>
        <Choices<ImageType> value={draft.imageType ?? ('' as ImageType)} onChange={(v) => set({ imageType: v })} options={IMAGE_TYPES} />
        {!draft.imageType && <Muted>{`Gợi ý: ${IMAGE_TYPE_LABEL[suggested]}.`}</Muted>}
      </> : <Muted>{draft.imageType ? IMAGE_TYPE_LABEL[draft.imageType] : 'Chưa chọn'}</Muted>}
      </>}

      {/* N4, XN-08 vùng vết */}
      {show(1) && <>
      <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>Vùng vết</Text>
      {editable ? <Muted>Chỉ khoanh viền vết. AI chỉ gợi ý; bác sĩ xác nhận, chỉnh hoặc khoanh tay.</Muted> : null}
      {outline.length >= 3 || editingOutline ? (
        <OutlineEditor image={im} value={outline} aiHull={aiHull} readOnly={!editable || !editingOutline} onChange={moveOutline} />
      ) : <Muted>{aiHull?.length ? 'Chưa chốt vùng vết.' : 'Ảnh không có viền AI.'}</Muted>}
      {editable && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {outline.length >= 3 && !editingOutline && <Button label="Chỉnh viền" variant="secondary" icon="create-outline" onPress={openOutline} />}
          {!!aiHull?.length && <Button label={outline.length ? 'Lấy lại viền AI' : 'Dùng viền AI'} variant="secondary" icon="scan-outline" onPress={() => startOutline('ai')} />}
          {!outline.length && <Button label="Khoanh từ viền mặc định" variant="secondary" icon="shapes-outline" onPress={() => startOutline('manual')} />}
          {editingOutline && <Button label="Hủy chỉnh viền" variant="ghost" icon="close" onPress={cancelOutline} />}
          {editingOutline && <Button label="Xong chỉnh viền" variant="secondary" icon="checkmark" onPress={() => { outlineBefore.current = null; setEditingOutline(false); }} />}
        </View>
      )}
      {draft.outlineSource && outline.length >= 3 && <Muted>{`Nguồn viền: ${draft.outlineSource === 'ai' ? 'viền AI giữ nguyên' : draft.outlineSource === 'ai_edited' ? 'viền AI đã chỉnh' : 'bác sĩ khoanh'} · ${outline.length} điểm`}</Muted>}
      <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>Diện tích</Text>
      <Muted>{im.areaCm2 !== null ? `${formatAreaDisplay(im.areaCm2)} (bác sĩ nhập)` : 'Chưa nhập diện tích. Diện tích không bắt buộc để đủ nhãn.'}</Muted>
      {editable && onEditArea && <Button label={im.areaCm2 !== null ? 'Sửa diện tích' : 'Nhập diện tích'} variant="secondary" icon="resize-outline"
        onPress={() => run(async () => { if (dirty) await saveImageLabel(im.id, draft); onEditArea(); })} />}
      </>}

      {/* G1, G2 năm tính chất */}
      {show(2) && <>
      <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>Tính chất vết</Text>
      {TRAITS.map((t) => {
        const v = draft.traits?.[t.key];
        return (
          <View key={t.key} style={{ gap: 6 }}>
            <Text style={{ color: C.text, fontSize: T.small }}>{t.label}</Text>
            {editable ? <>
              <Choices<TraitLevel> value={v?.level ?? ('' as TraitLevel)} onChange={(level) => setTrait(t.key, { level })}
                options={TRAIT_LEVELS.map((l) => ({ ...l, a11y: `${t.label}: ${l.label}` }))} />
              <Field label={`Ghi chú ${t.label.toLowerCase()}`} optional value={v?.note ?? ''} onChangeText={(note) => setTrait(t.key, { note })} />
            </> : <Muted>{`${v?.level ? TRAIT_LEVEL_LABEL[v.level] : 'Chưa gán'}${v?.note ? ` · ${v.note}` : ''}`}</Muted>}
          </View>
        );
      })}

      {editable ? <Field label="Ghi chú chung" optional value={draft.note ?? ''} onChangeText={(note) => set({ note })} />
        : draft.note ? <InfoRow label="Ghi chú chung" value={draft.note} /> : null}
      </>}

      {/* K4 mức tin cậy, K2 chất lượng */}
      {show(3) && <>
      <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>Mức tin cậy của nhãn</Text>
      {editable ? <Choices<'certain' | 'uncertain'> value={draft.confidence ?? ('' as 'certain')} onChange={(confidence) => set({ confidence })}
        options={[{ value: 'certain', label: 'Chắc chắn' }, { value: 'uncertain', label: 'Không chắc' }]} />
        : <Muted>{draft.confidence === 'certain' ? 'Chắc chắn' : draft.confidence === 'uncertain' ? 'Không chắc' : 'Chưa chọn'}</Muted>}
      <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>Chất lượng ảnh</Text>
      {editable ? <>
        <Choices<'pass' | 'fail'> value={draft.quality ?? ('' as 'pass')} onChange={(quality) => set({ quality, qualityReason: quality === 'pass' ? undefined : draft.qualityReason })}
          options={[{ value: 'pass', label: 'Đạt' }, { value: 'fail', label: 'Không đạt' }]} />
        {draft.quality === 'fail' && <>
          <Choices<string> value={draft.qualityReason ?? ''} onChange={(qualityReason) => set({ qualityReason })} options={QUALITY_REASONS.map((r) => ({ value: r, label: r }))} />
          {/* XN-14: ảnh không đạt thì gợi ý yêu cầu chụp lại; ảnh vẫn được giữ. */}
          <Notice icon="refresh-outline">{'Ảnh Không đạt không vào tập huấn luyện và không xác nhận được. Nên yêu cầu chụp lại.'}</Notice>
          {!im.retakeRequested && <Button label="Yêu cầu chụp lại" variant="secondary" icon="refresh" disabled={!draft.qualityReason} reason="Chọn lý do Không đạt trước khi yêu cầu chụp lại." onPress={() => onRetake(draft.qualityReason ?? '')} />}
        </>}
      </> : <Muted>{draft.quality === 'pass' ? 'Đạt' : draft.quality === 'fail' ? `Không đạt${draft.qualityReason ? ` (${draft.qualityReason})` : ''}` : 'Chưa đánh giá'}</Muted>}
      </>}

      {/* Bước 5: xem lại toàn bộ nhãn rồi "Xác nhận nhãn" (K1). */}
      {/* Bước 5 (xem lại) và dạng tóm tắt chỉ đọc dùng chung một bảng: nhãn ngắn, giá trị bên phải. */}
      {(!editable || step === 4) && (
        <View testID="xem-lai-nhan" style={{ gap: 2 }}>
          <InfoRow label="Loại ảnh" value={draft.imageType ? IMAGE_TYPE_LABEL[draft.imageType] : 'Chưa chọn'} />
          <InfoRow label="Vùng vết" value={outline.length >= 3 ? `${outline.length} điểm viền` : 'Chưa khoanh'} />
          <InfoRow label="Diện tích" value={im.areaCm2 !== null ? formatAreaDisplay(im.areaCm2) : 'Chưa nhập'} />
          {TRAITS.map((t) => <InfoRow key={t.key} label={t.label} value={`${draft.traits?.[t.key]?.level ? TRAIT_LEVEL_LABEL[draft.traits[t.key]!.level!] : 'Chưa gán'}${draft.traits?.[t.key]?.note ? ` · ${draft.traits[t.key]!.note}` : ''}`} />)}
          {!editable && draft.note ? <InfoRow label="Ghi chú chung" value={draft.note} /> : null}
          <InfoRow label="Chất lượng" value={draft.quality === 'pass' ? 'Đạt' : draft.quality === 'fail' ? `Không đạt (${draft.qualityReason ?? ''})` : 'Chưa đánh giá'} />
          <InfoRow label="Mức tin cậy" value={draft.confidence === 'certain' ? 'Chắc chắn' : draft.confidence === 'uncertain' ? 'Không chắc' : 'Chưa chọn'} />
          {!editable && outline.length >= 3 ? (
            <Disclosure icon="scan-outline" title="Xem vùng khoanh" summary={draft.outlineSource === 'ai' ? 'Viền AI giữ nguyên' : draft.outlineSource === 'ai_edited' ? 'Viền AI đã chỉnh' : 'Bác sĩ khoanh'}>
              <OutlineEditor image={im} value={outline} aiHull={aiHull} readOnly onChange={moveOutline} />
            </Disclosure>
          ) : null}
        </View>
      )}

      {editable && !unused && (
        <View style={{ gap: 6 }}>
          <Divider />
          {step === 4 && missingLabelParts(draft).length > 0 && <Muted>{`Còn thiếu để đủ nhãn: ${missingLabelParts(draft).join('; ')}.`}</Muted>}
          {step < 4 && !done[step] && <Muted>Hoàn tất bước này để sang bước sau.</Muted>}
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            {step > 0 && <Button style={{ flex: 1, minWidth: 100 }} label="Quay lại" variant="ghost" onPress={() => setStep(step - 1)} />}
            <Button style={{ flex: 1, minWidth: 120 }} label="Lưu nháp" variant="secondary" icon="save-outline" loading={working} disabled={!dirty} reason="Chưa có thay đổi để lưu." onPress={save} />
            {step < 4 && <Button style={{ flex: 1, minWidth: 100 }} label="Tiếp" icon="arrow-forward" disabled={!done[step]} onPress={() => setStep(step + 1)} />}
          </View>
          {step === 4 && <View style={{ flexDirection: 'row' }}>
            <Button style={{ flex: 1 }} label={im.label?.confirmedAt && !dirty ? 'Đã xác nhận' : 'Xác nhận nhãn'} icon="checkmark-done-outline" loading={working}
              disabled={draftMissing.length > 0 || (!!im.label?.confirmedAt && !dirty)}
              reason={draftMissing.length ? `Còn thiếu: ${draftMissing.join('; ')}.` : 'Nhãn đã xác nhận.'} onPress={doConfirm} />
          </View>}
          {im.label?.confirmedAt && <Muted>Sửa nhãn đã xác nhận sẽ đưa nhãn về Đang gán; cần bấm Xác nhận nhãn lại.</Muted>}
        </View>
      )}

      {canEdit && !editable && !unused && (
        <Button label="Sửa nhãn" variant="secondary" icon="create-outline" onPress={() => { setReopened(true); setStep(0); }} />
      )}
      {canEdit && !editable && !unused && <Muted>Sửa nhãn đã xác nhận sẽ đưa nhãn về Đang gán; cần xác nhận lại.</Muted>}

      <Disclosure icon="time-outline" title="Lịch sử nhãn" summary={history.length ? `${history.length} thay đổi` : 'Chưa có thay đổi'}>
        {history.length === 0 && <Muted>Chưa có thay đổi.</Muted>}
        {history.map((h, i) => (
          <View key={i} style={{ gap: 2, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
            <Text style={{ color: C.text, fontWeight: '600', fontSize: T.small }}>{`${fmtDateTime(h.at)} · ${by(h.by)} · ${h.action === 'confirm' ? 'Xác nhận' : h.action === 'unconfirm' ? 'Bỏ xác nhận' : 'Lưu nhãn'}`}</Text>
            <Muted>{h.detail}</Muted>
            {/* 07/12/2026 (FR17): lần đổi đường viền xem lại được hình trước và sau, kể cả khi chỉ dời một điểm. */}
            {h.outlineAfter && h.outlineAfter.length >= 3 ? (
              <Disclosure icon="git-compare-outline" title="Xem hình trước và sau" summary={`${h.outlineBefore?.length ?? 0} → ${h.outlineAfter.length} điểm`}>
                <View testID="vien-truoc-sau"><OutlineEditor image={im} value={h.outlineAfter} before={h.outlineBefore ?? null} readOnly /></View>
              </Disclosure>
            ) : null}
          </View>
        ))}
      </Disclosure>
    </View>
  );
}
