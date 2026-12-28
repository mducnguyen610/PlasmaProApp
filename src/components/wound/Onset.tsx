import { useState } from 'react';
import { View } from 'react-native';
import { Sheet } from '@/components/base/Sheet';
import { Button, Field, Muted, SectionTitle } from '@/components/base/ui';
import { onsetBefore, readOnset } from '@/lib/wound/woundSites';
import { todayIso } from '@/lib/store';
import { space } from '@/theme';

export function Onset({
  onset,
  unknown,
  setOnset,
  legacy,
  compact,
}: {
  compact?: boolean;
  onset: string;
  unknown: boolean;
  setOnset: (text: string, unknown: boolean) => void;
  legacy?: string;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState<'ngày' | 'tuần' | 'tháng'>('ngày');
  const today = todayIso();
  const calculated = amount ? onsetBefore(today, Number(amount), unit) : '';
  const old = legacy && onset === legacy;
  const change = (value: string) => setOnset(value, false);
  return (
    <View style={{ gap: space.s }}>
      {(!compact || unknown) && <SectionTitle>Ngày xuất hiện</SectionTitle>}
      {old && <Muted>Hồ sơ cũ chỉ ghi tháng {legacy}. Giữ nguyên hoặc nhập đủ ngày/tháng/năm.</Muted>}
      {!unknown && (
        <Field
          testID="thoi-diem-khoi-phat"
          label={compact ? 'Ngày xuất hiện' : 'Ngày/tháng/năm'}
          placeholder="Ngày/tháng/năm"
          keyboardType="number-pad"
          value={onset}
          onChangeText={(v) => {
            const digits = v.replace(/\D/g, '').slice(0, 8);
            change([digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/'));
          }}
          error={!old && onset.length === 10 ? readOnset(onset, today).error : null}
        />
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <Button
          style={{ flexGrow: 1 }}
          label="Hôm nay"
          variant="secondary"
          onPress={() => change(onsetBefore(today, 0, 'ngày'))}
        />
        <Button
          style={{ flexGrow: 1 }}
          label="Hôm qua"
          variant="secondary"
          onPress={() => change(onsetBefore(today, 1, 'ngày'))}
        />
        <Button style={{ flexGrow: 1 }} label="Tính lùi" variant="secondary" onPress={() => setOpen(true)} />
        <Button
          style={{ flexGrow: 1 }}
          label="Không rõ ngày"
          variant={unknown ? 'primary' : 'secondary'}
          icon={unknown ? 'radio-button-on' : 'radio-button-off'}
          onPress={() => setOnset('', !unknown)}
        />
      </View>
      {unknown && <Muted>Đã chọn không rõ ngày. Chạm lại để nhập ngày cụ thể.</Muted>}
      <Sheet visible={open} title="Tính lùi từ hôm nay" onClose={() => setOpen(false)}>
        <Field
          label="Số ngày, tuần hoặc tháng trước"
          value={amount}
          keyboardType="number-pad"
          onChangeText={(v) => setAmount(v.replace(/\D/g, '').slice(0, 5))}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {(['ngày', 'tuần', 'tháng'] as const).map((u) => (
            <Button key={u} label={u} variant={unit === u ? 'primary' : 'secondary'} onPress={() => setUnit(u)} />
          ))}
        </View>
        <Muted>Kiểm tra ngày tính được trước khi dùng. Nếu chỉ nhớ khoảng thời gian, hãy chọn “Không rõ ngày”.</Muted>
        <Button
          label={calculated ? 'Dùng ngày ' + calculated : 'Dùng ngày đã tính'}
          disabled={!calculated}
          onPress={() => {
            change(calculated);
            setOpen(false);
          }}
        />
      </Sheet>
    </View>
  );
}
