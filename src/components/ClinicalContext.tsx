import { woundShortName } from '@/lib/woundLocation';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/Text';
import { useStore } from '@/lib/store';
import type { Patient, Wound } from '@/lib/types';
import { C, numeric, radius, semantic, space, T } from '@/theme';
import { patientIdLine } from '@/lib/patientIdentity';

/**
 * P0 G1 (ID-04, ID-07): thanh ngữ cảnh lâm sàng đặt đầu nội dung các màn thao tác lâm sàng.
 * Luôn có hai định danh bệnh nhân (họ tên và mã hồ sơ) cùng năm sinh, giới; dòng vết thương khi màn gắn với một vết.
 * Chỉ dùng trường đã có trong model, không thêm trường định danh mới (AHRQ PSNet 2023: không dựa vào một định danh đơn lẻ).
 * Không cố định khi cuộn, để không che nội dung hay nút Dừng ở T02.
 * - wound === null: màn cần vết thương nhưng chưa chọn, ghi rõ "Chưa chọn vết thương".
 * - wound === undefined: màn không gắn với một vết (không hiện dòng vết thương).
 * - patientChanged: vừa chuyển sang bệnh nhân khác trong cùng chuỗi thao tác (ID-01), hiện dải cảnh báo có chữ và biểu tượng.
 */
export function ClinicalContext({ patient, wound, patientChanged, action }: { patient: Patient; wound?: Wound | null; patientChanged?: boolean; compact?: boolean; action?: ReactNode }) {
  const warn = semantic.warning;
  const idLine = patientIdLine(patient);
  const { me } = useStore();
  const woundLine = wound ? me?.role === 'doctor' ? woundShortName(wound) : `${wound.code} · ${wound.location}` : 'Chưa chọn vết thương';
  // 02/12/2026 (tối ưu 22 màn, mục 3.4): một kiểu thanh ngữ cảnh cho mọi màn con: dòng 1 "Họ tên · mã hồ sơ", dòng 2 là vị trí vết thương.
  // Năm sinh và giới không lặp ở đây (đã có ở hồ sơ bệnh nhân), vẫn đọc cho trình đọc màn hình. Hai định danh (họ tên, mã) giữ nguyên.
  // compact: giữ để tương thích, nay cùng hình thức; action là thao tác nhỏ bên phải (Kiểm tra vị trí).
  // 05/12/2026 (Quản lý bệnh nhân theo mã): dòng 1 chỉ có mã hồ sơ, không hiện họ tên kể cả hồ sơ cũ.
  const first = patient.code;
  return (
    <View testID="clinical-context" style={{ borderWidth: 1, borderColor: patientChanged ? warn.fg : C.border, borderRadius: radius.m, backgroundColor: C.card, overflow: 'hidden' }}>
      {patientChanged && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.m, paddingVertical: space.s, backgroundColor: warn.bg }}>
          <Ionicons name="swap-horizontal" size={18} color={warn.fg} />
          <Text style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.small }}>Đã chuyển sang bệnh nhân khác</Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.m, paddingVertical: 8 }}>
        <View accessible accessibilityRole="summary" style={{ flex: 1, gap: 2 }}
          accessibilityLabel={`${patientChanged ? 'Đã chuyển sang bệnh nhân khác. ' : ''}Bệnh nhân ${first}, ${idLine}${wound !== undefined ? `. Vết thương ${woundLine}` : ''}`}>
          <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{first}</Text>
          {wound !== undefined && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="bandage-outline" size={15} color={wound ? C.textSoft : warn.fg} />
              <Text style={[{ flex: 1, color: wound ? C.textBody : warn.fg, fontSize: T.small, fontWeight: wound ? '400' : '600' }, numeric]}>{woundLine}</Text>
            </View>
          )}
        </View>
        {action}
      </View>
    </View>
  );
}
