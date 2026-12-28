import { patientTitle } from '@/lib/patient/patientIdentity';
import { confirm, notify, success } from '@/lib/dialog';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Image, View } from 'react-native';
import { demoBarcodeMode } from '@/lib/patient/barcodeVault';
import { fmtDateTime } from '@/lib/format';
import { useStore } from '@/lib/store';
import type { Patient } from '@/lib/types';
import { space } from '@/theme';
import { Button, Muted } from '../base/ui';

export function PatientBarcode({ patient, onScan }: { patient: Patient; onScan: () => void }) {
  const { data, me, readBarcode } = useStore();
  const link = data.barcodeLinks?.find((b) => b.patientId === patient.id);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const clear = () => {
        version.current++;
        setPreview('');
      };
      const sub = AppState.addEventListener('change', (s) => {
        if (s !== 'active') clear();
      });
      return () => {
        clear();
        sub.remove();
      };
    }, []),
  );
  if (me?.role !== 'doctor' || me.id !== patient.doctorId) return null;
  const scan = () => {
    onScan();
    router.push({ pathname: '/patients/new', params: { id: patient.id } });
  };
  const view = async () => {
    if (preview) {
      setPreview('');
      return;
    }
    const start = version.current;
    setBusy(true);
    try {
      const bytes = await readBarcode(patient.id);
      if (start === version.current) setPreview('data:image/jpeg;base64,' + bytes);
    } catch {
      notify('Không đọc được ảnh đối chiếu', 'Kiểm tra ảnh đã lưu trên điện thoại.', view);
    } finally {
      setBusy(false);
    }
  };
  if (demoBarcodeMode) {
    const demo = data.demoBarcodeLinks?.find((b) => b.patientId === patient.id);
    return (
      <View style={{ gap: space.m }}>
        <Muted>
          {demo?.fileId
            ? `Đã lưu ảnh mã lúc ${fmtDateTime(demo.at)}.`
            : demo
              ? 'Mã đã liên kết nhưng chưa có ảnh.'
              : 'Chưa liên kết mã thử nghiệm.'}
        </Muted>
        {demo?.fileId && (
          <>
            {preview && (
              <Image
                style={{ width: '100%', height: 180 }}
                resizeMode="contain"
                source={{ uri: preview }}
                accessibilityLabel="Ảnh mã đối chiếu"
              />
            )}
            <Button
              label={preview ? 'Ẩn ảnh mã' : 'Xem ảnh mã'}
              variant="secondary"
              disabled={busy}
              onPress={() => void view()}
            />
          </>
        )}
        <Muted>Chỉ dùng mã thử nghiệm. Ảnh chỉ lưu trên điện thoại này.</Muted>
        {!patient.archivedAt && (
          <Button
            disabled={busy}
            label={demo?.fileId ? 'Thay ảnh mã' : demo ? 'Bổ sung ảnh mã' : 'Liên kết mã thử nghiệm'}
            onPress={scan}
          />
        )}
      </View>
    );
  }
  const handover = async () => {
    setBusy(true);
    try {
      const { StorageAccessFramework: saf, EncodingType } = await import('expo-file-system/legacy');
      const dest = await saf.requestDirectoryPermissionsAsync();
      if (!dest.granted) return;
      const bytes = await readBarcode(patient.id);
      const uri = await saf.createFileAsync(dest.directoryUri, `anh-doi-chieu-${Date.now()}`, 'image/jpeg');
      await saf.writeAsStringAsync(uri, bytes, { encoding: EncodingType.Base64 });
      success('Đã xuất ảnh đối chiếu', `${patientTitle(patient)}.`);
    } catch {
      notify('Chưa xuất được ảnh', 'Kiểm tra quyền ghi vào thư mục đã chọn.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: space.m }}>
      <Muted>{link ? 'Đã liên kết' : 'Chưa liên kết'}</Muted>
      {link && (
        <>
          {preview && (
            <Image
              style={{ width: '100%', height: 180 }}
              resizeMode="contain"
              source={{ uri: preview }}
              accessibilityLabel="Ảnh mã đối chiếu"
            />
          )}
          <Button
            label={preview ? 'Ẩn ảnh mã' : 'Xem ảnh mã'}
            variant="secondary"
            disabled={busy}
            onPress={() => void view()}
          />
          <Button
            label="Xuất ảnh đối chiếu"
            variant="secondary"
            disabled={busy}
            onPress={() =>
              confirm(
                `Xuất ảnh đối chiếu của ${patientTitle(patient)}?`,
                'Ảnh xuất ra không được mã hóa.\nChỉ chọn thư mục bàn giao được bệnh viện cho phép, không chọn thư mục dữ liệu AI.',
                () => void handover(),
                'Chọn thư mục',
              )
            }
          />
          {link.history
            .slice()
            .reverse()
            .map((h, i) => (
              <Muted key={i}>
                {h.action === 'link' ? 'Liên kết' : 'Thay ảnh'} · {fmtDateTime(h.at)} ·{' '}
                {data.accounts.find((a) => a.id === h.doctorId)?.name ?? h.doctorId}
              </Muted>
            ))}
        </>
      )}
      {!patient.archivedAt && (
        <Button
          variant="ghost"
          disabled={busy}
          label={link ? 'Thay ảnh mã' : 'Liên kết mã bệnh viện'}
          onPress={() =>
            confirm(
              link ? `Thay ảnh mã của ${patientTitle(patient)}?` : `Gắn mã vào hồ sơ này?`,
              link ? 'Ảnh cũ được thay sau khi quét đúng mã đã liên kết.' : 'Kiểm tra đúng bệnh nhân trước khi gắn mã.',
              scan,
              'Tiếp tục',
            )
          }
        />
      )}
    </View>
  );
}
