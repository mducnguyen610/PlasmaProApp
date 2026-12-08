import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useDept } from '@/components/assessment/useDept';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Empty, Header, Muted, Notice, Screen, TextLink } from '@/components/ui';
import { canManagePatient } from '@/lib/access';
import { DEMO_NOTE } from '@/lib/deptTemplate';
import { fmtDate } from '@/lib/format';
import { useLookups, useStore } from '@/lib/store';
import { C, T } from '@/theme';

/**
 * 08/12/2026: Mẫu của khoa. Tên khoa, danh sách mẫu, "+ Tạo mẫu". Mỗi mẫu: tên, số tiêu chí đang dùng, "Dùng mẫu";
 * bác sĩ có quyền cấu hình thấy thêm "Chỉnh sửa". Mở từ trang Đánh giá (chưa chọn vết) hoặc sau khi chọn vết (woundId giữ sẵn).
 */
export default function DeptTemplates() {
  const { woundId } = useLocalSearchParams<{ woundId?: string }>();
  const { data, me } = useStore();
  const { wound, patient } = useLookups();
  const dept = useDept();
  const [pickFor, setPickFor] = useState<string | null>(null);
  if (me?.role !== 'doctor') return <NoAccess />;
  const w = woundId ? wound(woundId) : undefined;
  const p = patient(w?.patientId);
  const mine = data.patients.filter((x) => canManagePatient(me, x) && !x.archivedAt);
  const openWounds = data.wounds.filter((x) => mine.some((y) => y.id === x.patientId) && x.status !== 'closed');
  const codeOf = (id: string) => { const x = wound(id); return `${patient(x?.patientId)?.code ?? ''} · ${x?.code ?? ''}`; };
  const use = (templateId: string, target?: string) => {
    if (target) router.push({ pathname: '/dept-assess/[woundId]', params: { woundId: target, templateId } });
    else setPickFor(pickFor === templateId ? null : templateId);
  };
  const catalogLabel = (id: string) => dept.catalog.find((c) => c.id === id)?.label ?? id;
  return (
    <Screen header={<Header back title="Mẫu của khoa" subtitle={dept.code ? dept.name : 'Chưa gắn khoa'} />}>
      {!dept.code ? <Notice icon="information-circle-outline">Tài khoản chưa gắn mã khoa nên chưa dùng được mẫu của khoa. Quản trị gắn khoa cho tài khoản.</Notice> : <>
        {w && p ? <Notice tone="blue" icon="clipboard-outline">{`Đánh giá cho ${p.code} · ${w.code} · ${w.location}`}</Notice> : null}
        <Card style={{ gap: 4 }} testID="thong-tin-khoa">
          <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{dept.name}</Text>
          <Muted>{`Mã khoa ${dept.code} · ${dept.templates.length} mẫu · danh mục ${dept.catalog.length} tiêu chí`}</Muted>
          <Muted>{dept.canEdit ? 'Bạn có quyền tạo và chỉnh sửa mẫu dùng chung của khoa.' : 'Bạn dùng được mẫu của khoa. Quyền tạo, chỉnh sửa mẫu do quản trị cấp.'}</Muted>
        </Card>
        {dept.canEdit ? <Button label="+ Tạo mẫu" onPress={() => router.push('/dept-template-edit')} /> : null}
        {dept.templates.length === 0 ? <Card><Empty icon="albums-outline" text={dept.canEdit ? 'Khoa chưa có mẫu. Bấm "+ Tạo mẫu" để tạo mẫu đầu tiên.' : 'Khoa chưa có mẫu.'} /></Card> : null}
        {dept.templates.map((t) => (
          <Card key={t.id} testID={`mau-${t.name}`} style={{ gap: 6 }}>
            <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{t.name}</Text>
            <Muted>{`${t.criteriaIds.length} tiêu chí đang dùng · phiên bản ${t.version} · cập nhật ${fmtDate(t.updatedAt.slice(0, 10))}`}</Muted>
            <Text style={{ color: C.textBody, fontSize: T.small }}>{t.criteriaIds.map(catalogLabel).join(', ')}</Text>
            <Button label="Dùng mẫu" icon="clipboard-outline" onPress={() => use(t.id, w?.id)} />
            {dept.canEdit ? <View style={{ alignItems: 'center' }}><TextLink label="Chỉnh sửa" accessibilityLabel={`Chỉnh sửa ${t.name}`} onPress={() => router.push({ pathname: '/dept-template-edit', params: { id: t.id } })} /></View> : null}
            {!w && pickFor === t.id ? <View style={{ gap: 6 }} testID="chon-vet-dung-mau">
              <Muted>Chọn vết thương cần đánh giá:</Muted>
              {openWounds.map((x) => <Button key={x.id} variant="secondary" label={`${codeOf(x.id)} · ${x.location}`} onPress={() => use(t.id, x.id)} />)}
              {openWounds.length === 0 ? <Muted>Không có vết thương phù hợp.</Muted> : null}
            </View> : null}
          </Card>
        ))}
        <Muted>{DEMO_NOTE}</Muted>
      </>}
    </Screen>
  );
}
