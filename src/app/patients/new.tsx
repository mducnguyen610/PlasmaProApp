import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Header, Muted, Screen } from '@/components/ui';
import { nextPatientCode } from '@/lib/captureRecord';
import { useStore } from '@/lib/store';
import type { Patient } from '@/lib/types';
import { C, numeric, T } from '@/theme';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 8): tạo hồ sơ chỉ bằng mã tự sinh (BN-001, BN-002, ...), duy nhất.
 * Không hỏi họ tên, số điện thoại, địa chỉ, ngày sinh, năm sinh hay thông tin định danh trực tiếp khác. Không có công tắc
 * chuyển giữa hồ sơ định danh và ẩn danh. Hồ sơ cũ có họ tên giữ nguyên, không bị xóa.
 * Dữ liệu theo mã vẫn không phải là dữ liệu ẩn danh hoàn toàn (ảnh vết thương, ngày chụp, liên kết hồ sơ): quyền truy cập,
 * bảo vệ ảnh và quy trình dữ liệu nghiên cứu giữ nguyên. Tài khoản bệnh nhân (nếu cần) cấp sau ở trang hồ sơ.
 */
export default function NewPatient() {
  const { data, me, addCodePatient } = useStore();
  const [created, setCreated] = useState<Patient | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  if (me?.role !== 'doctor') return <NoAccess />;
  const preview = nextPatientCode(data.patients, data.counters.patient).code;
  const create = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { setCreated(await addCodePatient()); }
    catch (e) { setError(e instanceof Error ? e.message : 'Chưa tạo được hồ sơ.'); lock.current = false; }
    finally { setBusy(false); }
  };
  if (created) {
    return (
      <Screen header={<Header back title="Đã tạo hồ sơ" />}
        footer={<View style={{ gap: 10 }}>
          <Button label="Chụp ảnh vết thương mới cho hồ sơ này" icon="camera" onPress={() => router.replace({ pathname: '/wound-new/[patientId]', params: { patientId: created.id, chup: '1' } })} />
          <Button label="Mở hồ sơ" variant="secondary" onPress={() => router.replace({ pathname: '/patients/[id]', params: { id: created.id } })} />
        </View>}>
        <Card testID="ho-so-vua-tao">
          <Text style={{ color: C.textSoft, fontSize: T.small }}>Mã hồ sơ</Text>
          <Text accessibilityRole="header" style={{ color: C.text, fontSize: 28, fontWeight: '700' }}>{created.code}</Text>
          <Muted>Hồ sơ chưa có vết thương. Vết thương được tạo khi chụp ảnh theo luồng “Vết thương mới”.</Muted>
        </Card>
      </Screen>
    );
  }
  return (
    <Screen header={<Header back title="Tạo hồ sơ" />}
      footer={<View style={{ gap: 8 }}>{error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
        <Button label={`Tạo hồ sơ ${preview}`} icon="person-add-outline" loading={busy} onPress={() => void create()} /></View>}>
      {/* 02/12/2026 (tối ưu 22 màn, màn 03): mã sẽ cấp là thông tin chính, cỡ lớn; một dòng về định danh thay đoạn giải thích. */}
      <Card testID="ma-se-cap">
        <Text style={{ color: C.textSoft, fontSize: T.small }}>Mã sẽ cấp</Text>
        <Text accessibilityRole="header" style={[{ color: C.text, fontSize: 28, lineHeight: 34, fontWeight: '700' }, numeric]}>{preview}</Text>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          <Ionicons name="shield-checkmark-outline" size={18} color={C.green} style={{ marginTop: 2 }} />
          <Text style={{ flex: 1, color: C.textBody, fontSize: T.small }}>Không thu thập họ tên, ngày sinh, số điện thoại. Hồ sơ theo mã vẫn là dữ liệu sức khỏe cần bảo vệ.</Text>
        </View>
      </Card>
    </Screen>
  );
}
