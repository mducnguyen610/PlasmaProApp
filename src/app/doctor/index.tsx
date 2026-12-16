import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { HomeBar, HomeGreeting, HomeTiles, type HomeTile } from '@/components/HomeShell';
import { MoreMenu } from '@/components/MoreMenu';
import { Text } from '@/components/Text';
import { Chip, Screen } from '@/components/ui';
import { doctorSurveyState, surveyReminder } from '@/lib/criteriaSurvey';
import { doctorTasks } from '@/lib/doctorTasks';
import { doctorInProgress } from '@/lib/inProgress';
import { localDay } from '@/lib/course';
import { useStore } from '@/lib/store';
import { C, numeric, radius, raised, shadow, T } from '@/theme';

/**
 * Trang chủ bác sĩ. Thao tác chính "Chụp ảnh mới" nổi bật, mở màn chọn luồng A (vết thương mới) hoặc B (vết thương đang theo dõi).
 * 05/12/2026: bốn ô 2×2, trùng tên và biểu tượng với thanh dưới: hàng trên Hồ sơ bệnh nhân, Hình ảnh; hàng dưới Đánh giá, Thiết bị.
 * Ô Thiết bị (phích cắm) mở thẳng màn quản lý thiết bị (giao máy, thu hồi, khử khuẩn, ghi xử lý lỗi, lịch sử máy).
 * Cài đặt nằm trong menu góc phải; chuông thông báo giữ nguyên (có nhóm Máy báo lỗi), menu có thêm lối vào danh sách máy báo lỗi.
 */
/**
 * 15/12/2026: huy hiệu số việc chờ thực tế trên ô tương ứng (cùng nguồn với chuông, doctorTasks): Hồ sơ = báo cáo bất thường chưa xử lý,
 * Hình ảnh = ảnh chưa đủ nhãn và ảnh cần chụp lại, Đánh giá = phiếu nháp của bác sĩ, Thiết bị = máy báo lỗi. Không có việc thì không hiện.
 * Mục "Đang thực hiện" (lib/inProgress.ts) chỉ hiện khi có phiếu nháp, gán nhãn dở hoặc lần khám hôm nay còn mở.
 */
const tilesFor = (t: { reports: number; images: number; drafts: number; faults: number }): HomeTile[] => [
  { key: 'patients', title: 'Hồ sơ bệnh nhân', icon: 'people-outline', href: '/doctor/patients', badge: t.reports, badgeLabel: 'báo cáo chưa xử lý' },
  { key: 'images', title: 'Hình ảnh', icon: 'images-outline', href: '/doctor/images', badge: t.images, badgeLabel: 'ảnh cần xử lý' },
  { key: 'evaluations', title: 'Đánh giá', icon: 'clipboard-outline', href: '/doctor/evaluations', badge: t.drafts, badgeLabel: 'phiếu nháp' },
  { key: 'devices', title: 'Thiết bị', icon: 'plug-zap', href: '/doctor/devices', badge: t.faults, badgeLabel: 'máy báo lỗi' },
];

