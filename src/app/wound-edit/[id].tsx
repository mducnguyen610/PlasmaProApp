import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { ClinicalContext } from '@/components/ClinicalContext';
import { NoAccess, useCanManage } from '@/components/Guard';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { Button, Card, Field, Header, InfoRow, Notice, Screen, SectionTitle } from '@/components/ui';
import { confirm, notify } from '@/lib/dialog';
import { validateWoundLocation } from '@/lib/patientRecord';
import { AreaGrid, SitePanel } from '@/components/WoundSitePicker';
import { locationProblem, locationText, type LocationCode } from '@/lib/clinicalCatalog';
import { sameLocationWounds, woundLocationProblem, woundLocationText } from '@/lib/woundLocation';
import { draftToLocation, isOtherSite, locationToDraft, type SiteDraft } from '@/lib/woundSites';
import { useLookups, useStore } from '@/lib/store';

// B05a – Chỉnh sửa vị trí vết thương (bác sĩ phụ trách). Sửa đúng vết đang mở: mã vết, bệnh nhân, ảnh, số đo, đánh giá, đợt và buổi điều trị giữ nguyên.
// Vị trí là văn bản tự do như khi thêm vết (B04). Lưu cần xác nhận; quyền và kiểm tra nằm ở store (updateWound).
export default function WoundEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, me, updateWound } = useStore();
  const { wound, patient } = useLookups();
  const w = wound(id);
  const p = patient(w?.patientId);
  // Giai đoạn B (CN1 H9): chỉ bác sĩ phụ trách sửa vị trí vết.
  const canView = useCanManage(p);
  // 09/12/2026: vị trí chọn bằng sơ đồ cơ thể và danh mục (cùng bộ chọn với tạo vết), thêm mô tả phân biệt. Vết cũ chỉ có chữ thì chọn lại.
  const baseText = w?.locationCode ? locationText(w.locationCode) : '';
  // 15/12/2026: bỏ sơ đồ cơ thể; chọn nhóm vùng rồi vị trí cụ thể và bên (cùng danh mục với màn "Vị trí vết thương").
  // Mô tả cũ (vết lưu kèm mô tả phân biệt) giữ nguyên khi chỉ đổi vị trí; vị trí "Khác" dùng tên nhập tay.
  const savedDetail = w?.locationCode && w.location.startsWith(`${baseText} · `) ? w.location.slice(baseText.length + 3) : '';
  const [draft, setDraft] = useState<SiteDraft>(() => locationToDraft(w?.locationCode, savedDetail));
  const picked = draftToLocation(draft);
  const loc: Partial<LocationCode> = picked?.loc ?? {};
  const detail = picked ? (isOtherSite(picked.loc.site) ? picked.detail : isOtherSite(w?.locationCode?.site) ? '' : savedDetail) : '';
  const setLoc = (d: SiteDraft) => { setDraft(d); setError(null); };
  const complete = !locationProblem(loc);
  const location = complete ? woundLocationText(loc as LocationCode, detail) : (w?.location ?? '');
  const dupes = w && complete ? sameLocationWounds(data.wounds, w.patientId, loc as LocationCode, w.id, detail) : [];
  const [group, setGroup] = useState(w?.group ?? '');
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const sameCode = (a: Partial<LocationCode>, b?: LocationCode) => !!b && a.region === b.region && a.site === b.site && a.side === b.side;
  const codeChanged = !!w && complete && !sameCode(loc, w.locationCode);
  const locationChanged = !!w && complete && (location !== w.location || codeChanged);
  const groupChanged = !!w && group.trim() !== (w.group ?? '');
  const dirty = locationChanged || groupChanged;
  const allowLeave = useDiscardGuard(dirty && !busy);
  // Mở thẳng bằng đường dẫn (không có màn trước) thì về màn gốc thay vì không đi đâu.
  const leave = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/wounds/[id]', params: { id: (id ?? '') } }));

  if (!w || !p) return <NoAccess notFound />;
  if (!canView || me?.role !== 'doctor') return <NoAccess />;
  if (p.archivedAt) {
    return (
      <Screen header={<Header back title="Chỉnh sửa vị trí" />}>
        <Notice icon="archive-outline">Hồ sơ đã lưu trữ, chỉ xem được. Khôi phục hồ sơ trước khi sửa vết thương.</Notice>
        <Button label="Quay lại" variant="secondary" onPress={() => leave()} />
      </Screen>
    );
  }

  const doSave = async (patch: { location?: string; group?: string; locationCode?: LocationCode }) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setFailure(null);
    try {
      await updateWound(w.id, patch);
      allowLeave();
      notify('Đã lưu vị trí', `${w.code} giữ nguyên mã vết, ảnh, số đo và lịch sử điều trị.`);
      leave();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : String(e));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const save = () => {
    if (saving.current) return;
    const patch: { location?: string; group?: string; locationCode?: LocationCode } = {};
    if (locationChanged) {
      const why = woundLocationProblem(loc, detail, dupes);
      if (why) return setError(why);
      if (location !== w.location) {
        const r = validateWoundLocation(location, w);
        if (!r.value) return setError(r.error ?? null);
        patch.location = r.value;
      }
      patch.locationCode = loc as LocationCode;
    }
    if (groupChanged) patch.group = group.trim();
    setError(null);
    const lines = [
      patch.location ? `Vị trí: "${w.location}" thành "${patch.location}".` : '',
      patch.group !== undefined ? `Nhóm tổn thương: "${w.group ?? 'chưa ghi'}" thành "${patch.group || 'chưa ghi'}".` : '',
      'Đây là sửa thông tin của cùng vết thương; ảnh, số đo, đánh giá và buổi điều trị vẫn gắn với vết này.',
    ].filter(Boolean);
    confirm(`Lưu thay đổi cho ${w.code}?`, lines.join('\n'), () => { void doSave(patch); }, 'Lưu thay đổi');
  };

  // Stage 9A (bố cục riêng): thanh ngữ cảnh đã ghi mã vết và vị trí đang lưu nên bỏ dòng phụ đề trùng;
  // dòng "Vị trí đang lưu" giữ ngay trên ô để so khi sửa (yêu cầu WD-02). Lỗi lưu nằm ngay trên nút.
  return (
    <Screen
      header={<Header back title="Chỉnh sửa vị trí" />}
      footer={
        <View style={{ gap: 8 }}>
          {failure && <Notice tone="red" icon="alert-circle-outline">{`Chưa lưu được: ${failure}`}</Notice>}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button style={{ flex: 1 }} label="Hủy" variant="secondary" disabled={busy} onPress={() => leave()} />
            <Button style={{ flex: 1 }} label="Lưu" icon="save-outline" loading={busy} disabled={!dirty} onPress={save} />
          </View>
        </View>
      }>
      <ClinicalContext patient={p} wound={w} />
      <SectionTitle>Vị trí và nhóm tổn thương</SectionTitle>
      <Card style={{ gap: 14 }}>
        <InfoRow label="Vị trí đang lưu" value={w.location} />
        <AreaGrid value={draft.area} onPick={(a) => setLoc(a === draft.area ? draft : { area: a })} />
        {draft.area ? <SitePanel draft={draft} onChange={setLoc} /> : null}
        {dupes.length ? <Notice icon="copy-outline">{`Vị trí này đã có ${dupes.map((x) => x.code).join(', ')}. Vẫn lưu được; mỗi vết giữ mã riêng.`}</Notice> : null}
        {error ? <Notice>{error}</Notice> : null}
        <Field label="Nhóm tổn thương" optional value={group} onChangeText={setGroup} hint="Để trống nếu chưa ghi" />
      </Card>
    </Screen>
  );
}
