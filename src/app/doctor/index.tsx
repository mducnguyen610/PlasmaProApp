import { router } from 'expo-router';
import { View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { DoctorAlert, DoctorTodoRows } from '@/components/roles/DoctorTodoList';
import { HomeBar } from '@/components/roles/HomeShell';
import { FlatRow, FlatRows } from '@/components/base/Lead';
import { StuckDrafts } from '@/components/server/ServerDrafts';
import { TabActions } from '@/components/base/TabActions';
import { Button, Empty, Screen, SectionTitle } from '@/components/base/ui';
import { canScanPatient } from '@/lib/patient/barcodeVault';
import { doctorSurveyState, surveyReminder } from '@/lib/research/criteriaSurvey';
import { doctorTodo } from '@/lib/roles/doctorTodo';
import { useStore } from '@/lib/store';
import { features } from '@/lib/variant';
import { space } from '@/theme';

/** Số việc hiện ngay ở "Trang chủ". Nhiều hơn thì mở "Việc cần làm" để giữ màn này trong một màn hình. */
const SHOWN = 4;

/** "Trang chủ": nút quét đứng đầu vì đó là điểm bắt đầu của mỗi lần khám, rồi việc phải làm trước và danh sách việc. */
export default function DoctorHome() {
  const { data, me, server } = useStore();
  const today = useActivityDay();
  const canScan = canScanPatient && !server;
  const { alerts, rows } = doctorTodo(data, me?.id, today, features.plan);
  const survey = me && !server ? doctorSurveyState(data, me.id) : null;
  const ux = data.experienceResponses?.filter((x) => x.accountId === me?.id).at(-1);
  const all = () => router.push('/notifications');
  return (
    <Screen
      rememberScroll="home"
      topAction={
        canScan ? (
          <Button
            testID="quet-ma-bn"
            label="Quét mã bệnh nhân"
            icon="barcode-outline"
            onPress={() => router.push('/patients/new')}
          />
        ) : (
          <Button
            testID="tim-benh-nhan"
            label="Chọn bệnh nhân"
            icon="people-outline"
            onPress={() => router.navigate('/doctor/patients')}
          />
        )
      }
      header={
        <HomeBar
          subtitle={me?.name}
          right={
            <TabActions
              title="Khác"
              testID="menu-trang-chu"
              label="Thao tác khác ở Trang chủ"
              items={[
                {
                  label: 'Cài đặt',
                  icon: 'settings-outline',
                  onPress: () => router.navigate('/doctor/account'),
                  testID: 'menu-cai-dat',
                },
                ...(server
                  ? []
                  : [
                      {
                        label: 'Góp ý ứng dụng',
                        icon: 'chatbox-ellipses-outline',
                        testID: 'survey-ux',
                        onPress: () => router.push('/experience-survey'),
                      } as const,
                      {
                        label: 'Khảo sát tiêu chí',
                        icon: 'document-text-outline',
                        testID: 'nhac-khao-sat',
                        onPress: () => router.push('/criteria-survey'),
                      } as const,
                    ]),
              ]}
            />
          }
        />
      }
    >
      {alerts && <DoctorAlert alerts={alerts} />}
      <StuckDrafts />
      {rows.length > 0 ? (
        <View style={{ gap: space.xs }}>
          <SectionTitle action={rows.length > SHOWN ? `Tất cả (${rows.length})` : undefined} onAction={all}>
            Việc cần làm
          </SectionTitle>
          <DoctorTodoRows rows={rows.slice(0, SHOWN)} />
        </View>
      ) : (
        !alerts && (
          <Empty
            icon="checkmark-circle-outline"
            text={
              canScan
                ? 'Không có việc nào đang chờ. Quét mã bệnh nhân để bắt đầu lần khám.'
                : 'Không có việc nào đang chờ. Chọn bệnh nhân để bắt đầu lần khám.'
            }
          />
        )
      )}
      {survey && surveyReminder(survey) ? (
        <FlatRows>
          <FlatRow
            icon="document-text-outline"
            title="Khảo sát tiêu chí"
            sub="Góp ý về phiếu vừa dùng"
            onPress={() => router.push('/criteria-survey')}
          />
        </FlatRows>
      ) : ux && !ux.submittedAt ? (
        <FlatRows>
          <FlatRow
            icon="chatbox-ellipses-outline"
            title="Tiếp tục góp ý"
            sub="Góp ý ứng dụng chưa gửi"
            onPress={() => router.push('/experience-survey')}
          />
        </FlatRows>
      ) : null}
    </Screen>
  );
}
