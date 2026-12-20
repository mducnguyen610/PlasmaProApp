import { DoctorHelp } from '@/components/DoctorHelp';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HomeBar, HomeTiles, type HomeTile } from '@/components/HomeShell';
import { MoreMenu } from '@/components/MoreMenu';
import { Text } from '@/components/Text';
import { matchesCode } from '@/lib/patientIdentity';
import { Screen, SearchField, TextLink, Muted, LookupRow, ListCard, LinkRow, SectionTitle } from '@/components/ui';
import { doctorSurveyState, SURVEY_STATUS_LABEL } from '@/lib/criteriaSurvey';
import { doctorTasks } from '@/lib/doctorTasks';
import { doctorInProgress } from '@/lib/inProgress';
import { localDay } from '@/lib/course';
import { useStore } from '@/lib/store';
import { C, radius, space, T } from '@/theme';

// Chỉ lỗi máy dùng số đỏ trên ô chức năng.
const tilesFor = (t: { faults: number }): HomeTile[] => [
  { key: 'patients', title: 'Hồ sơ bệnh nhân', shortTitle: 'Hồ sơ', icon: 'people-outline', href: '/doctor/patients' },
  { key: 'images', title: 'Hình ảnh', icon: 'images-outline', href: '/doctor/images' },
  { key: 'evaluations', title: 'Đánh giá', icon: 'assessment-list', href: '/doctor/evaluations' },
  { key: 'devices', title: 'Thiết bị', icon: 'plasma-device', href: '/doctor/devices', badge: t.faults, badgeLabel: 'máy báo lỗi' },
];

