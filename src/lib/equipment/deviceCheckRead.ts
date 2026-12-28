import * as Battery from 'expo-battery';
import { Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { DeviceReading } from './deviceCheck';

/**
 * Đọc pin và dung lượng trống. Lỗi hay không hỗ trợ thì trả null cho mục đó (không đoán).
 * Web: dung lượng là null (trình duyệt không cho biết bộ nhớ điện thoại); pin đọc qua Battery API nếu trình duyệt có.
 * Kiểm thử web: localStorage 'plasmapro.test.device' = {"battery":0.15,"charging":false,"freeMB":150} để giả giá trị.
 */
export async function readDevice(): Promise<DeviceReading> {
  const fake = testReading();
  if (fake) return fake;
  let batteryLevel: number | null = null;
  let charging: boolean | null = null;
  try {
    if (await Battery.isAvailableAsync()) {
      const lvl = await Battery.getBatteryLevelAsync();
      batteryLevel = lvl >= 0 && lvl <= 1 ? lvl : null;
      const st = await Battery.getBatteryStateAsync();
      charging =
        st === Battery.BatteryState.CHARGING || st === Battery.BatteryState.FULL
          ? true
          : st === Battery.BatteryState.UNPLUGGED
            ? false
            : null;
    }
  } catch {
    batteryLevel = null;
    charging = null;
  }
  let freeBytes: number | null = null;
  if (Platform.OS !== 'web') {
    try {
      const v = Paths.availableDiskSpace;
      freeBytes = Number.isFinite(v) && v > 0 ? v : null;
    } catch {
      freeBytes = null;
    }
  }
  return { batteryLevel, charging, freeBytes };
}

function testReading(): DeviceReading | null {
  try {
    const raw = (globalThis as { localStorage?: Storage }).localStorage?.getItem('plasmapro.test.device');
    if (!raw) return null;
    const j = JSON.parse(raw) as { battery?: number | null; charging?: boolean | null; freeMB?: number | null };
    return {
      batteryLevel: j.battery ?? null,
      charging: j.charging ?? null,
      freeBytes: j.freeMB == null ? null : j.freeMB * 1024 * 1024,
    };
  } catch {
    return null;
  }
}
