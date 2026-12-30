import { PhotoPreview } from '@/components/images/PhotoViewer';
import { router, useLocalSearchParams, useIsFocused, useFocusEffect, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { cropPhoto, discardShot } from '@/lib/capture/cropPhoto';
import { WHOLE_RATIO } from '@/lib/capture/square';
import { analyzeImage } from '@/lib/capture/analyzeImage';
import { DEFAULT_ROI } from '@/lib/capture/quality';
import { CAPTURE_DISTANCE } from '@/lib/capture/readiness';
import { discardTempPhoto } from '@/lib/capture/tempPhoto';
import { awaitShot, SHOT_TIMEOUT_MS } from '@/lib/capture/cameraRevival';
import { cameraGate } from '@/lib/capture/cameraGate';
import { useCameraRevival } from '@/lib/capture/useCameraRevival';
import { localDay } from '@/lib/plan/course';
import { View, useWindowDimensions } from 'react-native';

import { NoAccess } from '@/components/roles/Guard';
import { useActivityDay } from '@/components/base/ActivityHeading';
import { Text } from '@/components/base/Text';
import { useDiscardGuard } from '@/components/base/useDiscardGuard';
import { IssueNotice } from '@/components/wound/RecordParts';
import {
  BottomActionBar,
  Button,
  Card,
  Empty,
  Header,
  InfoRow,
  LinkRow,
  ListCard,
  Muted,
  Notice,
  Screen,
  Section,
} from '@/components/base/ui';
import { deviceWarnings, type DeviceReading } from '@/lib/equipment/deviceCheck';
import { readDevice } from '@/lib/equipment/deviceCheckRead';
import { SEND_STATE_DETAIL, SEND_STATE_LABEL, sendStateOf } from '@/lib/images/photoSend';
import { recordMoment } from '@/lib/roles/activityGroups';
import { notify } from '@/lib/dialog';
import { issue } from '@/lib/errorCatalog';
import { pickPhoto, type PickedPhoto } from '@/lib/images/photos';
import { useLookups, useStore } from '@/lib/store';
import { woundShortName } from '@/lib/wound/woundLocation';
import { C, radius, space, stage, T } from '@/theme';

/**
 * Giai đoạn B (CN2 A9): bệnh nhân chụp ảnh vết sau một phiên điều trị tại nhà. Ảnh gắn đúng phiên (DeviceSession.sessionId)
 * và vết của phiên, mang sẵn loại "Ảnh sau điều trị"; bác sĩ thấy trong dòng thời gian và gán nhãn như ảnh khác.
 * Bệnh nhân không đo, không gán nhãn. Store kiểm lại: chỉ vết của chính mình, phiên từ máy của mình.
 * FR9, FR14: quyền theo chủ phiên (đổi máy vẫn gửi được ảnh cho phiên cũ của mình; người nhận lại máy không mở được phiên
 * của người trước). Phiên chưa xác định vết thì giữ để đối soát, không cho bệnh nhân tự chọn vết.
 */
export default function PatientPhoto() {
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();
  const { me, data, addImage, sendPatientImage } = useStore();
  const { patient, wound, ownerOf, account } = useLookups();
  const today = useActivityDay();
  const p = patient(me?.patientId);
  const ses = data.sessions.find((s) => s.sessionId === sessionId);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  // Cảnh báo mờ, tối của ảnh đang chọn (cùng bộ kiểm tra với buồng chụp, chưa được kiểm chứng). Chỉ nhắc, không chặn lưu.
  const [check, setCheck] = useState<{ uri: string; text: string } | null>(null);
  const [permission, ask] = useCameraPermissions();
  const focused = useIsFocused();
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const camera = useRef<CameraView>(null);
  const { width, height } = useWindowDimensions();
  const revival = useCameraRevival(live && focused, !ready && !busy, {
    onReopen: () => setReady(false),
    onDead: () => {
      setLive(false);
      setReady(false);
      notify(
        issue('camera_silent').problem,
        'Hãy thử lại hoặc chọn ảnh từ thư viện. Nếu vẫn lỗi, hãy khởi động lại điện thoại.',
      );
    },
  });
  useFocusEffect(
    useCallback(
      () => () => {
        setLive(false);
        setReady(false);
      },
      [],
    ),
  );
  const lock = useRef(false);
  // Ảnh đã lưu trên máy (mã ảnh); màn ở lại để hiện trạng thái gửi thật, không quay về ngay.
  const [savedId, setSavedId] = useState<string | null>(null);
  const [device, setDevice] = useState<DeviceReading | null>(null);
  useEffect(() => {
    let alive = true;
    void readDevice().then((r) => {
      if (alive) setDevice(r);
    });
    return () => {
      alive = false;
    };
  }, []);
  const allowLeave = useDiscardGuard(photo !== null && !savedId);
  // Quay lại khi camera đang mở chỉ đóng camera, giống nút "Hủy". Đang chụp thì chờ chụp xong.
  usePreventRemove(live && focused, () => {
    if (!lock.current) setLive(false);
  });
  // Ảnh tạm được xóa khi chọn lại hoặc rời màn (ảnh đã lưu là bản chép riêng). Đang lưu dở thì không xóa.
  const tempUri = photo?.uri;
  useEffect(() => {
    if (!tempUri) return;
    let alive = true;
    void analyzeImage(tempUri, DEFAULT_ROI).then((q) => {
      const problems = [q.sharpness === 'warn' && 'mờ', q.lighting === 'warn' && 'tối hoặc chói']
        .filter(Boolean)
        .join(', ');
      if (alive && problems)
        setCheck({ uri: tempUri, text: `Ảnh có vẻ bị ${problems}. Hãy phóng to để xem, rồi chụp lại nếu không rõ.` });
    });
    return () => {
      alive = false;
    };
  }, [tempUri]);
  useEffect(
    () => () => {
      if (tempUri && !lock.current) void discardTempPhoto([tempUri]);
    },
    [tempUri],
  );

  if (me?.role !== 'patient' || !p) return <NoAccess />;
  // Mở từ menu (không kèm phiên): chọn phiên trước, chỉ gồm phiên của chính bệnh nhân đã gắn vết thương.
  if (!sessionId) {
    const own = data.sessions
      .filter((s) => ownerOf(s) === p.id && !!s.woundId)
      .sort((a, b) => b.start.localeCompare(a.start))
      .slice(0, 10);
    return (
      <Screen header={<Header back help="afterPhoto" title="Ảnh sau điều trị" identity={{ patient: p }} />}>
        {own.length ? (
          <Section title="Chọn lần điều trị" testID="chon-phien">
            <ListCard>
              {own.map((s) => {
                const x = wound(s.woundId);
                return (
                  <LinkRow
                    key={s.sessionId}
                    testID={`chon-phien-${s.sessionId}`}
                    icon="camera-outline"
                    tone="blue"
                    title={recordMoment(s.start, today)}
                    sub={x ? woundShortName(x) : undefined}
                    onPress={() => router.setParams({ sessionId: s.sessionId })}
                  />
                );
              })}
            </ListCard>
          </Section>
        ) : (
          <Empty icon="camera-outline" text="Chưa có lần điều trị nào để lưu ảnh." />
        )}
      </Screen>
    );
  }
  if (!ses || ownerOf(ses) !== p.id) return <NoAccess notFound />;
  const woundId = ses.woundId;
  const w = wound(woundId);

  const pick = async (source: 'camera' | 'library') => {
    try {
      if (source === 'camera') {
        if (permission?.granted || (await ask()).granted) {
          revival.healthy();
          setReady(false);
          setLive(true);
        } else notify('Chưa được cấp quyền', 'Hãy cho phép dùng camera trong Cài đặt hoặc chọn ảnh từ thư viện.');
        return;
      }
      const r = await pickPhoto(source);
      if (r) setPhoto(r);
    } catch {
      notify('Không đọc được ảnh', 'Hãy chọn lại ảnh.');
    }
  };
  if (live && focused && woundId) {
    const capture = async () => {
      const current = camera.current;
      if (!current || !ready || lock.current) return;
      lock.current = true;
      setBusy(true);
      try {
        const captureDate = localDay(new Date().toISOString());
        const taken = await awaitShot(
          cameraGate.track(current.takePictureAsync({ quality: 1, imageType: 'jpg', skipProcessing: false })),
          SHOT_TIMEOUT_MS,
          () => {},
          (late) => {
            if (late?.uri) void discardTempPhoto([late.uri]);
          },
        );
        if (taken.kind !== 'done') {
          if (camera.current !== current) return;
          notify('Chưa chụp được ảnh', 'Camera đang mở lại. Hãy chụp lại khi thấy hình.');
          revival.revive();
          return;
        }
        const shot = taken.value;
        if (!shot?.uri) throw new Error();
        const result = await cropPhoto(
          { uri: shot.uri, width: shot.width, height: shot.height, ext: 'jpg', captureDate, sourceDateKnown: true },
          WHOLE_RATIO,
        );
        if (camera.current !== current) {
          await discardShot(result);
          return;
        }
        setPhoto(result);
        setLive(false);
      } catch {
        if (camera.current === current) notify('Chưa chụp được ảnh', 'Hãy thử lại hoặc chọn ảnh từ thư viện.');
      } finally {
        lock.current = false;
        setBusy(false);
      }
    };
    return (
      <Screen
        header={
          <Header title="Chụp ảnh" identity={{ patient: p, wound: w?.code, location: w ? woundShortName(w) : '' }} />
        }
        footer={
          <BottomActionBar>
            <Button label="Hủy" variant="secondary" disabled={busy} onPress={() => setLive(false)} />
            <Button label="Chụp ảnh" icon="camera" disabled={!ready} loading={busy} onPress={capture} />
          </BottomActionBar>
        }
      >
        <View
          testID="patient-camera-frame"
          style={{
            width: Math.min(width - 32, Math.max(180, (height - 220) * WHOLE_RATIO)),
            maxWidth: '100%',
            aspectRatio: WHOLE_RATIO,
            alignSelf: 'center',
            overflow: 'hidden',
            borderRadius: radius.m,
            backgroundColor: stage.bg,
          }}
        >
          {revival.mounted ? (
            <CameraView
              ref={camera}
              style={{ flex: 1 }}
              facing="back"
              onCameraReady={() => {
                revival.healthy();
                setReady(true);
              }}
              onMountError={() => {
                setLive(false);
                notify('Không mở được camera', 'Hãy thử lại hoặc chọn ảnh từ thư viện.');
              }}
            />
          ) : null}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: space.s,
              right: space.s,
              bottom: space.s,
              padding: space.s,
              borderRadius: radius.s,
              backgroundColor: stage.surface,
            }}
          >
            <Text
              style={{ color: stage.text, textAlign: 'center', fontSize: T.small, fontWeight: '600' }}
            >{`Đặt trọn vết thương trong khung. Cách ${CAPTURE_DISTANCE}.`}</Text>
          </View>
        </View>
      </Screen>
    );
  }
  const saved = savedId ? data.images.find((i) => i.id === savedId) : undefined;
  const state = saved ? sendStateOf(saved) : null;
  const doctor = account(p.doctorId);
  const contact = doctor ? doctor.name : 'bác sĩ hoặc cơ sở điều trị';
  // Lưu trên máy trước (một lần), rồi gửi. Gửi lại chỉ gửi ảnh đã lưu, không tạo ảnh mới.
  const send = async () => {
    if (!photo || !woundId || lock.current) return;
    lock.current = true;
    setBusy(true);
    let id = savedId;
    try {
      if (!id) {
        const im = await addImage({
          woundId,
          uri: photo.uri,
          ext: photo.ext,
          captureDate: photo.captureDate,
          source: 'patient',
          sessionId: ses.sessionId,
        });
        id = im.id;
        setSavedId(id);
        allowLeave();
      }
    } catch {
      lock.current = false;
      setBusy(false);
      const error = issue('save_failed');
      notify(error.problem, error.meaning + ' ' + error.fix, send);
      return;
    }
    try {
      await sendPatientImage(id);
    } catch {
      /* trạng thái gửi đã ghi trong dữ liệu */
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen
      header={
        <Header
          back
          help="afterPhoto"
          title="Ảnh sau điều trị"
          identity={{ patient: p, wound: w?.code, location: w ? woundShortName(w) : 'Chưa xác định vết thương' }}
        />
      }
      footer={
        <View style={{ gap: space.s }}>
          {saved ? (
            <BottomActionBar>
              {state === 'failed' ? (
                <Button label="Gửi lại" icon="refresh-outline" variant="secondary" loading={busy} onPress={send} />
              ) : null}
              <Button label="Xong" icon="checkmark" variant="primary" disabled={busy} onPress={() => router.back()} />
            </BottomActionBar>
          ) : photo ? (
            <BottomActionBar>
              <Button label="Chọn lại" variant="secondary" disabled={busy} onPress={() => setPhoto(null)} />
              <Button
                label="Lưu ảnh"
                icon="save-outline"
                loading={busy}
                disabled={!woundId}
                reason="Lần điều trị này chưa gắn với vết thương nào."
                onPress={send}
              />
            </BottomActionBar>
          ) : !woundId ? null : (
            <BottomActionBar>
              <Button label="Chọn ảnh" icon="images-outline" variant="secondary" onPress={() => void pick('library')} />
              <Button label="Chụp ảnh" icon="camera" onPress={() => void pick('camera')} />
            </BottomActionBar>
          )}
        </View>
      }
    >
      <Card flat>
        <InfoRow label="Lần điều trị" value={recordMoment(ses.start, today)} />
      </Card>
      {!woundId && (
        <Notice icon="link-outline">
          Chưa lưu được ảnh vì chưa rõ lần điều trị này của vết thương nào. Hãy gọi bác sĩ.
        </Notice>
      )}
      {device ? deviceWarnings(device).map((c) => <IssueNotice key={c} code={c} />) : null}
      {saved && state ? (
        <View testID="trang-thai-gui" style={{ gap: space.s }}>
          <Notice
            tone={
              state === 'sent' || state === 'saved_local'
                ? 'green'
                : state === 'failed'
                  ? 'red'
                  : state === 'sending'
                    ? 'blue'
                    : 'amber'
            }
            icon={
              state === 'failed'
                ? 'alert-circle-outline'
                : state === 'sending'
                  ? 'time-outline'
                  : 'checkmark-circle-outline'
            }
          >
            <Text style={{ color: C.text, fontWeight: '700' }}>
              {state === 'sending' ? 'Đang xử lý' : SEND_STATE_LABEL[state]}
            </Text>
            {'\n'}
            <Text style={{ color: C.textBody }}>{SEND_STATE_DETAIL[state]}</Text>
          </Notice>
          {state === 'failed' ? (
            <IssueNotice code="send_failed" actions={['resend']} onAction={{ resend: () => void send() }} />
          ) : null}
        </View>
      ) : null}
      {!saved && photo && check?.uri === photo.uri ? <Notice icon="alert-circle-outline">{check.text}</Notice> : null}
      {photo ? (
        <PhotoPreview source={{ uri: photo.uri }} title="Ảnh vừa chọn" label="Phóng to ảnh vừa chọn" />
      ) : (
        <Notice
          tone="blue"
          icon="camera-outline"
        >{`Lau ống kính. Chụp thẳng, đủ sáng, cách vết thương ${CAPTURE_DISTANCE}.`}</Notice>
      )}
      {/* Hướng dẫn an toàn ngắn khi chụp tại nhà (tham khảo tài liệu Minuteful for Wound tr. 6). Không đổi quy trình dùng máy plasma. */}
      <Section title="Lưu ý khi chụp tại nhà" testID="huong-dan-tai-nha">
        <Card flat>
          {!saved && (
            <Text style={{ color: C.textBody }}>
              Ảnh mới lưu trên điện thoại này. Muốn bác sĩ xem, hãy mang theo khi tái khám hoặc gọi trực tiếp.
            </Text>
          )}
          <Text
            style={{ color: C.textBody }}
          >{`Nếu vết thương đau hơn, sưng đỏ, chảy dịch hoặc có mùi lạ, hãy gọi ${contact}.`}</Text>
          <Muted>Chụp ảnh tại nhà không thay cho đi khám. Hãy tái khám đúng hẹn.</Muted>
        </Card>
      </Section>
    </Screen>
  );
}
