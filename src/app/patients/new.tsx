import { useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { NoAccess } from '@/components/roles/Guard';
import { Button, Card, Header, Muted, Screen } from '@/components/base/ui';
import { PatientScanner } from '@/components/patient/PatientScanner';
import type { Patient } from '@/lib/types';
import { features } from '@/lib/variant';
import { barcodeVault, demoBarcodeMode } from '@/lib/patient/barcodeVault';
import { useStore } from '@/lib/store';

export default function ScanPatient() {
  const { data, me } = useStore();
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const album = from === 'album' && id === undefined;
  const evaluations = (from === 'evaluations' || from === 'evaluated') && id === undefined;
  const archive = from === 'archive' && id === undefined;
  const lookup = album || evaluations || archive;
  const previous = (demoBarcodeMode ? data.demoBarcodeLinks : data.barcodeLinks)?.find(
    (b) => b.patientId === id,
  )?.fileId;
  const patient = id ? data.patients.find((p) => p.id === id) : null;
  const [permission, ask, refresh] = useCameraPermissions();
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [error, setError] = useState('');
  useFocusEffect(
    useCallback(() => {
      setActive(AppState.currentState === 'active');
      const sub = AppState.addEventListener('change', (state) => {
        setActive(state === 'active');
        if (state === 'active') void refresh().catch(() => {});
      });
      return () => sub.remove();
    }, [refresh]),
  );
  if (me?.role !== 'doctor' || (id !== undefined && (!patient || patient.doctorId !== me.id || patient.archivedAt)))
    return <NoAccess />;
  const header = (
    <Header help="barcode" back title={patient ? (previous ? 'Thay ảnh mã' : 'Liên kết mã') : 'Quét mã'} />
  );
  if (!barcodeVault && !demoBarcodeMode)
    return (
      <Screen header={header}>
        <Card flat>
          <Muted>Bản này chưa hỗ trợ quét mã.</Muted>
          {from === 'capture' ? (
            <>
              <Muted>Quét mã trên điện thoại hỗ trợ camera.</Muted>
              <Button
                label="Quay lại"
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/doctor'))}
              />
            </>
          ) : (
            <>
              <Muted>Chọn hồ sơ đã lưu trong danh sách bệnh nhân hoặc quét mã trên điện thoại.</Muted>
              <Button
                label={lookup || patient ? 'Quay lại' : 'Xem danh sách bệnh nhân'}
                onPress={() =>
                  (lookup || patient) && router.canGoBack() ? router.back() : router.replace('/doctor/patients')
                }
              />
            </>
          )}
        </Card>
      </Screen>
    );
  if (!permission?.granted)
    return (
      <Screen header={header}>
        <Card flat>
          <Muted>
            {demoBarcodeMode
              ? 'Cho phép dùng camera để quét mã thử nghiệm. Không quét mã bệnh nhân thật.'
              : lookup
                ? 'Cho phép dùng camera để tìm hồ sơ theo mã.'
                : `Cho phép dùng camera để quét mã ${features.demoData ? 'thử nghiệm' : 'bệnh nhân'}. Chỉ lưu ảnh mã sau khi xác nhận.`}
          </Muted>
          {permission && (
            <Button
              label={permission.canAskAgain ? 'Cấp quyền camera' : 'Mở cài đặt'}
              onPress={() =>
                void (permission.canAskAgain ? ask() : Linking.openSettings()).catch(() =>
                  setError('Chưa mở được camera.'),
                )
              }
            />
          )}
          {error && <Muted>{error}</Muted>}
        </Card>
      </Screen>
    );

  const finish = (p: Patient) => {
    if (evaluations)
      router.dismissTo({
        pathname: '/doctor/evaluations',
        params: { scanned: p.id, scanAt: String(Date.now()), history: from === 'evaluated' ? '1' : '0' },
      });
    else if (album)
      router.dismissTo({ pathname: '/doctor/images', params: { scanned: p.id, scanAt: String(Date.now()) } });
    else if (patient && router.canGoBack()) router.back();
    else if (!lookup && !patient && !p.archivedAt && p.identity === 'code_only' && !p.demographics?.length)
      router.replace({
        pathname: '/patient-info',
        params: { id: p.id, from: from === 'capture' ? 'capture' : 'scan' },
      });
    else if (from === 'capture' && !p.archivedAt)
      router.replace({ pathname: '/patients/[id]', params: { id: p.id, chup: '1' } });
    else router.replace({ pathname: '/patients/[id]', params: { id: p.id } });
  };
  return focused && active ? (
    <PatientScanner
      key={me.id + ':' + (id ?? '') + ':' + (from ?? '')}
      patient={patient}
      scope={archive ? 'archive' : lookup ? 'active' : 'record'}
      capture={from === 'capture'}
      onDone={finish}
    />
  ) : null;
}
