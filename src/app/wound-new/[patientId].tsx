/**
 * 15/12/2026 (chọn vị trí trước khi chụp): "Vị trí vết thương" hai bước, thay sơ đồ cơ thể.
 * Bước 1 chọn vùng cơ thể (tự sang Bước 2), Bước 2 chọn vị trí cụ thể và bên, Xác nhận.
 * - ?chup=1 (luồng chụp, vết thương mới): Xác nhận mở thẳng camera; CHƯA tạo vết thương (vị trí đi theo tham số, vết chỉ tạo khi lưu ảnh),
 *   nên hủy chụp không để lại hồ sơ vết rỗng. patientId = 'moi': hồ sơ mới theo mã, tạo khi lưu ảnh.
 * - Không có ?chup (Hồ sơ bệnh nhân → Thêm vết thương): Xác nhận tạo vết thương rồi mở hồ sơ vết.
 * - Trùng vị trí với vết đang theo dõi của cùng bệnh nhân: bảng "Đã có vết thương tại vị trí này" (tiếp tục vết cũ, tạo vết mới, quay lại).
 *   Không tự gộp, không chặn tạo thêm vết cùng vị trí; mỗi vết có mã riêng.
 * Nút quay lại (thanh tiêu đề, phím Back Android) ở Bước 2 về Bước 1, giữ vùng đã chọn để đổi.
 * 16/12/2026 (buổi làm việc với bệnh viện 15/12/2026, mục III): Bước 3 "Nguyên nhân" sau vị trí: nhóm nguyên nhân (8 nhóm, có
 * "Chưa xác định"), loại chi tiết, trạng thái xác nhận, thời điểm khởi phát nếu biết. Hỏi một lần khi tạo vết, không hỏi lại mỗi
 * lần khám; sửa sau ở hồ sơ vết (giữ lịch sử). Ứng dụng không suy nguyên nhân từ ảnh. Quay lại ở Bước 3 về Bước 2.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Sheet } from '@/components/Sheet';
import { BackHandler, Pressable, View } from 'react-native';

import { NoAccess, useCanManage } from '@/components/Guard';
import { CausePicker, type CauseDraft } from '@/components/assessment/AssessmentForm';
import { Text } from '@/components/Text';
import { AreaGrid, DuplicateSheet, SitePanel, SiteProgress } from '@/components/WoundSitePicker';
import { Button, Field, Header, Notice, Screen } from '@/components/ui';
import { causeProblem } from '@/lib/clinicalCatalog';
import { nextPatientCode } from '@/lib/captureRecord';
import { notify } from '@/lib/dialog';
import { todayIso, useLookups, useStore } from '@/lib/store';
import type { Wound } from '@/lib/types';
import { trackedSameLocation, woundLocationText } from '@/lib/woundLocation';
import { draftToLocation, parseOnset, siteDraftProblem, type SiteDraft } from '@/lib/woundSites';
import { C, T } from '@/theme';

export default function WoundLocationScreen() {
  const { patientId, chup, visitId } = useLocalSearchParams<{ patientId: string; chup?: string; visitId?: string }>();
  const { data, me, addWound } = useStore();
  const { patient, imagesOf } = useLookups();
  const capture = chup === '1';
  const isNew = capture && patientId === 'moi';
  const p = isNew ? undefined : patient(patientId);
  const canManage = useCanManage(p);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [cause, setCause] = useState<CauseDraft>({});
  const [calendar, setCalendar] = useState(false);
  const [year, setYear] = useState(Number(todayIso().slice(0, 4)));
  const [onset, setOnset] = useState('');
  const [draft, setDraft] = useState<SiteDraft>({});
  const [dupes, setDupes] = useState<Wound[] | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const backToAreas = () => { setStep(1); setDupes(null); };
  const back = () => { if (step === 3) setStep(2); else backToAreas(); };
  useEffect(() => {
    if (step === 1) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (me?.role !== 'doctor') return <NoAccess />;
  if (!isNew && !p) return <NoAccess notFound />;
  if (p && !canManage) return <NoAccess />;
  if (p?.archivedAt) return <Screen header={<Header back title="Vị trí vết thương" />}><Notice icon="archive-outline">Hồ sơ đã lưu trữ, chỉ xem được.</Notice></Screen>;

  const who = p ? p.code : `${nextPatientCode(data.patients, data.counters.patient).code} (hồ sơ mới)`;
  const problem = siteDraftProblem(draft);
  const on = parseOnset(onset, todayIso());
  const cProblem = causeProblem(cause) ?? on.error;
  const pickArea = (code: string) => {
    // Đổi vùng thì bỏ vị trí, bên đã chọn của vùng cũ.
    setDraft((d) => (d.area === code ? d : { area: code }));
    setTimeout(() => setStep(2), 120);
  };
  const lastImage = (woundId: string) => imagesOf(woundId).filter((i) => i.status !== 'excluded').sort((a, b) => b.captureDate.localeCompare(a.captureDate))[0];

  // Vị trí đã xác nhận (đã qua bảng trùng nếu có): sang Bước 3 Nguyên nhân.
  const proceed = () => { setDupes(null); setStep(3); };
  // Đi tiếp với vị trí và nguyên nhân đã khai báo.
  const finish = async () => {
    const r = draftToLocation(draft);
    if (!r || saving.current || cProblem) return;
    const c = { group: cause.group!, subtype: cause.subtype ?? null, confirmation: cause.confirmation! };
    if (capture) {
      router.push({ pathname: '/guided-capture', params: {
        luong: 'moi', bn: isNew ? 'moi' : p!.id, vung: r.loc.area!, kv: r.loc.region, vt: r.loc.site, ben: r.loc.side, ...(r.detail ? { mt: r.detail } : {}), ...(visitId ? { visitId } : {}),
        ng: c.group, ...(c.subtype ? { ngc: c.subtype } : {}), xn: c.confirmation, ...(on.value ? { kp: on.value } : {}),
      } });
      return;
    }
    saving.current = true; setBusy(true);
    try {
      const w = await addWound(p!.id, woundLocationText(r.loc, r.detail), undefined, r.loc, { cause: c, ...(on.value ? { onsetDate: on.value } : {}) });
      router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
    } catch (e) {
      notify('Chưa thêm được vết thương', e instanceof Error ? e.message : String(e));
    } finally { saving.current = false; setBusy(false); }
  };
  const confirmSite = () => {
    const r = draftToLocation(draft);
    if (!r) return;
    const same = p ? trackedSameLocation(data.wounds, p.id, r.loc, r.detail) : [];
    if (same.length) { setDupes(same); return; }
    proceed();
  };
  const continueExisting = (w: Wound) => {
    setDupes(null);
    if (capture) router.replace({ pathname: '/guided-capture', params: { woundId: w.id, ...(visitId ? { visitId } : {}) } });
    else router.replace({ pathname: '/wounds/[id]', params: { id: w.id } });
  };

  return (
    <Screen header={<Header back title={step === 3 ? 'Nguyên nhân vết thương' : 'Vị trí vết thương'} subtitle={step === 3 ? `${who} · ${draftToLocation(draft) ? woundLocationText(draftToLocation(draft)!.loc, draftToLocation(draft)!.detail) : ''}` : who} onBack={step > 1 ? back : undefined} />}
      footer={step === 2 ? <Button label="Xác nhận vị trí" icon="checkmark" disabled={!!problem} reason={problem ?? undefined} onPress={confirmSite} />
        : step === 3 ? <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Bước trước" icon="chevron-back" variant="ghost" onPress={back} disabled={busy} style={{ maxWidth: '44%' }} />
          <Button label={capture ? 'Tiếp tục chụp' : 'Tạo vết thương'} loading={busy} disabled={!!cProblem} onPress={() => void finish()} style={{ flex: 1 }} />
        </View> : undefined}>
      <SiteProgress step={step} total={3} />
      {step === 1
        ? <AreaGrid value={draft.area} onPick={pickArea} />
        : step === 2 ? <SitePanel draft={draft} onChange={setDraft} />
        : <View style={{ gap: 14 }}>
          <CausePicker value={cause} onChange={setCause} />
          <View>
            <Field testID="thoi-diem-khoi-phat" label="Thời điểm xuất hiện" optional value={onset} onChangeText={setOnset}
              placeholder="MM/YYYY" keyboardType="numbers-and-punctuation" error={on.error} style={{ paddingRight: 52 }} />
            <Pressable accessibilityRole="button" accessibilityLabel="Chọn tháng và năm" style={{ position: 'absolute', top: 30, right: 0, width: 48, height: 48, justifyContent: 'center', alignItems: 'center' }}
              onPress={() => { setYear(Number(on.value?.slice(0, 4) ?? todayIso().slice(0, 4))); setCalendar(true); }}>
              <Ionicons name="calendar-outline" color={C.text} size={22} />
            </Pressable>
          </View>
          <Sheet visible={calendar} title="Thời điểm xuất hiện" onClose={() => setCalendar(false)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Button label="Năm trước" variant="ghost" disabled={year <= 1900} onPress={() => setYear(year - 1)} />
              <Text style={{ fontWeight: '700', color: C.text }}>{year}</Text>
              <Button label="Năm sau" variant="ghost" disabled={year >= Number(todayIso().slice(0, 4))} onPress={() => setYear(year + 1)} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from({ length: 12 }, (_, i) => {
                const month = String(i + 1).padStart(2, '0');
                const future = `${year}-${month}` > todayIso().slice(0, 7);
                return <Pressable key={month} accessibilityRole="button" disabled={future} accessibilityLabel={`Tháng ${i + 1}`}
                  style={{ width: '25%', alignItems: 'center', paddingVertical: 16, opacity: future ? 0.4 : 1 }}
                  onPress={() => { setOnset(`${month}/${year}`); setCalendar(false); }}>
                  <Text style={{ color: C.primary }}>{month}</Text>
                </Pressable>;
              })}
            </View>
          </Sheet>
        </View>}
      {step === 2 ? <View style={{ alignItems: 'center' }}>
        <Text testID="doi-vung" accessibilityRole="button" onPress={backToAreas} style={{ color: C.primary, fontWeight: '600', fontSize: T.small, paddingVertical: 8 }}>Đổi vùng cơ thể</Text>
      </View> : null}
      <DuplicateSheet visible={!!dupes} wounds={dupes ?? []} lastImage={lastImage} busy={busy}
        onContinue={continueExisting} onCreate={() => void proceed()} onClose={() => setDupes(null)} />
    </Screen>
  );
}
