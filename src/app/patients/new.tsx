import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, Muted, Screen } from '@/components/ui';
import { BarcodeError } from '@/lib/barcode';
import { DemoPatientScanner } from '@/components/DemoPatientScanner';
import type { Patient } from '@/lib/types';
import { barcodeVault, iosDemoScan } from '@/lib/barcodeVault';
import { useStore } from '@/lib/store';
import { C, radius, space } from '@/theme';

export default function ScanPatient() {
  const { data, me, scanPatient } = useStore();
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const album = from === 'album' && id === undefined;
  const evaluations = (from === 'evaluations' || from === 'evaluated') && id === undefined;
  const lookup = album || evaluations;
  const [previous] = useState(() => data.barcodeLinks?.find(b => b.patientId === id)?.fileId ?? null);
  const patient = id ? data.patients.find(p => p.id === id) : null;
  const [permission, ask, refresh] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const focused = useIsFocused();
  const epoch = useRef(0);
  const lock = useRef(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useFocusEffect(useCallback(() => {
    setActive(AppState.currentState === 'active');
    const sub = AppState.addEventListener('change', state => {
      setActive(state === 'active');
      if (state !== 'active') { epoch.current++; setReady(false); }
      else void refresh().catch(() => {});
    });
    return () => { epoch.current++; sub.remove(); setReady(false); };
  }, [refresh]));
  if (me?.role !== 'doctor' || (id !== undefined && (!patient || patient.doctorId !== me.id || patient.archivedAt))) return <NoAccess />;
  const header = <Header help="barcode" back title={patient ? (previous ? 'Thay ảnh mã' : 'Liên kết mã') : 'Quét mã bệnh nhân'} />;
  if (!barcodeVault && !iosDemoScan) return <Screen header={header}><Card>
    <Muted>Bản này chưa hỗ trợ quét mã.</Muted>
    <Muted>Nhập mã bệnh nhân để tìm hồ sơ đã lưu. Nếu cần quét mã bệnh viện, hãy dùng bản Android hỗ trợ quét.</Muted>
    <Button label={evaluations ? "Về đánh giá" : album ? "Về album" : "Về danh sách bệnh nhân"} onPress={() => lookup ? router.back() : router.replace('/doctor/patients')} />
  </Card></Screen>;
  if (!permission?.granted) return <Screen header={header}><Card>
    <Muted>{iosDemoScan ? 'Cho phép dùng camera để quét mã thử nghiệm. Không quét mã bệnh nhân thật.' : lookup ? 'Cho phép dùng camera để tra cứu theo mã đã liên kết.' : 'Cho phép dùng camera để quét mã bệnh nhân. Ứng dụng chỉ lưu ảnh đối chiếu khi liên kết mã lần đầu.'}</Muted>
    {permission && <Button label={permission.canAskAgain ? 'Cấp quyền camera' : 'Mở cài đặt'}
      onPress={() => void (permission.canAskAgain ? ask() : Linking.openSettings()).catch(() => setError('Chưa mở được camera.'))} />}
    {error && <Muted>{error}</Muted>}
  </Card></Screen>;

  const finish = (p: Patient) => {
    if (evaluations) router.dismissTo({ pathname: '/doctor/evaluations', params: { scanned: p.id, scanAt: String(Date.now()), history: from === 'evaluated' ? '1' : '0' } });
    else if (album) router.dismissTo({ pathname: '/doctor/images', params: { scanned: p.id, scanAt: String(Date.now()) } });
    else if (patient && router.canGoBack()) router.back();
    else if (!patient && !p.archivedAt && p.identity === 'code_only' && !p.demographics?.length)
      router.replace({ pathname: '/patient-info', params: { id: p.id, from: from === 'capture' ? 'capture' : 'scan' } });
    else if (from === 'capture' && !p.archivedAt) router.replace({ pathname: '/capture', params: { bn: p.id } });
    else router.replace({ pathname: '/patients/[id]', params: { id: p.id } });
  };
  if (iosDemoScan) return focused && active ? <DemoPatientScanner key={me.id + ':' + (id ?? '') + ':' + (from ?? '')}
    patient={patient} lookup={lookup} onDone={finish} /> : null;

  const scan = async () => {
    if (!ready || !camera.current || lock.current) return;
    lock.current = true; setBusy(true); setError('');
    const version = epoch.current;
    const valid = () => epoch.current === version && AppState.currentState === 'active';
    try {
      const picture = await camera.current.takePictureAsync({ pictureRef: true, quality: 1, exif: false });
      try {
        if (!valid()) return;
        const p = await scanPatient(picture, valid, patient ? { id: patient.id, previous } : undefined, lookup);
        if (!valid()) return;
        finish(p);
      } finally { picture.release(); }
    } catch (e) {
      if (valid()) setError(e instanceof BarcodeError ? e.message : 'Không đọc hoặc lưu được mã. Kiểm tra camera và bộ nhớ rồi thử lại.');
    } finally { lock.current = false; setBusy(false); }
  };
  return <Screen header={header} footer={<Button label={patient ? (previous ? 'Quét và thay ảnh' : 'Quét và liên kết') : 'Quét mã'}
    icon="barcode-outline" loading={busy} disabled={!ready} onPress={() => void scan()} />}>
    {patient && <Text style={{ color: C.text, fontWeight: '700' }}>Hồ sơ {patient.code}</Text>}
    <Muted>Đưa trọn một mã bệnh nhân vào khung. Không để mã lần khám hoặc thông tin cá nhân lọt vào khung.</Muted>
    <View style={{ aspectRatio: 1, backgroundColor: C.text, overflow: 'hidden', borderRadius: radius.card }}>
      {focused && active && <CameraView ref={camera} style={{ flex: 1 }} facing="back" flash="off"
        onCameraReady={() => setReady(true)} onMountError={() => { setReady(false); setError('Không mở được camera. Hãy quay lại và thử lại.'); }} />}
      <View pointerEvents="none" style={{ position: 'absolute', left: space.l, right: space.l, top: '28%', bottom: '28%',
        borderWidth: 2, borderColor: C.onPrimary, borderRadius: radius.m }} />
    </View>
    {error ? <Text accessibilityRole="alert" style={{ color: C.red }}>{error}</Text> :
      <Muted>{lookup ? 'Chỉ tra cứu mã đã liên kết. Không tạo hồ sơ mới.' : previous ? 'Chỉ thay ảnh nếu mã trùng với hồ sơ.' : patient ? 'Kiểm tra đúng hồ sơ trước khi liên kết.' :
        'Với mã mới, ứng dụng sẽ tạo hồ sơ trên thiết bị này. Với mã đã lưu, ứng dụng sẽ mở lại hồ sơ tương ứng.'}</Muted>}
  </Screen>;
}
