import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { IssueNotice } from '@/components/RecordParts';
import { BottomActionBar, Button, Card, Header, InfoRow, Muted, Notice, Screen } from '@/components/ui';
import { deviceWarnings, type DeviceReading } from '@/lib/deviceCheck';
import { readDevice } from '@/lib/deviceCheckRead';
import { SEND_STATE_LABEL, sendStateOf } from '@/lib/photoSend';
import { fmtDateTime } from '@/lib/format';
import { notify } from '@/lib/dialog';
import { issue } from '@/lib/errorCatalog';
import { pickPhoto, type PickedPhoto } from '@/lib/photos';
import { useLookups, useStore } from '@/lib/store';
import { C } from '@/theme';

/**
 * Giai đoạn B (CN2 A9): bệnh nhân chụp ảnh vết sau một phiên điều trị tại nhà. Ảnh gắn đúng phiên (DeviceSession.sessionId)
 * và vết của phiên, mang sẵn loại "Ảnh sau điều trị"; bác sĩ thấy trong dòng thời gian và gán nhãn như ảnh khác.
 * Bệnh nhân không đo, không gán nhãn. Store kiểm lại: chỉ vết của chính mình, phiên từ máy của mình.
 * 30/11/2026 (FR9, FR14): quyền theo chủ phiên (đổi máy vẫn gửi được ảnh cho phiên cũ của mình; người nhận lại máy không mở được phiên
 * của người trước). Phiên chưa xác định vết thì giữ để đối soát, không cho bệnh nhân tự chọn vết.
 */
