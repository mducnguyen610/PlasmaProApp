import { woundShortName } from '@/lib/wound/woundLocation';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { CameraView, type BarcodeScanningResult, type BarcodeSettings } from 'expo-camera';
import * as Crypto from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { AppState, Image, Platform, View } from 'react-native';

import {
  BarcodeError,
  barcodeFrame,
  checkPatientPayload,
  nativeDecision,
  scanStability,
  type CodeReading,
  type NativeReview,
  type ScanDecision,
  type ScanScope,
} from '@/lib/patient/barcode';
import { features } from '@/lib/variant';
import { barcodeVault, demoBarcodeMode, hospitalSite } from '@/lib/patient/barcodeVault';
import { demoPayload, demoPlan, type DemoScan } from '@/lib/patient/demoBarcode';
import { captureDemoCode } from '@/lib/patient/demoBarcodePhoto';
import { awaitShot, SHOT_TIMEOUT_MS } from '@/lib/capture/cameraRevival';
import { cameraGate } from '@/lib/capture/cameraGate';
import { useCameraRevival } from '@/lib/capture/useCameraRevival';
import { issue } from '@/lib/errorCatalog';
import { useStore } from '@/lib/store';
import type { Patient } from '@/lib/types';
import { C, radius, space } from '@/theme';
import { Text } from '../base/Text';
import { Button, Card, Header, Muted, Screen } from '../base/ui';

const settings: BarcodeSettings = {
  barcodeTypes: [
    'code128',
    'code39',
    'code93',
    'codabar',
    'ean13',
    'ean8',
    'itf14',
    'qr',
    'datamatrix',
    'pdf417',
    'aztec',
    'upc_e',
  ],
};
const guidance = {
  frame: 'Đưa trọn một mã vào giữa khung.',
  near: 'Đưa máy lại gần để mã lớn hơn.',
  far: 'Lùi máy ra để thấy đủ hai đầu mã.',
  inside: 'Đã thấy mã. Giữ yên điện thoại.',
};
const SILENT_FIX =
  'Hãy bấm “Quét lại”. Nếu vẫn lỗi, hãy đóng hẳn ứng dụng rồi mở lại. Vẫn đen thì hãy khởi động lại điện thoại.';
type Preview = { plan: ScanDecision; photo?: string } & ({ native: NativeReview } | { demo: DemoScan });

function discard(token?: string) {
  if (token) void barcodeVault?.discard(token).catch(() => {});
}

