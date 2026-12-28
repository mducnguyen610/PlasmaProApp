/**
 * Màn Phác đồ của một vết (chỉ bản đầy đủ), mở từ thẻ phác đồ ở trang vết thương. Mọi thao tác phác đồ nằm ở ProtocolTab:
 * đổi thông số, gia hạn, tạm dừng, kết thúc, tạo mới, hoãn hoặc hủy buổi, phác đồ cũ.
 * Hàng ảnh trên cùng là căn cứ để giữ hoặc đổi thông số.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { NoAccess, useCanView } from '@/components/roles/Guard';
import { ChangeSummary } from '@/components/images/PhotoPair';
import { ProtocolTab } from '@/components/plan/ProtocolTab';
import { Card, Header, Notice, WoundPhoto } from '@/components/base/ui';
import { useWoundVisits } from '@/components/wound/WoundVisits';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound } from '@/lib/types';
import { changeLine, firstAndLatest } from '@/lib/wound/woundPage';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { radius, space } from '@/theme';

export default function WoundPlanScreen() {
  const { woundId } = useLocalSearchParams<{ woundId: string }>();
  const { me } = useStore();
  const { wound, patient } = useLookups();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canView = useCanView(p);
  if (!w || !p) return <NoAccess notFound />;
  if (!canView || me?.role !== 'doctor') return <NoAccess />;
  return <WoundPlan patient={p} wound={w} canEdit={p.doctorId === me.id && !p.archivedAt} />;
}

function WoundPlan({ patient: p, wound: w, canEdit }: { patient: Patient; wound: Wound; canEdit: boolean }) {
  const { data } = useStore();
  const { visits, images } = useWoundVisits(w);
  const { first, latest } = firstAndLatest(visits, images);
  const area = (x: typeof latest) => (x?.visit.areaCm2 == null ? 'chưa đo' : formatAreaDisplay(x.visit.areaCm2));
  return (
    <ProtocolTab
      patient={p}
      wound={w}
      canEdit={canEdit && w.status !== 'closed'}
      header={<Header back help="plan" title="Phác đồ" identity={{ patient: p, location: doctorWoundName(w, data) }} />}
    >
      {p.archivedAt ? (
        <Notice icon="archive-outline" tone="gray">
          Hồ sơ đã lưu trữ, chỉ xem.
        </Notice>
      ) : null}
      {latest ? (
        <Card
          testID="can-cu-phac-do"
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}
          accessibilityLabel="Mở vết thương xem ảnh và số đo"
          onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: w.id } })}
        >
          {[first, latest].map((x, i) =>
            x ? (
              <WoundPhoto key={i} image={x.primary} style={{ width: 48, height: 64, borderRadius: radius.s }} />
            ) : null,
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <ChangeSummary
              line={changeLine(latest.visit, first?.visit)}
              notes={[first ? `${area(first)}, nay ${area(latest)}` : area(latest)]}
            />
          </View>
        </Card>
      ) : null}
    </ProtocolTab>
  );
}
