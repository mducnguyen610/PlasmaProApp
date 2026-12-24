import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HomeAlert, HomeBar } from '@/components/HomeShell';
import { TabActions } from '@/components/TabActions';
import { Text } from '@/components/Text';
import { Screen, Choices, TextLink, ListCard, LinkRow, SectionTitle } from '@/components/ui';
import { doctorSurveyState, SURVEY_STATUS_LABEL } from '@/lib/criteriaSurvey';
import { doctorTasks } from '@/lib/doctorTasks';
import { doctorInProgress } from '@/lib/inProgress';
import { localDay } from '@/lib/course';
import { useStore } from '@/lib/store';
import { C, primaryActionWeight, radius, shadow, space, T } from '@/theme';

import { DoctorPatientCard } from '@/components/items';
import { activityLabel, activityStamp, patientActivity } from '@/lib/activityGroups';
import { useActivityDay } from '@/components/ActivityHeading';

export default function DoctorHome() {
  const { data, me } = useStore();
  const tasks = doctorTasks(data, me?.id);
  const tasksInProgress = doctorInProgress(data, me?.id, localDay());
  const [filter, setFilter] = useState('all');
  const groups = [
    ['all', 'Tất cả'], ['capture_draft','Chụp ảnh'], ['evaluation_draft','Phiếu'],
    ['label_draft','Gán nhãn'], ['open_visit','Lần khám'],
  ].map(([value, label]) => {
    const count = tasksInProgress.filter(d => value === 'all' || d.kind === value).length;
    return { value, label: label + ' (' + count + ')', count };
  }).filter(g => g.count > 0);
  const active = groups.length > 2 && groups.some(g => g.value === filter) ? filter : 'all';
  const doing = tasksInProgress.filter(d => active === 'all' || d.kind === active);
  const today = useActivityDay();
  const recent = useMemo(() => {
    const stamps = patientActivity(data, me?.id ?? '');
    return data.patients.filter(p => me && p.doctorId === me.id && !p.archivedAt)
      .map(patient => ({ patient, stamp: stamps.get(patient.id) }))
      .filter(x => x.stamp?.time)
      .sort((a,b) => b.stamp!.time - a.stamp!.time).slice(0,3);
  }, [data, me]);
  const [expanded, setExpanded] = useState(false);
  const survey = me ? doctorSurveyState(data, me.id) : null;
  const ux = data.experienceResponses?.filter(x => x.accountId === me?.id).at(-1);
  const name = (me?.name ?? '').replace(/^BS\.?\s+/i, '');
  return (
    <Screen rememberScroll="home" header={
      <HomeBar subtitle={name ? 'BS. ' + name : 'Bác sĩ'} right={
        <TabActions title="Khác" testID="menu-trang-chu" label="Thao tác khác trên Trang chủ"
          items={[
            { label: 'Cài đặt', icon: 'settings-outline', onPress: () => router.navigate('/doctor/account'), testID: 'menu-cai-dat' },
            { label: tasks.faults.length ? `Máy báo lỗi (${tasks.faults.length})` : 'Máy báo lỗi', icon: 'warning-outline', onPress: () => router.navigate({ pathname: '/doctor/devices', params: { loc: 'fault', request: String(Date.now()) } }), testID: 'menu-may-loi' },
          ]} />
      } />
    }>
      <View style={{ gap: space.s }}>
        <Pressable testID="quet-ma-bn" accessibilityRole="button" accessibilityLabel="Quét mã bệnh nhân"
          onPress={() => { router.push({ pathname: '/patients/new', params: { from: 'capture' } }); }}
          style={({ pressed }) => ({ ...shadow, minHeight: 56, borderRadius: radius.card, backgroundColor: pressed ? C.navy : C.primary,
            flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16 })}>
          <Ionicons name="barcode-outline" size={30} color={C.onPrimary} />
          <Text style={{ flexShrink: 1, color: C.onPrimary, fontWeight: primaryActionWeight.doctor, fontSize: T.body, textAlign: 'center' }}>Quét mã bệnh nhân</Text>
        </Pressable>
      </View>
      {tasks.reports.length > 0 && <HomeAlert testID="canh-bao-bao-cao" text={`${tasks.reports.length} báo cáo bất thường chưa xử lý`}
        onPress={() => router.push({ pathname: '/notifications', params: { group: 'reports' } })} />}
        {!!tasks.faults.length && <HomeAlert text={`${tasks.faults.length} máy báo lỗi`} testID="may-bao-loi"
          onPress={() => router.navigate({ pathname: '/doctor/devices', params: { loc: 'fault', request: String(Date.now()) } })} />}
      {doing.length > 0 && <View testID="dang-thuc-hien" style={{ gap: space.s }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>Đang thực hiện</Text>
          {doing.length > 3 && <TextLink label={expanded ? 'Thu gọn' : `Xem tất cả (${doing.length})`} onPress={() => setExpanded(!expanded)} />}
        </View>
        {groups.length > 2 && <Choices value={active} options={groups}
          onChange={value => { setFilter(value); setExpanded(false); }} />}
        <ListCard>{(expanded ? doing : doing.slice(0, 3)).map(d => (
          <Pressable accessibilityRole="button" key={d.key} testID={'dang-lam-' + d.key} style={({ pressed }) => ({ paddingVertical: space.m, opacity: pressed ? 0.7 : 1 })}
            accessibilityLabel={[d.title, d.context, d.step, d.kind === 'capture_draft' ? activityLabel(activityStamp(d.at),today).full : null, 'Chạm để tiếp tục'].filter(Boolean).join('. ')}
            onPress={() => router.push(d.href as never)}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <AppIcon name={d.kind === 'capture_draft' ? 'camera-outline' : d.kind === 'evaluation_draft' ? 'assessment-list' : d.kind === 'label_draft' ? 'pricetag-outline' : 'time-outline'} size={24} color={C.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: C.text, fontWeight: '700' }}>{d.identity}</Text>
                <Text style={{ color: C.textSoft, fontSize: T.small }}>{d.detail}</Text>
                <Text style={{color:C.textSoft,fontSize:T.caption}}>{d.kind === 'open_visit' ? 'Mở lần khám' : 'Lưu nháp'} · {activityLabel(activityStamp(d.at),today).text}</Text>
                <Text style={{ color: C.primary, fontSize: T.small }}>{[d.kind === 'label_draft' ? 'Đang gán nhãn' : d.kind === 'evaluation_draft' ? 'Phiếu đánh giá nháp' : d.title, d.step].filter(Boolean).join(' · ')}</Text>
              </View>
              <Text style={{color:C.primary,fontWeight:primaryActionWeight.doctor,fontSize:T.small}}>Tiếp tục</Text>
            </View>
          </Pressable>
        ))}</ListCard>
      </View>}
      <View style={{ gap: space.s }}>
        {recent.length > 0 && <>
          <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:space.s}}>
            <SectionTitle>Vừa cập nhật</SectionTitle>
            <TextLink label="Xem tất cả" onPress={() => router.navigate('/doctor/patients')} />
          </View>
          <ListCard>{recent.map(({patient,stamp}) => <DoctorPatientCard key={patient.id} patient={patient} activity={activityLabel(stamp!,today)} />)}</ListCard>
        </>}
      </View>
      <View style={{gap:space.s}}>
        <SectionTitle>Khảo sát và góp ý</SectionTitle>
        <ListCard>
          <LinkRow testID="survey-ux" icon="chatbox-ellipses-outline" tone="blue" title="Trải nghiệm ứng dụng"
            sub={ux ? ux.submittedAt ? 'Khảo sát lại · 4–5 phút' : 'Tiếp tục bản nháp hoặc bắt đầu lại' : 'Góp ý cuối buổi · 4–5 phút'} onPress={() => router.push('/experience-survey')} />
          <LinkRow testID="nhac-khao-sat" icon="assessment-list" tone="blue" title="Bộ tiêu chí đánh giá"
            sub={survey?.status === 'submitted' ? 'Khảo sát lại' : survey ? SURVEY_STATUS_LABEL[survey.status] : 'Khảo sát bộ tiêu chí'} onPress={() => router.push('/criteria-survey')} />
        </ListCard>
      </View>
    </Screen>
  );
}
