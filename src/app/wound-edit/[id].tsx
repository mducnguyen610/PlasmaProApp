import { confirm, notify, success } from '@/lib/dialog';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { space } from '@/theme';

import { NoAccess, useCanManage } from '@/components/roles/Guard';
import { useDiscardGuard } from '@/components/base/useDiscardGuard';
import { Section, BottomActionBar, Button, Card, Field, Header, InfoRow, Notice, Screen } from '@/components/base/ui';
import { validateWoundLocation } from '@/lib/patient/patientRecord';
import { SiteChooser } from '@/components/wound/WoundSitePicker';
import { locationProblem, locationText, type LocationCode } from '@/lib/assessment/clinicalCatalog';
import {
  DETAIL_MAX,
  woundShortName,
  sameLocationWounds,
  woundLocationProblem,
  woundLocationText,
} from '@/lib/wound/woundLocation';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { draftToLocation, isOtherSite, locationToDraft, type SiteDraft } from '@/lib/wound/woundSites';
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
  // Vị trí chọn bằng sơ đồ cơ thể và danh mục (cùng bộ chọn với tạo vết), thêm mô tả phân biệt. Vết cũ chỉ có chữ thì chọn lại.
  const baseText = w?.locationCode ? locationText(w.locationCode) : '';
  // Bỏ sơ đồ cơ thể; chọn nhóm vùng rồi vị trí cụ thể và bên (cùng danh mục với màn "Vị trí vết thương").
  // Mô tả cũ (vết lưu kèm mô tả phân biệt) giữ nguyên khi chỉ đổi vị trí; vị trí "Khác" dùng tên nhập tay.
  const savedDetail =
    w?.locationCode && w.location?.startsWith(`${baseText} · `) ? w.location.slice(baseText.length + 3) : '';
  const [draft, setDraft] = useState<SiteDraft>(() => locationToDraft(w?.locationCode, savedDetail));
  const [note, setNote] = useState(isOtherSite(w?.locationCode?.site) ? '' : savedDetail);
  const picked = draftToLocation(draft);
  const loc: Partial<LocationCode> = picked?.loc ?? {};
  const detail = picked ? (isOtherSite(picked.loc.site) ? picked.detail : note) : '';
  const setLoc = (d: SiteDraft) => {
    setDraft(d);
    setError(null);
  };
  const complete = !locationProblem(loc);
  const location = complete ? woundLocationText(loc as LocationCode, detail) : (w?.location ?? '');
  const dupes = w && complete ? sameLocationWounds(data.wounds, w.patientId, loc as LocationCode, w.id, detail) : [];
  const [group, setGroup] = useState(w?.group ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const sameCode = (a: Partial<LocationCode>, b?: LocationCode) =>
    !!b &&
    a.region === b.region &&
    a.site === b.site &&
    a.side === b.side &&
    a.surface === b.surface &&
    a.digit === b.digit;
  const codeChanged = !!w && complete && !sameCode(loc, w.locationCode);
  const locationChanged = !!w && complete && (location !== w.location || codeChanged);
  const groupChanged = !!w && group.trim() !== (w.group ?? '');
  const dirty = locationChanged || groupChanged;
  const allowLeave = useDiscardGuard(dirty && !busy);
  // Khi rời hẳn trang, trình duyệt không chuyển sự kiện qua bộ điều hướng của ứng dụng.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'web' || !dirty || busy) return;
      const warn = (event: BeforeUnloadEvent) => {
        event.preventDefault();
        event.returnValue = true;
      };
      window.addEventListener('beforeunload', warn);
      return () => window.removeEventListener('beforeunload', warn);
    }, [dirty, busy]),
  );
  // Mở thẳng bằng đường dẫn (không có màn trước) thì về màn gốc thay vì không đi đâu.
  const leave = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/wounds/[id]', params: { id: id ?? '' } });

  if (!w || !p) return <NoAccess notFound />;
  if (!canView || me?.role !== 'doctor') return <NoAccess />;
  if (p.archivedAt) {
    return (
      <Screen
        header={
          <Header
            help="position"
            back
            identity={{ patient: p, location: doctorWoundName(w, data) }}
            title="Sửa vị trí"
          />
        }
      >
        <Notice tone="gray" icon="archive-outline">
          Hồ sơ đã lưu trữ, chỉ xem được. Khôi phục hồ sơ trước khi sửa vết thương.
        </Notice>
        <Button label="Quay lại" variant="secondary" onPress={() => leave()} />
      </Screen>
    );
  }

  const doSave = async (patch: { location?: string; group?: string; locationCode?: LocationCode }) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await updateWound(w.id, patch);
      allowLeave();
      success('Đã lưu vị trí', 'Ảnh, số đo và lịch sử điều trị được giữ nguyên.');
      leave();
    } catch (e) {
      notify('Chưa lưu được vị trí', e instanceof Error ? e.message : String(e), () => void doSave(patch));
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
      patch.location
        ? `Vị trí: đổi “${woundShortName(w)}” thành “${woundShortName({ location: patch.location, locationCode: patch.locationCode })}”.`
        : '',
      patch.group !== undefined
        ? `Nhóm tổn thương: đổi “${w.group ?? 'chưa ghi'}” thành “${patch.group || 'chưa ghi'}”.`
        : '',
      'Ảnh, số đo, đánh giá và phiên điều trị vẫn gắn với vết này.',
    ].filter(Boolean);
    confirm(
      `Lưu thay đổi cho ${doctorWoundName(w, data)}?`,
      lines.join('\n'),
      () => {
        void doSave(patch);
      },
      'Lưu thay đổi',
    );
  };

  // Stage 9A (bố cục riêng): thanh ngữ cảnh đã ghi vị trí đang lưu nên bỏ dòng phụ đề trùng;
  // dòng "Vị trí đang lưu" giữ ngay trên ô để so khi sửa (yêu cầu WD-02). Lỗi lưu nằm ngay trên nút.
  return (
    <Screen
      header={
        <Header help="position" back identity={{ patient: p, location: doctorWoundName(w, data) }} title="Sửa vị trí" />
      }
      footer={
        <View style={{ gap: space.s }}>
          <BottomActionBar>
            <Button label="Hủy" variant="secondary" disabled={busy} onPress={() => leave()} />
            <Button label="Lưu" icon="save-outline" loading={busy} disabled={!dirty} onPress={save} />
          </BottomActionBar>
        </View>
      }
    >
      <Section title="Vị trí và nhóm tổn thương">
        <Card flat style={{ gap: space.m }}>
          <InfoRow label="Vị trí đang lưu" value={doctorWoundName(w, data)} />
          <SiteChooser draft={draft} onChange={setLoc} />
          {picked && !isOtherSite(picked.loc.site) && (
            <Field
              label="Mô tả phân biệt"
              optional
              value={note}
              onChangeText={(text) => {
                setNote(text);
                setError(null);
              }}
              placeholder="Ví dụ cách mắt cá 3 cm"
              maxLength={DETAIL_MAX}
            />
          )}
          {dupes.length ? (
            <Notice icon="copy-outline">{`Vết cùng vị trí: ${dupes.map((x) => doctorWoundName(x, data)).join(', ')}. Thêm mô tả để phân biệt.`}</Notice>
          ) : null}
          {error ? <Notice>{error}</Notice> : null}
          <Field label="Nhóm tổn thương" optional value={group} onChangeText={setGroup} hint="Để trống nếu chưa ghi" />
        </Card>
      </Section>
    </Screen>
  );
}
