import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/Text';
import type { Patient, Wound } from '@/lib/types';
import { PatientAvatar } from '@/components/ui';
import { C, numeric, radius, semantic, space, T } from '@/theme';
import { patientIdLine, patientTitle } from '@/lib/patientIdentity';

/**
 * P0 G1 (ID-04, ID-07): thanh ngữ cảnh lâm sàng đặt đầu nội dung các màn thao tác lâm sàng.
 * Luôn có hai định danh bệnh nhân (họ tên và mã hồ sơ) cùng năm sinh, giới; dòng vết thương khi màn gắn với một vết.
 * Chỉ dùng trường đã có trong model, không thêm trường định danh mới (AHRQ PSNet 2023: không dựa vào một định danh đơn lẻ).
 * Không cố định khi cuộn, để không che nội dung hay nút Dừng ở T02.
 * - wound === null: màn cần vết thương nhưng chưa chọn, ghi rõ "Chưa chọn vết thương".
 * - wound === undefined: màn không gắn với một vết (không hiện dòng vết thương).
 * - patientChanged: vừa chuyển sang bệnh nhân khác trong cùng chuỗi thao tác (ID-01), hiện dải cảnh báo có chữ và biểu tượng.
 */
export function ClinicalContext({ patient, wound, patientChanged, compact, action }: { patient: Patient; wound?: Wound | null; patientChanged?: boolean; compact?: boolean; action?: ReactNode }) {
  const warn = semantic.warning;
  const idLine = patientIdLine(patient);
  const woundLine = wound ? `${wound.code} · ${wound.location}` : 'Chưa chọn vết thương';
  // 01/12/2026 (quy trình chụp Bước 3 đến 7): bản gọn một thẻ, chỉ tên, mã hồ sơ, mã vết và vị trí; action là thao tác nhỏ bên phải (Kiểm tra vị trí).
  if (compact) {
    const title = patientTitle(patient);
    const sub = [title !== patient.code ? patient.code : null, wound ? `${wound.code} · ${wound.location}` : 'Chưa chọn vết thương'].filter(Boolean).join(' · ');
    return (
      <View testID="clinical-context" style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.m, paddingVertical: 8, borderWidth: 1, borderColor: C.border, borderRadius: radius.m, backgroundColor: C.card }}>
        <View accessible accessibilityRole="summary" accessibilityLabel={`Bệnh nhân ${title}, ${patient.code}. Vết thương ${woundLine}`} style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>{title}</Text>
          <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{sub}</Text>
        </View>
        {action}
      </View>
    );
  }
  return (
    <View
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`${patientChanged ? 'Đã chuyển sang bệnh nhân khác. ' : ''}Bệnh nhân ${patientTitle(patient)}, ${idLine}${wound !== undefined ? `. Vết thương ${woundLine}` : ''}`}
      testID="clinical-context"
      style={{ borderWidth: 1, borderColor: patientChanged ? warn.fg : C.border, borderRadius: radius.m, backgroundColor: C.card, overflow: 'hidden' }}>
      {patientChanged && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.m, paddingVertical: space.s, backgroundColor: warn.bg }}>
          <Ionicons name="swap-horizontal" size={18} color={warn.fg} />
          <Text style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.small }}>Đã chuyển sang bệnh nhân khác</Text>
        </View>
      )}
      {/* Stage 9A: hàng định danh có ký hiệu chữ cái đầu, họ tên đậm, dòng mã; vết thương là dải riêng phía dưới (nền nhạt). */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.m, paddingVertical: 10 }}>
        <PatientAvatar name={patient.name ?? patient.code} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>{patientTitle(patient)}</Text>
          <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{idLine}</Text>
        </View>
      </View>
      {wound !== undefined && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.m, paddingVertical: 8, backgroundColor: wound ? C.surfaceMuted : warn.bg, borderTopWidth: 1, borderTopColor: C.divider }}>
          <Ionicons name="bandage-outline" size={16} color={wound ? C.textSoft : warn.fg} />
          <Text style={{ flex: 1, color: wound ? C.text : warn.fg, fontWeight: '600', fontSize: T.small }}>{woundLine}</Text>
        </View>
      )}
    </View>
  );
}
