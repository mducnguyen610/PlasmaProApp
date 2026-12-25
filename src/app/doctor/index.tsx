import { canScanPatient } from '@/lib/barcodeVault';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HomeBar } from '@/components/HomeShell';
import { TabActions } from '@/components/TabActions';
import { Text } from '@/components/Text';
import { Screen, Choices, TextLink, ListCard, LinkRow, SectionTitle } from '@/components/ui';
import { doctorSurveyState, surveyReminder } from '@/lib/criteriaSurvey';
import { doctorTasks } from '@/lib/doctorTasks';
import { doctorInProgress } from '@/lib/inProgress';
import { localDay } from '@/lib/course';
import { useStore } from '@/lib/store';
import { C, primaryActionWeight, radius, shadow, space, T } from '@/theme';

import { DoctorPatientCard } from '@/components/items';
import { activityLabel, activityStamp, patientActivity } from '@/lib/activityGroups';
import { useActivityDay } from '@/components/ActivityHeading';

export default function DoctorHome() {
  const { data, me, server } = useStore();
  const canScan = canScanPatient && !server;
  const primaryLabel = canScan ? 'Quét mã bệnh nhân' : 'Xem bệnh nhân phụ trách';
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
  const survey = me && !server ? doctorSurveyState(data, me.id) : null;
  const ux = data.experienceResponses?.filter(x => x.accountId === me?.id).at(-1);
  const name = (me?.name ?? '').replace(/^BS\.?\s+/i, '');
  return (
    <Screen rememberScroll="home" header={
      <HomeBar subtitle={name ? 'BS. ' + name : 'Bác sĩ'} right={
        <TabActions title="Khác" testID="menu-trang-chu" label="Thao tác khác trên Trang chủ"
          items={[
            { label: 'Cài đặt', icon: 'settings-outline', onPress: () => router.navigate('/doctor/account'), testID: 'menu-cai-dat' },
            ...(server ? [] : [{ label: 'Khảo sát trải nghiệm', icon: 'chatbox-ellipses-outline', testID: 'survey-ux', onPress: () => router.push('/experience-survey') } as const,
            { label: 'Khảo sát bộ tiêu chí', icon: 'document-text-outline', testID: 'nhac-khao-sat', onPress: () => router.push('/criteria-survey') } as const]),
          ]} />
      } />
    }>
      <View style={{ gap: space.s }}>
        <Pressable testID={canScan ? 'quet-ma-bn' : 'mo-benh-nhan'} accessibilityRole="button" accessibilityLabel={primaryLabel}
          onPress={() => canScan ? router.push({ pathname: '/patients/new', params: { from: 'capture' } }) : router.navigate('/doctor/patients')}
          style={({ pressed }) => ({ ...shadow, minHeight: 56, borderRadius: radius.card, backgroundColor: pressed ? C.navy : C.primary,
            flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16 })}>
          <Ionicons name={canScan ? 'barcode-outline' : 'people-outline'} size={30} color={C.onPrimary} />
          <Text style={{ flexShrink: 1, color: C.onPrimary, fontWeight: primaryActionWeight.doctor, fontSize: T.body, textAlign: 'center' }}>{primaryLabel}</Text>
        </Pressable>
      </View>
      {(tasks.reports.length + tasks.faults.length + tasks.retakes.length) > 0 && <View style={{ gap: space.xs }}>
        <SectionTitle>Cần xử lý</SectionTitle>
        <ListCard>
          {!!tasks.reports.length && <LinkRow tone="amber" icon="warning-outline" testID="canh-bao-bao-cao" title={tasks.reports.length+' báo cáo bất thường chưa xử lý'}
            onPress={() => router.push({ pathname: '/notifications', params: { group: 'reports' } })} />}
          {!!tasks.faults.length && <LinkRow tone="red" icon="plasma-device" testID="may-bao-loi" title={tasks.faults.length+' máy báo lỗi'}
            onPress={() => router.navigate({ pathname: '/doctor/devices', params: { loc: 'fault', request: String(Date.now()) } })} />}
          {!!tasks.retakes.length && <LinkRow tone="amber" icon="camera-reverse-outline" testID="canh-bao-chup-lai" title={tasks.retakes.length+' ảnh cần chụp lại'}
            onPress={() => router.push({ pathname: '/notifications', params: { group: 'retakes' } })} />}
        </ListCard>
      </View>}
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
      {survey && surveyReminder(survey) ? <LinkRow tone="blue" icon="assessment-list" title="Khảo sát bộ tiêu chí" onPress={() => router.push('/criteria-survey')} />
        : ux && !ux.submittedAt ? <LinkRow tone="blue" icon="chatbox-ellipses-outline" title="Tiếp tục góp ý" onPress={() => router.push('/experience-survey')} /> : null}
    </Screen>
  );
}
