import { useRef, useState } from 'react';

import { Sheet } from '@/components/base/Sheet';
import { Button, Field, InfoRow } from '@/components/base/ui';
import { catalogErrors, DEVICE_MODEL } from '@/lib/equipment/deviceState';
import { notify, success } from '@/lib/dialog';
import { useStore } from '@/lib/store';
import type { Device } from '@/lib/types';

/**
 * Biểu mẫu đăng ký máy mới hoặc sửa mã và số sê-ri của máy (chỉ quản trị viên; quyền do kho dữ liệu kiểm).
 * Nội dung đang nhập được giữ khi đóng bảng, vì thành phần này luôn nằm trong màn.
 */
export function DeviceForm({ visible, device, onClose }: { visible: boolean; device?: Device; onClose: () => void }) {
  const { data, registerDevice, updateDevice } = useStore();
  const [code, setCode] = useState(device?.code ?? '');
  const [serial, setSerial] = useState(device?.serial ?? '');
  const [busy, setBusy] = useState(false);
  // Chặn lần bấm thứ hai trước khi màn kịp vẽ lại để không đăng ký trùng.
  const submitting = useRef(false);
  const form = { code, serial };
  const err = catalogErrors(form, data.devices, device?.id);
  const save = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      if (device) await updateDevice(device.id, form);
      else await registerDevice(form);
    } catch (e) {
      notify(device ? 'Chưa lưu được' : 'Chưa đăng ký được máy', e instanceof Error ? e.message : String(e));
      return;
    } finally {
      submitting.current = false;
      setBusy(false);
    }
    success(device ? 'Đã lưu thông tin máy' : `Đã đăng ký máy ${code.trim().toUpperCase()}`);
    if (!device) {
      setCode('');
      setSerial('');
    }
    onClose();
  };
  return (
    <Sheet
      visible={visible}
      title={device ? 'Sửa thông tin máy' : 'Đăng ký máy'}
      onClose={onClose}
      testID="bang-dang-ky-thiet-bi"
    >
      <Field
        label="Mã máy"
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        placeholder="TB-004"
        error={code ? err.code : null}
      />
      <Field
        label="Số sê-ri"
        value={serial}
        onChangeText={setSerial}
        autoCapitalize="characters"
        placeholder="Số in trên nhãn máy"
        error={serial ? err.serial : null}
      />
      <InfoRow label="Dòng máy" value={device?.model ?? DEVICE_MODEL} />
      <Button
        label={device ? 'Lưu thay đổi' : 'Đăng ký'}
        icon={device ? 'save-outline' : 'add'}
        loading={busy}
        disabled={!!(err.code || err.serial)}
        reason="Nhập đủ mã máy và số sê-ri, không trùng với máy khác."
        onPress={() => void save()}
      />
    </Sheet>
  );
}
