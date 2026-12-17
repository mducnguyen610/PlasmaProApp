import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Image, View } from 'react-native';
import { confirm } from '@/lib/dialog';
import { fmtDateTime } from '@/lib/format';
import { useStore } from '@/lib/store';
import type { Patient } from '@/lib/types';
import { space } from '@/theme';
import { Button, Card, Disclosure, Muted } from './ui';

export function PatientBarcode({ patient }: { patient: Patient }) {
  const { data, me, readBarcode } = useStore();
  const link = data.barcodeLinks?.find(b => b.patientId === patient.id);
  const [preview, setPreview] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  useFocusEffect(useCallback(() => {
    const clear = () => { version.current++; setPreview(''); };
    const sub = AppState.addEventListener('change', s => { if (s !== 'active') clear(); });
    return () => { clear(); sub.remove(); };
  }, []));
  if (me?.role !== 'doctor' || me.id !== patient.doctorId) return null;
  const scan = () => router.push({ pathname: '/patients/new', params: { id: patient.id } });
  const view = async () => {
    if (preview) { setPreview(''); return; }
    const start = version.current;
    setBusy(true); setMessage('');
    try {
      const bytes = await readBarcode(patient.id);
      if (start === version.current) setPreview('data:image/jpeg;base64,' + bytes);
    } catch { setMessage('Không đọc được ảnh đối chiếu trên máy này.'); }
    finally { setBusy(false); }
  };
  const handover = async () => {
    setBusy(true); setMessage('');
    try {
      const { StorageAccessFramework: saf, EncodingType } = await import('expo-file-system/legacy');
      const dest = await saf.requestDirectoryPermissionsAsync();
      if (!dest.granted) return;
      const bytes = await readBarcode(patient.id);
      const uri = await saf.createFileAsync(dest.directoryUri, patient.code + '-barcode', 'image/jpeg');
      await saf.writeAsStringAsync(uri, bytes, { encoding: EncodingType.Base64 });
      setMessage('Đã xuất ảnh đối chiếu của ' + patient.code + '.');
    } catch { setMessage('Chưa xuất được ảnh. Kiểm tra quyền ghi vào thư mục đã chọn.'); }
    finally { setBusy(false); }
  };
  return <Card><Disclosure onToggle={open => { if (!open) { version.current++; setPreview(''); } }} title="Mã bệnh viện" icon="barcode-outline" summary={link ? 'Đã liên kết' : 'Chưa liên kết'}>
    <View style={{ gap: space.m }}>
      {link && <>
        {preview && <Image style={{ width: '100%', height: 180 }} resizeMode="contain" source={{ uri: preview }} accessibilityLabel="Ảnh mã đối chiếu" />}
        <Button label={preview ? 'Ẩn ảnh mã' : 'Xem ảnh mã'} variant="secondary" disabled={busy} onPress={() => void view()} />
        <Button label="Xuất ảnh đối chiếu" variant="secondary" disabled={busy} onPress={() =>
          confirm('Bàn giao ảnh ' + patient.code, 'Bản JPEG xuất ra không được mã hóa. Chỉ chọn thư mục bàn giao được bệnh viện cho phép. Không dùng thư mục dữ liệu AI.', () => void handover(), 'Chọn thư mục')} />
        {link.history.slice().reverse().map((h, i) => <Muted key={i}>{h.action === 'link' ? 'Liên kết' : 'Thay ảnh'} · {fmtDateTime(h.at)} · {data.accounts.find(a => a.id === h.doctorId)?.name ?? h.doctorId}</Muted>)}
      </>}
      {!patient.archivedAt && <Button variant="ghost" disabled={busy} label={link ? 'Thay ảnh mã' : 'Liên kết mã bệnh viện'} onPress={() =>
        confirm(patient.code, link ? 'Ảnh cũ sẽ được thay sau khi quét đúng mã đã liên kết.' : 'Kiểm tra đúng bệnh nhân trước khi gắn mã vào hồ sơ này.', scan, 'Tiếp tục')} />}
      {!!message && <Muted>{message}</Muted>}
    </View>
  </Disclosure></Card>;
}
