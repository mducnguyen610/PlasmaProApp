/**
 * Một màn duy nhất sau khi lưu phiếu, thay "Kết quả lần khám" và "Tóm tắt diễn biến": ảnh lần trước cạnh lần này,
 * thay đổi diện tích, nhận định của bác sĩ, phác đồ (chỉ bản đầy đủ) và các mục đổi so với phiếu trước.
 * Mốc là bộ ảnh của phiếu này, kể cả khi bổ sung một phiếu cũ: không dùng số đo của lần khám mới hơn.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { PatientShareCard } from '@/components/assessment/PatientShareCard';
import { MoreMenu, type MenuItem } from '@/components/base/MoreMenu';
import { ChangeSummary, PhotoPair } from '@/components/images/PhotoPair';
import { WoundPlanCard } from '@/components/plan/PlanCard';
import { Text } from '@/components/base/Text';
import { BottomActionBar, Button, Card, Header, MainCard, Muted, Screen, SectionTitle } from '@/components/base/ui';
import { VisitAreaChart } from '@/components/wound/WoundVisits';
import { recordDay } from '@/lib/roles/activityGroups';
import { areaMethodText } from '@/lib/wound/areaLabel';
import { changedResults, type CriteriaAssessment } from '@/lib/assessment/criteriaAssessment';
import { catalogAt } from '@/lib/assessment/criteriaCatalog';
import { evaluationsOf } from '@/lib/assessment/evaluationView';
import { formatAreaDisplay } from '@/lib/naming';
import { useStore } from '@/lib/store';
import type { Evaluation, Patient, Wound } from '@/lib/types';
import { features } from '@/lib/variant';
import { compareText, photoVisits, visitSummary, woundVisits } from '@/lib/wound/visits';
import { changeLine, pairDay } from '@/lib/wound/woundPage';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { C, size, space, T } from '@/theme';

export function SavedResult({
  evaluation: e,
  assessment: a,
  patient: p,
  wound: w,
  canCapture,
  warning,
  survey,
}: {
  evaluation: Evaluation;
  assessment: CriteriaAssessment;
  patient: Patient;
  wound: Wound;
  canCapture: boolean;
  warning?: ReactNode;
  survey?: ReactNode;
}) {
  const { data } = useStore();
  const today = useActivityDay();
  const [chart, setChart] = useState(true);
  const images = data.images.filter((i) => i.woundId === w.id && i.patientId === p.id);
  const all = woundVisits(w.id, images, data.evaluations, data.visits ?? []);
  const at = all.findIndex((v) => v.evaluationIds.includes(e.id));
  const history = at < 0 ? [] : all.slice(0, at + 1);
  const current = history.at(-1),
    previous = history.at(-2);
  const shots = photoVisits(history, images);
  const mine = shots.find((s) => s.visit === current),
    before = shots.find((s) => s.visit === previous);
  const first = history.length > 2 ? visitSummary(history).first : null;
  // Phiếu gần nhất của các lần khám trước lần này.
  const prior = evaluationsOf(data, w.id).find(
    (x) => x.id !== e.id && x.criteria && history.slice(0, -1).some((v) => v.evaluationIds.includes(x.id)),
  );
  const changed = changedResults(catalogAt(data, a.catalogVersion) ?? undefined, a, prior?.criteria);
  const open = (key: string, anh: string) =>
    router.push({ pathname: '/visits/[visitKey]', params: { visitKey: key, patientId: p.id, woundId: w.id, anh } });
  const side = (s: NonNullable<typeof mine>, label: string) => ({
    image: s.primary,
    label,
    area: s.visit.areaCm2 == null ? 'Chưa đo' : formatAreaDisplay(s.visit.areaCm2),
    onPress: () => open(s.visit.key, s.primary.id),
  });
  const day = (v: { date: string }) => recordDay(v.date, today);
  const line = current ? changeLine(current, previous) : null;
  const menu: MenuItem[] = [
    ...(canCapture
      ? [
          {
            label: 'Chụp vết khác',
            icon: 'camera-outline' as const,
            onPress: () => router.replace({ pathname: '/patients/[id]', params: { id: p.id, chup: '1' } }),
          },
        ]
      : []),
    {
      label: 'Về hồ sơ bệnh nhân',
      icon: 'person-outline',
      onPress: () => router.replace({ pathname: '/patients/[id]', params: { id: p.id } }),
    },
  ];
  return (
    <Screen
      header={
        <Header
          back
          title="Đã lưu đánh giá"
          titleTestID="da-luu-phieu"
          identity={{ patient: p, location: doctorWoundName(w, data) }}
          rightInline
          right={<MoreMenu title="Đã lưu đánh giá" testID="menu-da-luu" items={menu} />}
        />
      }
      footer={
        <BottomActionBar>
          <Button
            variant="secondary"
            label="Về vết thương"
            onPress={() => router.dismissTo({ pathname: '/wounds/[id]', params: { id: w.id } })}
          />
          <Button label="Bệnh nhân tiếp theo" onPress={() => router.navigate('/doctor/patients')} />
        </BottomActionBar>
      }
    >
      <View testID="ket-qua-lan-kham" style={{ gap: space.l }}>
        {warning}
        <MainCard
          photo={
            mine ? (
              <PhotoPair
                items={[
                  ...(before ? [side(before, pairDay(day(before.visit), today))] : []),
                  side(mine, pairDay(day(mine.visit), today)),
                ]}
              />
            ) : null
          }
        >
          {line ? (
            <ChangeSummary
              line={line.number ? { ...line, sub: 'so với lần trước' } : line}
              visits={history}
              expanded={chart}
              onToggle={() => setChart(!chart)}
              notes={[
                first &&
                  first.kind !== 'insufficient' &&
                  first.kind !== 'no_baseline' &&
                  `${compareText(first)} so với lần đầu`,
                areaMethodText(current?.areaMethod),
              ]}
            />
          ) : (
            <Muted>Chưa xác định được lần khám của phiếu này.</Muted>
          )}
          {chart && current ? <VisitAreaChart visits={history} selectedKey={current.key} patientId={p.id} /> : null}
        </MainCard>
        {features.plan ? <WoundPlanCard patient={p} wound={w} /> : null}
        {/* Chỉ bản đầy đủ có vai bệnh nhân. canCapture: phiếu đang hiệu lực của bác sĩ phụ trách. */}
        {features.plan && canCapture ? <PatientShareCard evaluation={e} /> : null}
        <Card testID="thay-doi-phieu" style={{ gap: space.xs }}>
          {prior ? <SectionTitle>So với phiếu trước</SectionTitle> : null}
          {!prior ? null : changed === null ? (
            <Muted>Phiếu trước dùng bộ tiêu chí khác nên không so từng mục.</Muted>
          ) : changed.length === 0 ? (
            <Muted>Không có mục nào đổi.</Muted>
          ) : (
            changed.map((x) => (
              <View
                key={x.id}
                accessible
                accessibilityLabel={`${x.label}: trước ${x.before}, nay ${x.after}`}
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  columnGap: space.s,
                  minHeight: 44,
                  borderBottomWidth: 1,
                  borderBottomColor: C.divider,
                  paddingVertical: space.xs,
                }}
              >
                <Text style={{ flexGrow: 1, color: C.text }}>{x.label}</Text>
                <View
                  style={{ flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs }}
                >
                  <Text style={{ color: C.textSoft, fontSize: T.small }}>{x.before}</Text>
                  <Ionicons name="arrow-forward" size={size.icon.s} color={C.textSoft} />
                  <Text style={{ color: C.text, fontWeight: '700' }}>{x.after}</Text>
                </View>
              </View>
            ))
          )}
          <Pressable
            testID="xem-ca-phieu"
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })}
            style={({ pressed }) => ({
              minHeight: 44,
              flexDirection: 'row',
              alignItems: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ flex: 1, color: C.primary, fontWeight: '600' }}>Xem cả phiếu</Text>
            <Ionicons name="chevron-forward" size={size.icon.s} color={C.primary} />
          </Pressable>
        </Card>
        {survey}
      </View>
    </Screen>
  );
}
