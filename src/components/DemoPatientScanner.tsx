import { CameraView } from 'expo-camera';
import * as Crypto from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';

import { BarcodeError } from '@/lib/barcode';
import { hospitalSite } from '@/lib/barcodeVault';
import { demoPayload, demoPlan, type DemoPlan, type DemoScan } from '@/lib/demoBarcode';
import { useStore } from '@/lib/store';
import type { Patient } from '@/lib/types';
import { C, radius } from '@/theme';
import { Text } from './Text';
import { Button, Card, Header, Muted, Screen } from './ui';

type Preview = { scan: DemoScan; plan: DemoPlan; suffix: string };

// Chỉ gắn khi màn quét đang có tiêu điểm và ứng dụng ở tiền cảnh.
export function DemoPatientScanner({ patient, lookup, onDone }: {
  patient?: Patient | null; lookup: boolean; onDone: (patient: Patient) => void;
}) {
  const { me, data, confirmDemoScan } = useStore();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
  const read = async (raw: string) => {
    try {
      const code = demoPayload(raw);
      const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify(['ios-demo', hospitalSite, code]));
      if (!valid() || !me) return;
      const scan = { digest, target: patient?.id, lookupOnly: lookup };
      candidate.current = '';
      setPreview({ scan, plan: demoPlan(data, me.id, hospitalSite, scan), suffix: code.slice(-4) });
    } catch (e) { fail(e); }
  };
  const detect = (code: string) => {
    if (!valid() || saving.current || preview || error) return;
    if (candidate.current !== null) {
      if (timer.current && code !== candidate.current) {
        clearTimeout(timer.current);
        timer.current = null;
        setError('Có nhiều mã. Chỉ đưa một mã vào camera.');
      }
      return;
    }
    candidate.current = code;
    timer.current = setTimeout(() => {
      timer.current = null;
      if (valid()) void read(code);
    }, 450);
  };
  const confirm = async () => {
    if (!preview || saving.current || !valid()) return;
    saving.current = true;
    setBusy(true);
    try {
      const result = await confirmDemoScan(preview.scan, valid);
      if (valid()) onDone(result);
    } catch (e) {
      saving.current = false;
      if (valid()) { setBusy(false); fail(e); }
    }
  };
  const reset = () => {
    if (saving.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    candidate.current = null;
    setPreview(null); setError(''); setAttempt(n => n + 1);
  };
  const plan = preview?.plan;
  const action = plan?.action === 'create' ? 'Tạo hồ sơ' : plan?.action === 'link' ? 'Liên kết mã' : lookup ? 'Xem kết quả' : 'Mở hồ sơ';
  return <Screen header={<Header back help="barcode" title={patient ? 'Liên kết mã' : 'Quét mã bệnh nhân'} />}
    footer={error ? <Button label="Quét lại" onPress={reset} /> : preview ?
      <Button label={action} onPress={() => void confirm()} loading={busy} /> : undefined}>
    <Text style={{ color: C.amber, fontWeight: '700' }}>Chỉ quét mã thử nghiệm. Không dùng dữ liệu bệnh nhân thật.</Text>
    {error ? <Text accessibilityRole="alert" style={{ color: C.red }}>{error}</Text> : preview && plan ?
      <Card>
        <Muted>{`Mã vừa quét · …${preview.suffix}`}</Muted>
        <Text style={{ fontWeight: '700' }}>{plan.action === 'create' ? 'Mã mới. Tạo hồ sơ bệnh nhân trên máy này?' :
          plan.action === 'link' ? `Liên kết mã với bệnh nhân ${plan.patient.code}?` : `Bệnh nhân ${plan.patient.code}${plan.patient.archivedAt ? ' · Đã lưu trữ' : ''}`}</Text>
        <Button label="Quét lại" variant="secondary" disabled={busy} onPress={reset} />
      </Card> : <>
        <Muted>{patient ? `Đưa mã của ${patient.code} trước camera.` : 'Đưa một mã vạch hoặc mã QR trước camera.'}</Muted>
        <View style={{ aspectRatio: 1, overflow: 'hidden', borderRadius: radius.card, backgroundColor: C.text }}>
          <CameraView key={attempt} facing="back" style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'code93', 'ean13', 'ean8', 'itf14', 'datamatrix'] }}
            onBarcodeScanned={event => detect(event.data)}
            onMountError={() => setError('Không mở được camera. Kiểm tra quyền camera rồi thử lại.')} />
        </View>
      </>}
    <Muted>{lookup ? 'Chỉ tìm hồ sơ đã liên kết trên máy này.' : 'Dùng mã mẫu như DEMO-001. Ứng dụng không lưu ảnh mã.'}</Muted>
  </Screen>;
}
