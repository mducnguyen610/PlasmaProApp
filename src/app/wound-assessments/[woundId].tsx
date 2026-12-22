import { confirmDanger, notify } from '@/lib/dialog';
/**
 * 08/12/2026 (chỉnh UI ba nhóm): màn "Xem đánh giá" của một vết. Trả lời "Kết quả gần nhất là gì và đã thay đổi ra sao?".
 * Mở màn này không tạo phiếu nào. Từ trên xuống: đánh giá gần nhất (lượt khám và tên mẫu, chạm đọc phiếu),
 * phiếu nháp của chính bác sĩ (lần khám, bước, giờ lưu),
 * "Thêm đánh giá mới", rồi lịch sử phiếu. Biểu đồ diện tích vẫn ở hồ sơ vết.
 * Quyền: bác sĩ phụ trách thêm phiếu và mở nháp; bác sĩ khác chỉ xem; bệnh nhân chỉ thấy phiếu được phép xem, không thấy nháp.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';

import { NoAccess, useCanView } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Header, Muted, Screen } from '@/components/ui';
import { customSummary } from '@/lib/deptTemplate';
import { assessmentPages, catalogAt, currentCatalog } from '@/lib/criteriaCatalog';
import { criteriaSummary } from '@/lib/criteriaAssessment';
import { isHistoricalSource } from '@/lib/captureSet';
import { draftsOf } from '@/lib/evaluationDraft';
import { evaluationsOf, evaluationWhen, scaleName, scaleOf, totalOf } from '@/lib/evaluationView';
import { recordMoment } from '@/lib/activityGroups';
import { useActivityDay } from '@/components/ActivityHeading';
import { PWAT_MAX } from '@/lib/pwat';
import { useLookups, useStore } from '@/lib/store';
import { woundShortName } from '@/lib/woundLocation';
import { C, numeric, radius, T } from '@/theme';

export default function WoundAssessments() {
  const { woundId } = useLocalSearchParams<{ woundId: string }>();
  const { data, me, discardEvaluationDraft } = useStore();
  const { wound, patient, account } = useLookups();
  const today = useActivityDay();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canView = useCanView(p);
  if (!w || !p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;
  const isDoctor = me?.role === 'doctor';
  const isOwner = isDoctor && p.doctorId === me?.id;
  const canEdit = isOwner && !p.archivedAt && w.status !== 'closed';
  const all = evaluationsOf(data, w.id).filter((e) => isDoctor || e.visibleToPatient);
  const last = all[0];
  const drafts = isOwner ? draftsOf(data, w.id, me?.id) : [];
  const draft = drafts.find(d => !isHistoricalSource(data, d));
  const draftCaption = (item: typeof drafts[number]) => {
    const visitId = item.visitId ?? data.images.find(im => im.id === item.imageId && im.woundId === w.id)?.visitId;
    const visit = data.visits?.find(v => v.id === visitId && v.patientId === item.patientId);
    const form = item.criteria;
    const count = form ? assessmentPages(catalogAt(data, form.version) ?? currentCatalog(data)).length : 0;
    const step = form ? form.step >= count ? 'Xem lại' : `Bước\u00a0${form.step + 1}/${count}` : '';
    const title = visit?.code ?? (item.imageId || 'Phiếu đánh giá');
    return { title, step, when: recordMoment(item.updatedAt, today) };
  };
  const openEval = (id: string) => router.push({ pathname: '/evaluations/[id]', params: { id } });
  const blocked = p.archivedAt ? 'Hồ sơ đã lưu trữ, chỉ xem.' : w.status === 'closed' ? 'Vết đã kết thúc theo dõi. Mở lại theo dõi trước.' : 'Chỉ bác sĩ phụ trách thêm được đánh giá.';
  const lastTotal = last && !isDoctor ? totalOf(last) : null;
  const dropDraft = (draft: typeof drafts[number], title: string, when: string) => confirmDanger('Bỏ phiếu nháp?', `Phiếu nháp “${title}” của ${w.code}, ${when}, sẽ bị xóa. Thao tác này không thể hoàn tác.`, async () => {
    try { await discardEvaluationDraft(draft.id); } catch (e) { notify('Chưa bỏ được phiếu nháp', e instanceof Error ? e.message : String(e)); }
  }, 'Bỏ nháp', 'Giữ nháp');

  return (
    <Screen header={<Header back title="Xem đánh giá" identity={{ patient: p.code, wound: w.code, location: woundShortName(w) }} />}
      footer={isDoctor ? <Button label="Thêm đánh giá mới" icon="add" variant={draft ? 'secondary' : 'primary'} disabled={!canEdit} reason={canEdit ? undefined : blocked}
        onPress={() => router.push({ pathname: '/new-evaluation/[woundId]', params: { woundId: w.id } })} /> : null}>
      {/* Đánh giá gần nhất: chạm để đọc phiếu đã hoàn tất. */}
      {last ? (
        <Pressable testID="danh-gia-gan-nhat" accessibilityRole="button" onPress={() => isDoctor ? openEval(last.id) : router.push({ pathname: '/wound-history/[woundId]/ban-ghi/[recordId]', params: { woundId: w.id, recordId: last.id, loai: 'danh-gia' } })}
          accessibilityLabel={`Đánh giá gần nhất ${evaluationWhen(data, last, today)}, ${scaleName(last, data)}${lastTotal !== null ? `, ${lastTotal} điểm` : ''}. Xem phiếu đã hoàn tất`}
          style={({ pressed }) => ({ borderRadius: radius.m, borderWidth: 1, borderColor: C.sectionBorder, backgroundColor: pressed ? C.primarySoft : C.sectionHeaderBg, padding: 16, gap: 6 })}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Đánh giá gần nhất</Text>
          <Text style={[{ color: C.textBody }, numeric]}>{evaluationWhen(data, last, today)}</Text>
          <View style={{ height: 1, backgroundColor: C.sectionBorder, marginVertical: 4 }} />
          {!isDoctor && scaleOf(last) === 'pwat' ? <View style={{ alignItems: 'center', gap: 2 }}>
            <Text testID="tong-diem-gan-nhat" style={[{ color: C.primary, fontWeight: '700', fontSize: lastTotal !== null ? T.stat : T.titleM }, numeric]}>{lastTotal !== null ? `${lastTotal}/${PWAT_MAX} điểm` : 'Chưa đủ tiêu chí để tính tổng'}</Text>
            <Text style={{ color: C.textSoft }}>{scaleName(last, data)}</Text>
          </View> : <View style={{ gap: 2 }}>
            {!last.criteria && <Text style={{ color: C.navy, fontWeight: '700' }}>{scaleName(last, data)}</Text>}
            {last.criteria ? <Muted>{criteriaSummary(last.criteria, catalogAt(data, last.criteria.catalogVersion)?.label)}</Muted> : last.custom ? <Muted>{customSummary(last.custom)}</Muted> : scaleOf(last) === 'legacy' ? <Muted>Phiếu theo danh mục cũ.</Muted> : null}
          </View>}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 32 }}>
            <Text style={{ color: C.primary, fontWeight: '700', flexShrink: 1 }}>Xem phiếu đã hoàn tất</Text>
            <Ionicons name="chevron-forward" size={16} color={C.primary} />
          </View>
        </Pressable>
      ) : <Card><Muted>Chưa có phiếu đánh giá đã hoàn tất.</Muted></Card>}

      {drafts.map(item => {
        const old = isHistoricalSource(data, item);
        const { title, step, when } = draftCaption(item);
        const action = old ? 'Xem phiếu nháp cũ' : 'Tiếp tục phiếu đánh giá nháp';
        const enabled = old || canEdit;
        const detail = [when, step].filter(Boolean).join(' · ');
        return <Card key={item.id} testID={old ? 'the-nhap-cu' : 'the-phieu-nhap'}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingRight: 6 }}>
          <Pressable testID={`mo-nhap-${item.id}`} accessibilityRole="button" disabled={!enabled}
            accessibilityLabel={`${enabled ? action : 'Phiếu nháp'}, ${title}, ${detail}`}
            onPress={() => router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: item.id } })}
            style={({ pressed }) => ({ flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10, opacity: pressed ? 0.65 : 1 })}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{title}</Text>
                {old ? <Chip label="Ảnh cũ · Chỉ xem" icon="lock-closed-outline" tone="gray" />
                  : <Chip label="Nháp" icon="create-outline" tone="amber" />}
              </View>
              <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{detail}</Text>
              {!item.criteria && !old ? <Muted>Nháp revPWAT cũ. Khi tiếp tục, phiếu sẽ dùng danh mục chung.</Muted> : null}
            </View>
            {enabled ? <Ionicons name="chevron-forward" size={18} color={C.textSoft} /> : null}
          </Pressable>
          {!old && canEdit ? <Pressable accessibilityRole="button" accessibilityLabel={`Bỏ phiếu nháp ${title}, ${when}`}
            testID={`bo-nhap-${item.id}`} onPress={() => dropDraft(item, title, when)}
            style={({ pressed }) => ({ width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: C.divider, opacity: pressed ? 0.6 : 1 })}>
            <Ionicons name="trash-outline" color={C.textSoft} size={20} />
          </Pressable> : null}
        </Card>;
      })}

      {all.length > 0 ? (
        <Card testID="lich-su-danh-gia" style={{ gap: 0 }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM, paddingBottom: 4 }}>{`Lịch sử đánh giá (${all.length})`}</Text>
          {all.map((e, i) => {
            const t = isDoctor ? null : totalOf(e);
            return (
              <Pressable key={e.id} testID={`dong-danh-gia-${e.id}`} accessibilityRole="button" onPress={() => isDoctor ? openEval(e.id) : router.push({ pathname: '/wound-history/[woundId]/ban-ghi/[recordId]', params: { woundId: w.id, recordId: e.id, loai: 'danh-gia' } })}
                accessibilityLabel={`${evaluationWhen(data, e, today)}, ${scaleName(e, data)}${t !== null ? `, ${t} điểm` : ''}. Mở phiếu`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
                <Ionicons name="document-text-outline" size={20} color={C.primary} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{evaluationWhen(data, e, today)}</Text>
                  <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${scaleName(e, data)}${t !== null ? ` · ${t}/${PWAT_MAX}` : !isDoctor && scaleOf(e) === 'pwat' ? ' · chưa đủ tiêu chí' : ''} · ${account(e.doctorId)?.name ?? 'Bác sĩ'}`}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
              </Pressable>
            );
          })}
        </Card>
      ) : null}
    </Screen>
  );
}