export default function DoctorHome() {
  const { data, me } = useStore();
  const tasks = doctorTasks(data, me?.id);
  const doing = doctorInProgress(data, me?.id, localDay());
  const tiles = tilesFor({ faults: tasks.faults.length });
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(10);
  const [expanded, setExpanded] = useState(false);
  const searching = !!query.trim();
  const found = searching ? data.patients.filter(p => !!p.doctorId && !p.archivedAt && matchesCode(p, query))
    .sort((a, b) => Number(b.doctorId === me?.id) - Number(a.doctorId === me?.id) || a.code.localeCompare(b.code)) : [];
  const survey = me ? doctorSurveyState(data, me.id) : null;
  const ux = data.experienceResponses?.filter(x => x.accountId === me?.id).at(-1);
  const name = (me?.name ?? '').replace(/^BS\.?\s+/i, '');
  const barButton = { width: 48, height: 48, borderRadius: 22, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Screen rememberScroll={searching ? 'search' : 'home'} header={
      <HomeBar subtitle={name ? 'BS. ' + name : 'Bác sĩ'} right={
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <DoctorHelp color={C.text} />
          <Pressable testID="chuong-thong-bao" onPress={() => router.push('/notifications')} accessibilityRole="button"
            accessibilityLabel={tasks.total ? `Thông báo, có ${tasks.total} việc chờ` : 'Thông báo, không có việc chờ'}
            style={({ pressed }) => ({ ...barButton, backgroundColor: pressed ? C.primarySoft : 'transparent' })}>
            <Ionicons name="notifications-outline" size={24} color={C.text} />
            {tasks.total > 0 && <View testID="cham-do" style={{ position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: C.red, borderWidth: 1.5, borderColor: C.card }} />}
          </Pressable>
          <MoreMenu title="Khác" testID="menu-trang-chu" label="Menu khác: Cài đặt, máy báo lỗi"
            renderTrigger={(open) => (
              <Pressable testID="menu-trang-chu" onPress={open} accessibilityRole="button" accessibilityLabel="Menu khác: Cài đặt, máy báo lỗi"
                style={({ pressed }) => ({ ...barButton, backgroundColor: pressed ? C.primarySoft : 'transparent' })}>
                <Ionicons name="ellipsis-vertical" size={22} color={C.text} />
              </Pressable>
            )}
            items={[
              { label: 'Cài đặt', icon: 'settings-outline', onPress: () => router.navigate('/doctor/account'), testID: 'menu-cai-dat' },
              { label: tasks.faults.length ? `Máy báo lỗi (${tasks.faults.length})` : 'Máy báo lỗi', icon: 'warning-outline', onPress: () => router.navigate({ pathname: '/doctor/devices', params: { loc: 'fault', request: String(Date.now()) } }), testID: 'menu-may-loi' },
            ]} />
        </View>
      } />
    }>
      <View style={{ gap: space.s }}>
        <Pressable testID="quet-ma-bn" accessibilityRole="button" accessibilityLabel="Quét mã bệnh nhân"
          onPress={() => { Keyboard.dismiss(); router.push({ pathname: '/patients/new', params: { from: 'capture' } }); }}
          style={({ pressed }) => ({ minHeight: 56, borderRadius: radius.card, backgroundColor: pressed ? C.navy : C.primary,
            flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16 })}>
          <Ionicons name="barcode-outline" size={30} color={C.onPrimary} />
          <Text style={{ flexShrink: 1, color: C.onPrimary, fontWeight: '700', fontSize: T.titleM }}>Quét mã bệnh nhân</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <SearchField label="Tìm mã bệnh nhân" placeholder="Tìm mã bệnh nhân" value={query} returnKeyType="search"
              onChangeText={v => { setQuery(v); setLimit(10); }} onSubmitEditing={() => Keyboard.dismiss()} />
          </View>
          {!!query && <TextLink label="Hủy" onPress={() => { setQuery(''); Keyboard.dismiss(); }} />}
        </View>
      </View>
      {searching ? <View key={query}>
        {!found.length && <Muted>Không tìm thấy hồ sơ phù hợp.</Muted>}
        {found.slice(0, limit).map(p => (
          <LookupRow key={p.id} accessibilityLabel={p.code + (p.doctorId !== me?.id ? ', chỉ xem' : '')} testID={'tim-' + p.id} onPress={() => {
            Keyboard.dismiss();
            router.push({ pathname: '/patients/[id]', params: { id: p.id } });
          }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, color: C.text, fontWeight: '700' }}>{p.code}</Text>
              {p.doctorId !== me?.id && <Muted>Chỉ xem</Muted>}
              <Ionicons name="chevron-forward" color={C.textSoft} size={18} />
            </View>
          </LookupRow>
        ))}
        {found.length > limit && <TextLink label="Xem thêm" onPress={() => setLimit(n => n + 10)} />}
      </View> : <>
        {tasks.reports.length > 0 && <Pressable accessibilityRole="button" testID="canh-bao-bao-cao"
          onPress={() => router.push({ pathname: '/notifications', params: { group: 'reports' } })}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 48, backgroundColor: C.amberSoft, padding: space.m, borderRadius: radius.card }}>
          <Ionicons name="warning-outline" size={22} color={C.amber} />
          <Text style={{ color: C.amber, flex: 1, fontSize: T.body, fontWeight: '700' }}>{`${tasks.reports.length} báo cáo bất thường chưa xử lý`}</Text>
          <Ionicons name="chevron-forward" size={18} color={C.amber} />
        </Pressable>}
        <HomeTiles tiles={tiles} compact />
        <View testID="dang-thuc-hien" style={{ gap: space.s }}>
          {doing.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleM, fontWeight: '500' }}>Đang thực hiện</Text>
            {doing.length > 3 && <TextLink label={expanded ? 'Thu gọn' : `Xem tất cả (${doing.length})`} onPress={() => setExpanded(!expanded)} />}
          </View>}
          {!doing.length && <Muted>Không có công việc đang thực hiện.</Muted>}
          <ListCard>{(expanded ? doing : doing.slice(0, 3)).map(d => (
            <Pressable accessibilityRole="button" key={d.key} testID={'dang-lam-' + d.key} style={({ pressed }) => ({ paddingVertical: space.m, opacity: pressed ? 0.7 : 1 })}
              accessibilityLabel={[d.title, d.context, d.step, 'Chạm để tiếp tục'].filter(Boolean).join('. ')}
              onPress={() => router.push(d.href as never)}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon name={d.kind === 'capture_draft' ? 'camera-outline' : d.kind === 'evaluation_draft' ? 'assessment-list' : d.kind === 'label_draft' ? 'pricetag-outline' : 'time-outline'} size={24} color={C.primary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: C.text, fontWeight: '700' }}>{d.identity}</Text>
                  <Text style={{ color: C.textSoft, fontSize: T.small }}>{d.detail}</Text>
                  <Text style={{ color: C.primary, fontSize: T.small }}>{[d.kind === 'label_draft' ? 'Đang gán nhãn' : d.kind === 'evaluation_draft' ? 'Đánh giá nháp' : d.title, d.step].filter(Boolean).join(' · ')}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
              </View>
            </Pressable>
          ))}</ListCard>
        </View>
        <SectionTitle>Khảo sát và góp ý</SectionTitle>
        <ListCard>
          <LinkRow testID="survey-ux" icon="chatbox-ellipses-outline" tone="blue" title="Trải nghiệm ứng dụng"
            sub={ux ? ux.submittedAt ? 'Khảo sát lại · 4–5 phút' : 'Có bản nháp · Tiếp tục hoặc làm mới' : 'Góp ý cuối buổi · 4–5 phút'} onPress={() => router.push('/experience-survey')} />
          <LinkRow testID="nhac-khao-sat" icon="assessment-list" tone="blue" title="Bộ tiêu chí đánh giá"
            sub={survey?.status === 'submitted' ? 'Khảo sát lại' : survey ? SURVEY_STATUS_LABEL[survey.status] : 'Khảo sát bộ tiêu chí'} onPress={() => router.push('/criteria-survey')} />
        </ListCard>
      </>}
    </Screen>
  );
}