// Chỉ gắn khi màn quét đang có tiêu điểm và ứng dụng ở tiền cảnh.
export function PatientScanner({
  patient,
  scope,
  capture,
  onDone,
}: {
  patient?: Patient | null;
  scope: ScanScope;
  capture: boolean;
  onDone: (patient: Patient) => void;
}) {
  const { me, data, confirmDemoScan, scanPatient } = useStore();
  const camera = useRef<CameraView>(null);
  const side = useRef(0);
  const [previous] = useState(
    () =>
      (demoBarcodeMode ? data.demoBarcodeLinks : data.barcodeLinks)?.find((l) => l.patientId === patient?.id)?.fileId ??
      null,
  );
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const stale = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hint, setHint] = useState<keyof typeof guidance>('frame');
  const [slow, setSlow] = useState(false);
  const generation = useRef(0);
  const live = useRef(false);
  const saving = useRef(false);
  const reading = useRef(false);
  const pending = useRef<string | undefined>(undefined);
  const firstRead = useRef<CodeReading | null>(null);
  const [manual, setManual] = useState(false);
  const automatic = !manual && (demoBarcodeMode || !!barcodeVault?.inspectChecked);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (stale.current) clearTimeout(stale.current);
      firstRead.current = null;
      discard(pending.current);
    };
  }, []);
  useEffect(() => {
    if (busy || preview || error) return;
    if (!ready) return;
    const timer = setTimeout(() => setSlow(true), 7000);
    return () => clearTimeout(timer);
  }, [ready, busy, preview, error, attempt]);
  const silent = issue('camera_silent');
  const revival = useCameraRevival(!preview && !error, !ready && !busy, {
    onReopen: () => {
      setReady(false);
      setTorch(false);
      setAttempt((n) => n + 1);
    },
    onDead: () =>
      fail(
        new BarcodeError(
          `${silent.problem}. ${silent.meaning} ${SILENT_FIX}\nThông tin kiểm tra: ${cameraGate.report()}`,
        ),
      ),
  });
  /** Ảnh mã không về thì thôi chờ, để không kẹt ở "Đang kiểm tra mã…". */
  const bounded = async <V,>(task: Promise<V>, late: (value: V) => void = () => {}) => {
    const shot = await awaitShot(task, SHOT_TIMEOUT_MS, () => {}, late);
    if (shot.kind !== 'done') throw new BarcodeError('Camera chưa trả về ảnh. Hãy quét lại.');
    return shot.value;
  };
  const valid = () => live.current && AppState.currentState === 'active';
  const fail = (e: unknown) => {
    if (!valid()) return;
    generation.current++;
    if (stale.current) clearTimeout(stale.current);
    discard(pending.current);
    pending.current = undefined;
    firstRead.current = null;
    setPreview(null);
    setBusy(false);
    setTorch(false);
    setError(
      e instanceof BarcodeError ? e.message : 'Không đọc hoặc lưu được mã. Kiểm tra ánh sáng và bộ nhớ rồi quét lại.',
    );
  };
  const read = async (event?: BarcodeScanningResult) => {
    const cam = camera.current;
    if (!cam || !me || !ready || !valid() || reading.current || saving.current) return;
    const version = generation.current;
    const current = () => valid() && version === generation.current;
    reading.current = true;
    setBusy(true);
    try {
      const value = event?.raw ?? event?.data;
      if (value) checkPatientPayload(value);
      let result: Preview;
      if (demoBarcodeMode && event) {
        const code = demoPayload(value ?? '');
        const digest = await Crypto.digestStringAsync(
          Crypto.CryptoDigestAlgorithm.SHA256,
          JSON.stringify([Platform.OS === 'android' ? 'android-demo' : 'ios-demo', hospitalSite, code]),
        );
        if (!current()) return;
        const demo = {
          digest,
          target: patient?.id,
          previous,
          lookupOnly: scope !== 'record',
          archiveOnly: scope === 'archive',
        };
        const plan = demoPlan(data, me.id, hospitalSite, demo);
        const photo =
          plan.action === 'open'
            ? undefined
            : await bounded(cameraGate.track(captureDemoCode(cam, event, side.current)));
        result = { demo, plan, photo };
      } else if (barcodeVault) {
        const first = !data.barcodeLinks?.length;
        const picture = await bounded(
          cameraGate.track(cam.takePictureAsync({ pictureRef: true, quality: 1, exif: false })),
          (late) => late.release(),
        );
        try {
          if (!current()) return;
          const checked = barcodeVault.inspectChecked
            ? await barcodeVault.inspectChecked(picture, hospitalSite, first, value ?? '')
            : undefined;
          // Bản Android cũ vẫn cho bấm quét và kiểm tra hai lần bằng mô-đun gốc.
          const scan = checked === undefined ? await barcodeVault.inspect(picture, hospitalSite, first) : checked;
          if (!scan) throw new BarcodeError('Mã chưa rõ hoặc có nhiều mã. Giữ yên một mã trong khung rồi quét lại.');
          if (!current()) {
            discard(scan.token);
            return;
          }
          pending.current = scan.token;
          const target = patient ? { id: patient.id, previous } : undefined;
          const plan = nativeDecision(data, me.id, hospitalSite, scan.digest, scope, target);
          result = {
            native: { scan: { token: scan.token, digest: scan.digest }, plan, first, scope, target },
            plan,
            photo: plan.action === 'open' ? undefined : checked?.photo,
          };
        } finally {
          picture.release();
        }
      } else throw new BarcodeError('Bản cài đặt này chưa hỗ trợ quét mã.');
      if (!current()) return;
      firstRead.current = null;
      setPreview(result);
      setTorch(false);
      setBusy(false);
    } catch (e) {
      if (current()) fail(e);
    }
  };
  const detect = (event: BarcodeScanningResult) => {
    if (!valid() || !ready || saving.current || preview || error || !side.current) return;
    const value = event.raw ?? event.data;
    if (!value) return;
    const next = { value, type: event.type, at: Date.now(), bounds: event.bounds };
    if (!event.bounds?.origin || !event.bounds?.size) {
      setHint('frame');
      return;
    }
    const last = firstRead.current;
    const state = scanStability(last, next, side.current);
    if (state === 'multiple' || (reading.current && last && (last.value !== value || last.type !== next.type))) {
      fail(new BarcodeError('Phát hiện nhiều mã. Che các mã khác rồi quét lại.'));
      return;
    }
    if (reading.current) return;
    const frame = barcodeFrame(next.bounds, side.current);
    setHint(frame);
    if (stale.current) clearTimeout(stale.current);
    stale.current = setTimeout(() => {
      if (reading.current) return;
      firstRead.current = null;
      setHint('frame');
    }, 2000);
    if (frame !== 'inside') {
      firstRead.current = null;
      return;
    }
    if (state === 'start') firstRead.current = next;
    if (state === 'ready') void read(event);
  };
  const confirm = async () => {
    if (!preview || saving.current || !valid()) return;
    saving.current = true;
    setBusy(true);
    try {
      const result =
        'native' in preview
          ? await scanPatient(preview.native, valid)
          : await confirmDemoScan(preview.demo, preview.plan, valid, preview.photo);
      pending.current = undefined;
      if (valid()) onDone(result);
    } catch (e) {
      saving.current = false;
      fail(e);
    }
  };
  const reset = () => {
    if (saving.current) return;
    generation.current++;
    if (stale.current) clearTimeout(stale.current);
    discard(pending.current);
    pending.current = undefined;
    firstRead.current = null;
    reading.current = false;
    setReady(false);
    setBusy(false);
    setTorch(false);
    setSlow(false);
    setHint('frame');
    setPreview(null);
    setError('');
    revival.healthy();
    revival.rest();
    setAttempt((n) => n + 1);
  };
  const manualOption =
    barcodeVault?.inspectChecked && automatic && !busy ? (
      <Button
        label="Chuyển sang chụp mã"
        variant="secondary"
        onPress={() => {
          setManual(true);
          reset();
        }}
      />
    ) : null;
  const plan = preview?.plan;
  const linkedWounds =
    plan && plan.action !== 'create'
      ? data.wounds.filter((w) => w.patientId === plan.patient.id && w.status !== 'closed')
      : [];
  const action =
    plan?.action === 'create'
      ? 'Tạo hồ sơ'
      : plan?.action === 'link'
        ? 'Liên kết mã'
        : plan?.action === 'photo'
          ? previous
            ? 'Thay ảnh mã'
            : 'Lưu ảnh mã'
          : scope === 'active'
            ? 'Xem kết quả'
            : capture && !plan?.patient.archivedAt
              ? 'Tiếp tục'
              : 'Mở hồ sơ';
  const title = previous ? 'Thay ảnh mã' : patient ? 'Liên kết mã' : 'Quét mã';
  return (
    <Screen
      header={<Header back help="barcode" title={title} />}
      footer={
        error ? (
          <Button label="Quét lại" onPress={reset} />
        ) : preview ? (
          <Button key="confirm" label={action} armAfterMs={350} onPress={() => void confirm()} loading={busy} />
        ) : undefined
      }
    >
      {error ? (
        <Card flat>
          <Text accessibilityRole="alert" style={{ color: C.red }}>
            {error}
          </Text>
          {manualOption}
        </Card>
      ) : preview && plan ? (
        <Card>
          <Text style={{ fontWeight: '700', color: C.navy }}>
            {plan.action === 'create'
              ? 'Mã mới trên điện thoại này'
              : plan.action === 'link'
                ? 'Liên kết với ' + patientTitle(plan.patient) + '?'
                : patientTitle(plan.patient) + (plan.patient.archivedAt ? ' · Đã lưu trữ' : '')}
          </Text>
          {linkedWounds.length > 0 && <Muted>{linkedWounds.map(woundShortName).join(' · ')}</Muted>}
          {preview.photo && (
            <Image
              accessibilityLabel="Ảnh mã vừa chụp"
              source={{ uri: 'data:image/jpeg;base64,' + preview.photo }}
              resizeMode="contain"
              style={{ width: '100%', height: 144 }}
            />
          )}
          {plan.action === 'create' && <Muted>Đã có hồ sơ? Mở hồ sơ đó để liên kết mã.</Muted>}
          <Muted>
            {plan.action === 'open'
              ? 'Đối chiếu đúng bệnh nhân trước khi tiếp tục.'
              : 'Kiểm tra mã rõ, đủ hai đầu và không kèm thông tin khác.'}
          </Muted>
          <Button label="Quét lại" variant="secondary" disabled={busy} onPress={reset} />
        </Card>
      ) : (
        <>
          {patient && <Text style={{ fontWeight: '700', color: C.navy }}>{patientTitle(patient)}</Text>}
          <Text accessibilityLiveRegion="polite" style={{ color: C.navy, fontWeight: '600' }}>
            {busy ? 'Đang kiểm tra mã…' : !ready ? 'Đang mở camera…' : automatic ? guidance[hint] : guidance.frame}
          </Text>
          <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
            <View
              onLayout={(e) => {
                side.current = e.nativeEvent.layout.width;
              }}
              style={{
                width: '100%',
                aspectRatio: 1,
                overflow: 'hidden',
                borderRadius: radius.card,
                backgroundColor: C.text,
              }}
            >
              {revival.mounted ? (
                <CameraView
                  ref={camera}
                  facing="back"
                  enableTorch={torch}
                  style={{ flex: 1 }}
                  barcodeScannerSettings={settings}
                  onCameraReady={() => {
                    revival.healthy();
                    setReady(true);
                  }}
                  onBarcodeScanned={automatic ? detect : undefined}
                  onMountError={() =>
                    fail(new BarcodeError('Không mở được camera. Kiểm tra quyền camera rồi thử lại.'))
                  }
                />
              ) : null}
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: space.l,
                  right: space.l,
                  top: '21%',
                  bottom: '21%',
                  borderWidth: 2,
                  borderColor: hint === 'inside' ? C.green : C.onPrimary,
                  borderRadius: radius.m,
                }}
              />
            </View>
          </View>
          {!automatic && <Button label="Chụp mã" loading={busy} disabled={!ready} onPress={() => void read()} />}
          {manual && !busy && (
            <Button
              label="Quét tự động"
              variant="ghost"
              onPress={() => {
                setManual(false);
                reset();
              }}
            />
          )}
          <Button
            label={torch ? 'Tắt đèn' : 'Bật đèn'}
            icon={torch ? 'flash-off-outline' : 'flash-outline'}
            variant="secondary"
            disabled={!ready || busy}
            onPress={() => setTorch((x) => !x)}
          />
          {slow && !busy && (
            <>
              <Muted>Lau ống kính, tránh ánh sáng phản chiếu và giữ máy song song với mã.</Muted>
              {manualOption}
              <Button label="Khởi động lại camera" variant="ghost" onPress={reset} />
            </>
          )}
          <Muted>
            {scope === 'archive'
              ? 'Chỉ tra cứu hồ sơ đã lưu trữ.'
              : scope === 'active'
                ? 'Chỉ tra cứu hồ sơ đang theo dõi.'
                : `${features.demoData || demoBarcodeMode ? 'Chỉ dùng mã thử nghiệm.' : 'Chỉ quét mã của bệnh nhân tham gia thu thập ảnh.'} Ảnh mã được lưu khi xác nhận liên kết.`}
          </Muted>
        </>
      )}
    </Screen>
  );
}
