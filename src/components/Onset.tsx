import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Field, SectionTitle } from '@/components/ui';
import { parseOnset } from '@/lib/woundSites';
import { todayIso } from '@/lib/store';
import { C } from '@/theme';

export function Onset({ onset, setOnset }: { onset: string; setOnset: (text: string) => void }) {
  const [calendar, setCalendar] = useState(false);
  const [year, setYear] = useState(Number(todayIso().slice(0, 4)));
  const [kind, setKind] = useState(onset.split('/').length === 3 ? 'Ngày' : onset ? 'Tháng' : 'Không rõ');
  const on = parseOnset(onset, todayIso());
  return <View style={{ gap: 8 }}>
    <SectionTitle>Thời điểm xuất hiện</SectionTitle>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {['Ngày','Tháng','Không rõ'].map(k => <Button key={k} label={k} variant={kind === k ? 'primary' : 'secondary'}
        onPress={() => { if (k !== kind) setOnset(''); setKind(k); if (k === 'Tháng') setCalendar(true); }} />)}
    </View>
    {kind !== 'Không rõ' && <Field testID="thoi-diem-khoi-phat" label={kind === 'Ngày' ? 'Ngày/tháng/năm' : 'Tháng/năm'}
      keyboardType="number-pad" value={onset} onChangeText={v => {
        const digits = v.replace(/\D/g, '').slice(0, kind === 'Ngày' ? 8 : 6);
        const parts = kind === 'Ngày' ? [digits.slice(0,2), digits.slice(2,4), digits.slice(4)] : [digits.slice(0,2), digits.slice(2)];
        setOnset(parts.filter(Boolean).join('/'));
      }} error={on.error} />}
          <Sheet visible={calendar} title="Thời điểm xuất hiện" onClose={() => setCalendar(false)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Button label="Năm trước" variant="ghost" disabled={year <= 1900} onPress={() => setYear(year - 1)} />
              <Text style={{ fontWeight: '700', color: C.text }}>{year}</Text>
              <Button label="Năm sau" variant="ghost" disabled={year >= Number(todayIso().slice(0, 4))} onPress={() => setYear(year + 1)} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from({ length: 12 }, (_, i) => {
                const month = String(i + 1).padStart(2, '0');
                const future = `${year}-${month}` > todayIso().slice(0, 7);
                return <Pressable key={month} accessibilityRole="button" disabled={future} accessibilityLabel={`Tháng ${i + 1}`}
                  style={{ width: '25%', alignItems: 'center', paddingVertical: 16, opacity: future ? 0.4 : 1 }}
                  onPress={() => { setOnset(`${month}/${year}`); setCalendar(false); }}>
                  <Text style={{ color: C.primary }}>{month}</Text>
                </Pressable>;
              })}
            </View>
          </Sheet>
  </View>;
}
