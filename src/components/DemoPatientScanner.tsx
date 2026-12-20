import { CameraView, type BarcodeScanningResult } from 'expo-camera';
import * as Crypto from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { AppState, Image, View } from 'react-native';

import { BarcodeError } from '@/lib/barcode';
import { hospitalSite } from '@/lib/barcodeVault';
import { demoPayload, demoPlan, type DemoPlan, type DemoScan } from '@/lib/demoBarcode';
import { captureDemoCode } from '@/lib/demoBarcodePhoto';
import { useStore } from '@/lib/store';
import type { Patient } from '@/lib/types';
import { C, radius } from '@/theme';
import { Text } from './Text';
import { Button, Card, Header, Muted, Screen } from './ui';

type Preview = { scan: DemoScan; plan: DemoPlan; suffix: string; photo?: string };

// Chỉ gắn khi màn quét đang có tiêu điểm và ứng dụng ở tiền cảnh.
export function DemoPatientScanner({ patient, lookup, onDone }: {
  patient?: Patient | null; lookup: boolean; onDone: (patient: Patient) => void;
}) {
  const { me, data, confirmDemoScan } = useStore();
  const camera = useRef<CameraView>(null);
  const side = useRef(0);
  const [previous] = useState(() => data.demoBarcodeLinks?.find(l => l.patientId === patient?.id)?.fileId ?? null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const live = useRef(false);
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const candidate = useRef<string | null>(null);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (timer.current) clearTimeout(timer.current);
      candidate.current = null;
    };
  }, []);
  const valid = () => live.current && AppState.currentState === 'active';
  const fail = (e: unknown) => {
    if (valid()) setError(e instanceof BarcodeError ? e.message : 'Không xử lý được mã. Hãy quét lại.');
  };
  const read = async (event: BarcodeScanningResult) => {
    const token = generation.current;
    try {
      const code = demoPayload(event.data);
      const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify(['ios-demo', hospitalSite, code]));
      if (token !== generation.current || !valid() || !me) return;
      const scan = { digest, target: patient?.id, previous, lookupOnly: lookup };
      const plan = demoPlan(data, me.id, hospitalSite, scan);
      let photo: string | undefined;
      if (plan.action !== 'open') {
        if (!camera.current) throw new BarcodeError('Camera chưa sẵn sàng. Hãy quét lại.');
        photo = await captureDemoCode(camera.current, event, side.current);
      }
      if (token !== generation.current || !valid() || candidate.current !== code) return;
      candidate.current = '';
      setPreview({ scan, plan, photo, suffix: code.slice(-4) });
    } catch (e) { if (token === generation.current) fail(e); }
  };
  const detect = (event: BarcodeScanningResult) => {
    const code = event.data;
    if (!valid() || saving.current || preview || error) return;
    if (candidate.current !== null) {
      if (candidate.current && code !== candidate.current) {
        generation.current++;
        candidate.current = '';
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        setError('Có nhiều mã. Chỉ đưa một mã vào camera.');
      }
      return;
    }
    candidate.current = code;
    timer.current = setTimeout(() => {
      timer.current = null;
      if (valid()) void read(event);
    }, 450);
  };
  const confirm = async () => {
    if (!preview || saving.current || !valid()) return;
    saving.current = true;
    setBusy(true);
    try {
      const result = await confirmDemoScan(preview.scan, valid, preview.photo);
      if (valid()) onDone(result);
    } catch (e) {
      saving.current = false;
      if (valid()) { setBusy(false); fail(e); }
    }
  };
  const reset = () => {
    if (saving.current) return;
    generation.current++;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    candidate.current = null;
    setPreview(null); setError(''); setAttempt(n => n + 1);
  };
  const plan = preview?.plan;
  const action = plan?.action === 'create' ? 'Tạo hồ sơ' : plan?.action === 'link' ? 'Liên kết mã' :
    plan?.action === 'photo' ? (previous ? 'Thay ảnh mã' : 'Lưu ảnh mã') : lookup ? 'Xem kết quả' : 'Mở hồ sơ';
  return <Screen header={<Header back help="barcode" title={previous ? 'Thay ảnh mã' : patient ? 'Liên kết mã' : 'Quét mã bệnh nhân'} />}
    footer={error ? <Button label="Quét lại" onPress={reset} /> : preview ?
      <Button label={action} onPress={() => void confirm()} loading={busy} /> : undefined}>
    <Text style={{ color: C.amber, fontWeight: '700' }}>Chỉ quét mã thử nghiệm. Không dùng dữ liệu bệnh nhân thật.</Text>
    {error ? <Text accessibilityRole="alert" style={{ color: C.red }}>{error}</Text> : preview && plan ?
      <Card>
        {preview.photo && <>
          <Image accessibilityLabel="Ảnh mã vừa chụp" source={{ uri: 'data:image/jpeg;base64,' + preview.photo }}
            resizeMode="contain" style={{ width: '100%', height: 156 }} />
          <Muted>Kiểm tra ảnh rõ, đủ mã và không có thông tin khác trước khi lưu.</Muted>
        </>}
        <Muted>{`Mã vừa quét · …${preview.suffix}`}</Muted>
        <Text style={{ fontWeight: '700' }}>{plan.action === 'create' ? 'Mã mới. Tạo hồ sơ bệnh nhân trên máy này?' :
          plan.action === 'link' ? `Liên kết mã với bệnh nhân ${plan.patient.code}?` : `Bệnh nhân ${plan.patient.code}${plan.patient.archivedAt ? ' · Đã lưu trữ' : ''}`}</Text>
        <Button label="Quét lại" variant="secondary" disabled={busy} onPress={reset} />
      </Card> : <>
        <Muted>{patient ? `Đưa mã của ${patient.code} trước camera.` : 'Đưa một mã vào giữa khung và giữ yên.'}</Muted>
        <View onLayout={e => { side.current = e.nativeEvent.layout.width; }} style={{ aspectRatio: 1, overflow: 'hidden', borderRadius: radius.card, backgroundColor: C.text }}>
          <CameraView ref={camera} key={attempt} facing="back" style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'code93', 'ean13', 'ean8', 'itf14', 'datamatrix'] }}
            onBarcodeScanned={detect}
            onMountError={() => setError('Không mở được camera. Kiểm tra quyền camera rồi thử lại.')} />
        </View>
      </>}
    <Muted>{lookup ? 'Chỉ tìm hồ sơ đã liên kết trên máy này.' : 'Ảnh mã thử nghiệm chỉ lưu trên máy khi bạn xác nhận.'}</Muted>
  </Screen>;
}