export default function DoctorHome() {
  const { data, me } = useStore();
  const tasks = doctorTasks(data, me?.id);
  const doing = doctorInProgress(data, me?.id, localDay());
  const tiles = tilesFor({ reports: tasks.reports.length, images: tasks.unlabeled.length + tasks.retakes.length, drafts: doing.filter((d) => d.kind === 'evaluation_draft').length, faults: tasks.faults.length });
  const survey = me ? doctorSurveyState(data, me.id) : null;
  const name = (me?.name ?? '').replace(/^BS\.?\s+/i, '');
  const barButton = { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Screen header={
      <HomeBar right={
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable testID="chuong-thong-bao" onPress={() => router.push('/notifications')} accessibilityRole="button"
            accessibilityLabel={tasks.total ? `Thông báo, có ${tasks.total} việc chờ` : 'Thông báo, không có việc chờ'} hitSlop={8}
            style={({ pressed }) => ({ ...barButton, backgroundColor: pressed ? C.onNavyTint : 'transparent' })}>
            <Ionicons name="notifications-outline" size={24} color={C.onPrimary} />
            {tasks.total > 0 && <View testID="cham-do" style={{ position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: C.red, borderWidth: 1.5, borderColor: C.navy }} />}
          </Pressable>
          <MoreMenu title="Khác" testID="menu-trang-chu" label="Menu khác: Cài đặt, máy báo lỗi"
            renderTrigger={(open) => (
              <Pressable testID="menu-trang-chu" onPress={open} accessibilityRole="button" accessibilityLabel="Menu khác: Cài đặt, máy báo lỗi" hitSlop={4}
                style={({ pressed }) => ({ ...barButton, backgroundColor: pressed ? C.onNavyTint : 'transparent' })}>
                <Ionicons name="ellipsis-vertical" size={22} color={C.onPrimary} />
              </Pressable>
            )}
            items={[
              { label: 'Cài đặt', icon: 'settings-outline', onPress: () => router.navigate('/doctor/account'), testID: 'menu-cai-dat' },
              { label: tasks.faults.length ? `Máy báo lỗi (${tasks.faults.length})` : 'Máy báo lỗi', icon: 'warning-outline', onPress: () => router.navigate({ pathname: '/doctor/devices', params: { loc: 'fault' } }), testID: 'menu-may-loi' },
            ]} />
        </View>
      } />
    }>
      <HomeGreeting hello="Xin chào, bác sĩ" name={name || 'Bác sĩ'} />
      <Pressable testID="chup-anh-moi" accessibilityRole="button" accessibilityLabel="Chụp ảnh mới" onPress={() => router.push('/capture')}
        style={({ pressed }) => ({ minHeight: 76, borderRadius: 16, backgroundColor: pressed ? C.navy : C.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 20, ...shadow })}>
        <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="camera" size={28} color={C.onPrimary} />
        </View>
        <Text style={{ color: C.onPrimary, fontWeight: '700', fontSize: T.titleM }}>Chụp ảnh mới</Text>
      </Pressable>
      <HomeTiles tiles={tiles} />
      {/* 16/12/2026: nhắc khảo sát bộ tiêu chí khi đã đủ điều kiện mà chưa gửi; không chặn công việc. */}
      {survey && surveyReminder(survey) ? <Pressable testID="nhac-khao-sat" accessibilityRole="button" accessibilityLabel="Khảo sát bộ tiêu chí. Mời bác sĩ cho ý kiến. Chạm để mở"
        onPress={() => router.push('/criteria-survey')}
        style={({ pressed }) => ({ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, ...raised, backgroundColor: pressed ? C.primarySoft : C.amberSoft })}>
        <Ionicons name="chatbox-ellipses-outline" size={22} color={C.amber} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>Khảo sát bộ tiêu chí</Text>
          <Text style={{ color: C.textSoft, fontSize: T.small }}>{survey.status === 'in_progress' ? 'Đang trả lời dở. Chạm để tiếp tục.' : 'Bác sĩ đã dùng bộ tiêu chí. Mời cho ý kiến (10 đến 15 phút).'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
      </Pressable> : null}
      {doing.length ? <View testID="dang-thuc-hien" style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>Đang thực hiện</Text>
        {doing.slice(0, 4).map((d) => (
          <Pressable key={d.key} testID={`dang-lam-${d.key}`} accessibilityRole="button" accessibilityLabel={`${d.title}. ${d.context}${d.step ? `. ${d.step}` : ''}. Chạm để tiếp tục`}
            onPress={() => router.push(d.href as never)}
            style={({ pressed }) => ({ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.card, backgroundColor: pressed ? C.primarySoft : C.card, ...raised })}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={d.kind === 'evaluation_draft' ? 'clipboard-outline' : d.kind === 'label_draft' ? 'pricetags-outline' : 'time-outline'} size={22} color={C.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: C.text, fontWeight: '700', fontSize: T.body }}>{d.title}</Text>
              <Text numberOfLines={2} style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{d.context}</Text>
            </View>
            {d.step ? <Chip label={d.step} tone="blue" /> : null}
            <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
          </Pressable>
        ))}
      </View> : null}
    </Screen>
  );
}
