import { notify, success } from '@/lib/dialog';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';

import { Button, Card, Chip, Disclosure, Field, Header, Muted, Screen, Segmented } from '@/components/ui';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { fmtDateTime } from '@/lib/format';
import { useLookups, useStore } from '@/lib/store';
import { C, size, T } from '@/theme';

// Báo triệu chứng / sự cố gửi cho người phụ trách (đặc tả mục 6).
// Ngưỡng đau 7/10 để hiện cảnh báo là đề xuất cho bản demo, cần bác sĩ xác nhận.
const HIGH_PAIN = 7;
export default function Report() {
  const params = useLocalSearchParams<{ kind?: string; woundId?: string }>();
  const { me, data, addReport } = useStore();
  const { wound, patient, device } = useLookups();
  // 30/11/2026 (FR10): mở từ Thiết bị thì là sự cố thiết bị; mở từ hồ sơ vết thì là bất thường của đúng vết đó. Cùng một biểu mẫu,
  // loại báo cáo cố định theo nơi mở. Mở không kèm loại (lối cũ) thì vẫn cho chọn.
  const fixedKind = params.kind === 'device' || params.kind === 'symptom' ? params.kind : null;
  const [kind, setKind] = useState<'symptom' | 'device'>(params.kind === 'device' ? 'device' : 'symptom');
  const [content, setContent] = useState('');
  const [pain, setPain] = useState<number | null>(null);
  // Máy hẹp (dưới 380 px) chia 3 hàng 4 ô để mỗi ô vẫn rộng ít nhất 44 px (A04, audit lần 2).
  const { width } = useWindowDimensions();
  const rows = width < 380 ? [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10]] : [[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10]];
  const perRow = rows[0].length;
  // P2-06 (R2-06, A22): đã nhập mà rời màn thì hỏi trước. Không tự lưu.
  const [sent, setSent] = useState(false);
  const allowLeave = useDiscardGuard((!!content.trim() || pain !== null) && !sent);
  if (!me?.patientId) return <NoAccess />;
  // P2-06 (R2-06, A21): báo cáo đã gửi của chính bệnh nhân, trạng thái lấy từ trường handled bác sĩ đánh dấu.
  const w = params.woundId ? wound(params.woundId) : undefined;
  const ownWound = w && w.patientId === me.patientId ? w : undefined;
  const held = device(patient(me.patientId)?.deviceId);
  const mine = data.reports.filter((r) => r.patientId === me.patientId).slice(0, 10);

  // Luồng an toàn (UR4): chọn mức đau là đủ để gửi, không bắt gõ chữ.
  const hasPain = kind === 'symptom' && pain !== null;
  const canSend = !!content.trim() || hasPain;

  const send = async () => {
    if (sent) return;
    setSent(true);
    try {
      await addReport({ patientId: me.patientId!, kind, woundId: kind === 'symptom' ? ownWound?.id : undefined, content: content.trim() || `Mức đau ${pain}/10`, painLevel: kind === 'symptom' && pain !== null ? pain : undefined });
    } catch (e) {
      // Stage 9C (gói D): chưa lưu được thì giữ nguyên nội dung đang nhập, mở lại nút Lưu, không rời màn.
      setSent(false);
      notify('Chưa lưu được', `${e instanceof Error ? e.message : String(e)} Nếu đau tăng, sốt, chảy máu hoặc mủ nhiều, hãy gọi 115 hoặc đến cơ sở y tế.`);
      return;
    }
    allowLeave();
    // Không hứa thời gian phản hồi: bản demo lưu cục bộ, bác sĩ chỉ thấy khi mở ứng dụng.
    success('Đã lưu trên điện thoại', `Báo cáo chỉ lưu trên điện thoại này, không gửi lên máy chủ. ${kind === 'device' ? 'Bác sĩ phụ trách và quản trị thiết bị' : 'Bác sĩ phụ trách'} chỉ thấy khi xem trên cùng máy. Nếu đau tăng, sốt, chảy máu hoặc mủ nhiều, hãy gọi 115 hoặc đến cơ sở y tế. Đừng chờ trả lời trong ứng dụng.`);
    router.back();
  };

  // PP-15: ở 320 px tiêu đề một dòng bị cắt; cho xuống 2 dòng, giữ chữ. Câu chữ theo bảng đã duyệt C21 đến C24 (Đợt 5).
  return (
    // Giai đoạn 5 giao diện theo tác vụ: nút Lưu ở vùng nút cố định (Screen tự đẩy lên trên bàn phím khi có footer),
    // luôn thấy dù đang nhập mô tả. Khóa sau lần bấm đầu để không gửi trùng.
    <Screen header={<Header back title={fixedKind === 'device' ? 'Báo sự cố thiết bị' : fixedKind === 'symptom' ? 'Báo bất thường vết thương' : 'Báo triệu chứng / sự cố'} />}
      footer={<Button label="Lưu báo cáo" icon="save-outline" disabled={!canSend || sent} onPress={send} reason={sent ? undefined : kind === 'symptom' ? 'Chọn mức đau hoặc nhập mô tả để lưu.' : 'Nhập mô tả sự cố để lưu.'} />}>
      {/* Stage 9A (bố cục riêng N08): cảnh báo khẩn cấp giữ ở đầu màn, gọn trong một hàng có biểu tượng; chọn loại báo cáo đứng riêng
          ngay dưới; mức đau và mô tả là hai thẻ tách nhau để thấy rõ chỉ cần chọn mức đau là gửi được. Câu chữ, thang đau, ngưỡng cảnh
          báo và điều kiện gửi giữ nguyên. */}
      <Card style={{ backgroundColor: C.redSoft, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <Ionicons name="call" size={22} color={C.red} style={{ marginTop: 2 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: C.red, fontWeight: '700' }}>Khi khẩn cấp, hãy gọi 115 hoặc đến cơ sở y tế gần nhất.</Text>
          <Muted>Ứng dụng không thay thế cấp cứu. Báo cáo chỉ lưu trên thiết bị này và không gửi đến bác sĩ.</Muted>
        </View>
      </Card>
      {fixedKind ? (
        <Card testID="bao-cao-doi-tuong">
          <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>{kind === 'device' ? 'Thiết bị' : 'Vết thương'}</Text>
          <Text style={{ color: C.text, fontWeight: '700' }}>
            {kind === 'device' ? (held ? `${held.code} (máy đang giữ)` : 'Chưa xác định (hiện không giữ máy nào)') : ownWound ? `${ownWound.code}: ${ownWound.location}` : 'Chưa chọn vết (báo chung cho hồ sơ)'}
          </Text>
        </Card>
      ) : <Segmented value={kind} onChange={setKind} options={[{ value: 'symptom', label: 'Triệu chứng' }, { value: 'device', label: 'Sự cố thiết bị' }]} />}
      {kind === 'symptom' && (
        <Card>
            {/* P2-06 (R2-06): tiêu đề nhóm ghi rõ hai đầu thang; thang, ngưỡng và câu cảnh báo giữ nguyên. */}
            <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>Mức đau (0 là không đau, 10 là đau nhất)</Text>
            {/* Các hàng đều cột, chữ mốc ở hai đầu thang (V18); số hàng theo độ rộng màn (A04). */}
            <View accessibilityRole="radiogroup" accessibilityLabel="Mức đau" style={{ gap: 6 }}>
              {rows.map((row) => (
                <View key={row[0]} style={{ flexDirection: 'row', gap: 6 }}>
                  {row.map((i) => (
                    <Pressable key={i} onPress={() => setPain(i)} accessibilityRole="radio" accessibilityLabel={`Mức đau ${i}${i === 0 ? ', không đau' : i === 10 ? ', đau nhất' : ''}`} accessibilityState={{ checked: pain === i, selected: pain === i }} style={{ flex: 1, minWidth: size.touch, height: size.touch, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pain === i ? C.primary : C.surfaceMuted, borderWidth: 1, borderColor: pain === i ? C.primary : C.cardBorder }}>
                      <Text style={{ color: pain === i ? C.onPrimary : C.text, fontWeight: '700' }}>{i}</Text>
                    </Pressable>
                  ))}
                  {Array.from({ length: perRow - row.length }, (_, k) => <View key={`pad-${k}`} style={{ flex: 1, minWidth: size.touch }} />)}
                </View>
              ))}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: C.textSoft, fontSize: T.small }}>0: không đau</Text>
                <Text style={{ color: C.textSoft, fontSize: T.small }}>10: đau nhất</Text>
              </View>
            </View>
            {pain !== null && pain >= HIGH_PAIN && (
              <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '700' }}>
                Mức đau {pain}/10 là cao. Hãy gọi bác sĩ hoặc đến cơ sở y tế ngay. Báo cáo chỉ lưu trên điện thoại này.
              </Text>
            )}
        </Card>
      )}
      <Card>
        <Field label={kind === 'symptom' ? 'Mô tả thêm (không bắt buộc)' : 'Mô tả'} value={content} onChangeText={setContent} multiline placeholder={kind === 'symptom' ? 'Đau, rát, chảy dịch, sốt…' : 'Không bật được, mất Wi-Fi, báo lỗi…'} />
      </Card>
      {mine.length > 0 && (
        <Card>
          <Disclosure icon="document-text-outline" title="Đã lưu" summary={`${mine.length} báo cáo gần nhất`}>
            {mine.map((r, i) => (
              <View key={r.id} style={[{ gap: 4 }, i > 0 && { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12 }]}>
                <Text style={{ color: C.text, fontWeight: '600' }}>{fmtDateTime(r.date)} · {r.kind === 'symptom' ? `Triệu chứng${r.woundId ? ' ' + (wound(r.woundId)?.code ?? '') : ''}` : `Sự cố thiết bị ${r.deviceId ? device(r.deviceId)?.code ?? '' : '(máy chưa xác định)'}`}{r.painLevel != null ? ` · Mức đau ${r.painLevel}/10` : ''}</Text>
                <Text style={{ color: C.textSoft }}>{r.content}</Text>
                <View style={{ flexDirection: 'row' }}>
                  {r.handled
                    ? <Chip label="Bác sĩ đã đánh dấu đã xử lý" tone="gray" icon="checkmark-circle-outline" />
                    : <Chip label="Chưa được xử lý" tone="gray" icon="time-outline" />}
                </View>
              </View>
            ))}
            <Muted>Bác sĩ chỉ xem được báo cáo trên thiết bị này.</Muted>
          </Disclosure>
        </Card>
      )}
    </Screen>
  );
}