export default function PatientPhoto() {
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();
  const { me, data, addImage, sendPatientImage } = useStore();
  const { patient, wound, ownerOf, account } = useLookups();
  const p = patient(me?.patientId);
  const ses = data.sessions.find((s) => s.sessionId === sessionId);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  // 08/12/2026: ảnh đã lưu trên máy (mã ảnh); màn ở lại để hiện trạng thái gửi thật, không quay về ngay.
  const [savedId, setSavedId] = useState<string | null>(null);
  const [device, setDevice] = useState<DeviceReading | null>(null);
  useEffect(() => { let alive = true; void readDevice().then((r) => { if (alive) setDevice(r); }); return () => { alive = false; }; }, []);
  const allowLeave = useDiscardGuard(photo !== null && !savedId);

  if (me?.role !== 'patient' || !p) return <NoAccess />;
  if (!ses || ownerOf(ses) !== p.id) return <NoAccess notFound />;
  const woundId = ses.woundId;
  const w = wound(woundId);

  const pick = async (source: 'camera' | 'library') => {
    try { const r = await pickPhoto(source); if (r) setPhoto(r); }
    catch { notify('Không đọc được ảnh', 'Vui lòng chọn lại ảnh.'); }
  };
  const saved = savedId ? data.images.find((i) => i.id === savedId) : undefined;
  const state = saved ? sendStateOf(saved) : null;
  const doctor = account(p.doctorId);
  const contact = doctor ? `bác sĩ ${doctor.name}` : 'bác sĩ hoặc cơ sở điều trị';
  // Lưu trên máy trước (một lần), rồi gửi. Gửi lại chỉ gửi ảnh đã lưu, không tạo ảnh mới.
  const send = async () => {
    if (!photo || !woundId || lock.current) return;
    lock.current = true; setBusy(true);
    let id = savedId;
    try {
      if (!id) {
        const im = await addImage({ woundId, uri: photo.uri, ext: photo.ext, captureDate: photo.captureDate, source: 'patient', sessionId: ses.sessionId });
        id = im.id; setSavedId(id); allowLeave();
      }
    } catch {
      lock.current = false; setBusy(false);
      const error = issue('save_failed');
      notify(error.problem, error.meaning + ' ' + error.fix, send);
      return;
    }
    try { await sendPatientImage(id); } catch { /* trạng thái gửi đã ghi trong dữ liệu */ }
    finally { lock.current = false; setBusy(false); }
  };

  return (
    <Screen header={<Header back title="Ảnh sau điều trị" subtitle="Ảnh chỉ lưu trên thiết bị này" />}
      footer={<View style={{ gap: 8 }}>
        {saved ? <BottomActionBar>
            {state === 'failed' ? <Button label="Gửi lại" icon="refresh-outline" variant="secondary" loading={busy} onPress={send} /> : null}
            <Button label="Xong" icon="checkmark" variant="primary" disabled={busy} onPress={() => router.back()} />
          </BottomActionBar>
          : photo
          ? <BottomActionBar>
            <Button label="Chọn lại" variant="secondary" disabled={busy} onPress={() => setPhoto(null)} />
            <Button label="Lưu ảnh" icon="save-outline" loading={busy} disabled={!woundId} reason="Phiên chưa xác định được vết thương." onPress={send} />
          </BottomActionBar>
          : !woundId ? null : <BottomActionBar>
            <Button label="Chọn ảnh có sẵn" icon="images-outline" variant="secondary" onPress={() => void pick('library')} />
            <Button label="Chụp ảnh" icon="camera" onPress={() => void pick('camera')} />
          </BottomActionBar>}
      </View>}>
      <Card>
        <InfoRow label="Phiên điều trị" value={fmtDateTime(ses.start)} />
        <InfoRow label="Thời lượng" value={`${ses.durationMin} phút`} />
        <InfoRow label="Vết thương" value={w ? `${w.code}: ${w.location}` : 'Chưa xác định'} />
        {ses.planVersion ? <InfoRow label="Phác đồ áp dụng" value={`Phiên bản ${ses.planVersion}`} /> : null}
      </Card>
      {!woundId && <Notice icon="link-outline">Chưa thể lưu ảnh. Vui lòng chờ bác sĩ xác định vết thương của phiên này.</Notice>}
      {device ? deviceWarnings(device).map((c) => <IssueNotice key={c} code={c} />) : null}
      {saved && state ? <View testID="trang-thai-gui" style={{ gap: 8 }}>
        <Notice tone={state === 'sent' || state === 'saved_local' ? 'green' : state === 'failed' ? 'red' : state === 'sending' ? 'blue' : 'amber'} icon={state === 'failed' ? 'alert-circle-outline' : state === 'sending' ? 'time-outline' : 'checkmark-circle-outline'}>
          <Text style={{ color: C.text, fontWeight: '700' }}>{state === 'sending' ? 'Đang xử lý' : SEND_STATE_LABEL[state]}</Text>
          {'\n'}
          <Text style={{ color: C.textBody }}>{state === 'sent' ? 'Nơi nhận đã xác nhận nhận được ảnh.' : state === 'sending' ? 'Vui lòng giữ ứng dụng mở.' : 'Ảnh chỉ lưu trên thiết bị này. Ứng dụng không gửi ảnh đến bác sĩ.'}</Text>
        </Notice>
        {state === 'failed' ? <IssueNotice code="send_failed" actions={['resend']} onAction={{ resend: () => void send() }} /> : null}
      </View> : null}
      {photo
        ? <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: photo.width && photo.height ? photo.width / photo.height : 4 / 3, borderRadius: 16 }} contentFit="cover" accessibilityLabel="Ảnh vừa chọn" />
        : <Notice tone="blue" icon="camera-outline">Chụp thẳng vết thương, đủ sáng, cách khoảng 30 cm, lau sạch ống kính trước khi chụp.</Notice>}
      {/* 08/12/2026: hướng dẫn an toàn ngắn khi chụp tại nhà (tham khảo tài liệu Minuteful for Wound tr. 6). Không đổi quy trình dùng máy plasma. */}
      <Card testID="huong-dan-tai-nha" style={{ gap: 4 }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>Lưu ý khi chụp tại nhà</Text>
        <Muted>• Nếu cần bác sĩ xem ảnh, hãy liên hệ trực tiếp.</Muted>
        <Muted>{`• Vết thương đau hơn, sưng đỏ, chảy dịch hay có mùi bất thường, hãy liên hệ ${contact}.`}</Muted>
        <Muted>• Hãy tái khám đúng hẹn. Việc lưu ảnh không thay thế lần khám.</Muted>
      </Card>
    </Screen>
  );
}
