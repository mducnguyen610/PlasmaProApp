import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { GuideSteps } from '@/components/capture/GuideSteps';
import { Text } from '@/components/base/Text';
import { Button, Card, Header, HeaderButton, Muted, Screen } from '@/components/base/ui';
import { notify } from '@/lib/dialog';
import { phaseLabel, phasesOf } from '@/lib/plan/course';
import { EXPIRED_TEXT, hasExpiredPlan } from '@/lib/plan/planLifecycle';
import { useLookups, useStore } from '@/lib/store';
import { C, radius, space } from '@/theme';

type Step = { icon: AppIconName; title: string; points: string[]; ordered?: boolean; emergency?: boolean };

// Hướng dẫn lần đầu cho bệnh nhân, 5 bước: thiết bị là gì, lịch điều trị, nối máy, báo bất thường ở đâu, gọi ai khi khẩn cấp.
// Chỉ mô tả thao tác trong ứng dụng, không nêu cách điều trị hay thông số máy.
export default function Onboarding() {
  const { review } = useLocalSearchParams<{ review?: string }>();
  const { data, me, finishOnboarding } = useStore();
  const { patient, account, activePlan } = useLookups();
  const [i, setI] = useState(0);
  if (!me || me.role !== 'patient') return <Redirect href="/" />;
  const p = patient(me.patientId);
  const plan = p ? activePlan(p.id) : undefined;
  const doctor = account(p?.doctorId)?.name;
  const active = plan?.status === 'active' && plan.confirmed ? plan : undefined;
  const phases = active ? phasesOf(active) : [];

  const steps: Step[] = [
    {
      icon: 'plasma-device',
      title: 'Máy Plasma Pro là gì?',
      points: [
        'Plasma Pro là máy plasma lạnh cầm tay, dùng theo phác đồ bác sĩ đặt.',
        'Khi điện thoại nối với máy bằng cáp USB, ứng dụng tự ghi lại mỗi lần điều trị.',
        'Ứng dụng không tự chẩn đoán. Chỉ bác sĩ đánh giá vết thương.',
      ],
    },
    {
      icon: 'calendar-outline',
      title: 'Lịch điều trị của bạn',
      points: [
        active
          ? `Bác sĩ đặt lịch: ${phases.map((ph) => phaseLabel(ph).toLowerCase()).join(', sau đó ')}. Lịch có thể có ngày nghỉ.`
          : p && hasExpiredPlan(data.plans, p.id)
            ? EXPIRED_TEXT
            : 'Bác sĩ chưa xác nhận phác đồ của bạn trong ứng dụng. Hãy làm theo lời dặn của bác sĩ.',
        'Màn “Trang chủ” cho biết có buổi điều trị không và buổi tiếp theo là ngày nào.',
        'Bác sĩ đặt sẵn mức năng lượng và thời gian. Bạn không cần nhập thông số.',
      ],
    },
    {
      icon: 'git-commit',
      ordered: true,
      title: 'Nối máy và điều trị',
      points: [
        'Vào ngày có buổi điều trị, chạm “Nạp phác đồ” ở “Trang chủ”.',
        'Cắm cáp USB từ máy vào điện thoại, rồi chạm “Kết nối”.',
        'Chạm “Nạp phác đồ vào máy”. Chờ dòng “Máy đã nhận phác đồ”.',
        'Bấm nút bắt đầu trên máy. Giữ ứng dụng mở đến khi máy chạy xong để kết quả được ghi lại.',
      ],
    },
    {
      icon: 'alert-circle-outline',
      title: 'Báo bất thường ở đâu?',
      points: [
        'Khi bị đau, rát, chảy dịch hoặc sốt, chạm “Báo bất thường” ở “Trang chủ”.',
        'Khi máy không bật hoặc báo lỗi, mở mục “Máy plasma” và chạm “Báo sự cố máy”.',
        `Báo cáo chỉ lưu trên điện thoại này. Hãy gọi cho ${doctor ?? 'bác sĩ phụ trách'} để báo tin.`,
      ],
    },
    {
      icon: 'call',
      title: 'Khi khẩn cấp',
      points: [
        'Gọi 115 hoặc đến cơ sở y tế gần nhất nếu bạn đau tăng nhiều, sốt, chảy máu hoặc mủ nhiều.',
        'Đừng chờ trả lời trong ứng dụng. Không có người trực để xem báo cáo ngay.',
      ],
      emergency: true,
    },
  ];
  const step = steps[i];
  const last = i === steps.length - 1;
  const leave = () => (review && router.canGoBack() ? router.back() : router.replace('/patient'));
  const done = async () => {
    try {
      await finishOnboarding();
    } catch (e) {
      // Chỉ là cờ đã xem hướng dẫn: báo lỗi lưu nhưng vẫn cho vào ứng dụng.
      notify('Chưa lưu được', e instanceof Error ? e.message : String(e));
    }
    leave();
  };

  return (
    <Screen
      // Giai đoạn 5 giao diện theo tác vụ: Tiếp / Quay lại ở vùng nút cố định, không phải cuộn khi trang dài (màn hẹp, cỡ chữ lớn).
      footer={
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {i > 0 && <Button style={{ flex: 1 }} label="Quay lại" variant="ghost" onPress={() => setI(i - 1)} />}
          <Button
            style={{ flex: i > 0 ? 2 : 1 }}
            label={last ? (review ? 'Xong' : 'Bắt đầu sử dụng') : 'Tiếp tục'}
            icon={last ? 'checkmark' : 'arrow-forward'}
            onPress={last ? done : () => setI(i + 1)}
          />
        </View>
      }
      header={
        <Header
          title="Bắt đầu sử dụng"
          subtitle={`Bước ${i + 1}/${steps.length}: ${step.title}`}
          back={!!review}
          onBack={review ? leave : undefined}
          right={
            !last && !review ? (
              <HeaderButton icon="play-skip-forward-outline" label="Bỏ qua" onPress={done} />
            ) : undefined
          }
        />
      }
    >
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={`Bước ${i + 1} trên ${steps.length}`}
        style={{ flexDirection: 'row', gap: space.xs }}
      >
        {steps.map((_, k) => (
          <View
            key={k}
            style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: k <= i ? C.primary : C.border }}
          />
        ))}
      </View>
      {/* Cùng cách trình bày với hướng dẫn trong ứng dụng: khung hình ở trên, các bước ở dưới. */}
      <View
        accessible={false}
        style={{
          minHeight: 106,
          borderRadius: radius.card,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: step.emergency ? C.redSoft : C.primarySoft,
        }}
      >
        <AppIcon name={step.icon} size={52} color={step.emergency ? C.red : C.primary} />
      </View>
      {step.emergency && Platform.OS !== 'web' && (
        <Button
          label="Gọi 115"
          icon="call"
          variant="danger"
          onPress={() => Linking.openURL('tel:115').catch(() => {})}
        />
      )}
      {step.ordered ? (
        <GuideSteps lines={step.points} />
      ) : (
        <Card flat>
          {step.points.map((t) => (
            <Text key={t} style={{ color: C.text, lineHeight: 26 }}>
              {t}
            </Text>
          ))}
        </Card>
      )}
      {step.emergency && doctor ? <Muted>{`Bác sĩ phụ trách: ${doctor}`}</Muted> : null}
    </Screen>
  );
}
