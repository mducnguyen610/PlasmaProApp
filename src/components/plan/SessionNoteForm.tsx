import { AppIcon } from '@/components/base/AppIcon';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { PainScale } from '@/components/patient/PainScale';
import { Text } from '@/components/base/Text';
import { Button, Muted } from '@/components/base/ui';
import { notify, success } from '@/lib/dialog';
import { useStore } from '@/lib/store';
import type { SessionNote } from '@/lib/types';
import { C, space, T } from '@/theme';

// Ngưỡng cảnh báo đau giống màn Báo triệu chứng; đề xuất cho demo, cần bác sĩ xác nhận.
const HIGH_PAIN = 7;

type Flags = Pick<SessionNote, 'burning' | 'stinging' | 'rednessNextDay' | 'swellingNextDay'>;

/** Ghi chú phiên cần bác sĩ chú ý (UX-09, Đợt 11): đau từ 7, đỏ da hoặc sưng hôm sau. Chỉ dùng để hiển thị, không vào điểm chú ý (QĐ-3). */
export const noteNeedsAttention = (n: SessionNote) =>
  (n.painBefore ?? 0) >= HIGH_PAIN || (n.painAfter ?? 0) >= HIGH_PAIN || !!n.rednessNextDay || !!n.swellingNextDay;

/**
 * Biểu mẫu ghi cảm giác của một phiên: đau trước, sau và bốn dấu hiệu. Tách ra từ lịch tháng (Đợt 11, UX-19) để T02 mở thẳng
 * biểu mẫu của phiên vừa xong. Nội dung, thang đau và các câu cảnh báo giữ nguyên; câu báo phản ứng da nói rõ nơi bác sĩ xem.
 */
export function SessionNoteForm({ sessionId, onDone }: { sessionId: string; onDone: (saved: boolean) => void }) {
  const { data, setSessionPain } = useStore();
  const n = data.sessionNotes.find((x) => x.sessionId === sessionId);
  const [before, setBefore] = useState<number | undefined>(n?.painBefore);
  const [after, setAfter] = useState<number | undefined>(n?.painAfter);
  const [flags, setFlags] = useState<Flags>({
    burning: n?.burning,
    stinging: n?.stinging,
    rednessNextDay: n?.rednessNextDay,
    swellingNextDay: n?.swellingNextDay,
  });
  const save = async () => {
    try {
      await setSessionPain(sessionId, { painBefore: before, painAfter: after, ...flags });
      if (flags.rednessNextDay || flags.swellingNextDay) {
        success(
          'Đã ghi phản ứng da',
          'Ghi chú chỉ lưu trên điện thoại này.\nNếu đỏ hoặc sưng lan rộng, có mủ hay sốt, hãy gọi bác sĩ ngay.',
        );
      } else if (!((after ?? 0) >= HIGH_PAIN || (before ?? 0) >= HIGH_PAIN)) {
        success('Đã lưu cảm giác sau điều trị');
      }
      onDone(true);
      if ((after ?? 0) >= HIGH_PAIN || (before ?? 0) >= HIGH_PAIN) {
        notify(
          'Mức đau cao',
          'Nếu đau tăng, sốt, chảy máu hoặc mủ nhiều, hãy gọi 115 hoặc đến cơ sở y tế.\nGhi chú này không tự gửi đến bác sĩ.',
        );
      }
    } catch (e) {
      notify('Chưa lưu được', e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <View style={{ gap: space.s }}>
      <PainRow label="Đau trước khi điều trị" value={before} onChange={setBefore} />
      <PainRow label="Đau sau khi điều trị" value={after} onChange={setAfter} />
      <Muted>Có thể bỏ trống một trong hai mức đau.</Muted>
      <Text style={{ fontSize: T.small, fontWeight: '600', color: C.text }}>Trong lúc điều trị</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <Toggle label="Nóng rát" on={!!flags.burning} onPress={() => setFlags({ ...flags, burning: !flags.burning })} />
        <Toggle
          label="Châm chích"
          on={!!flags.stinging}
          onPress={() => setFlags({ ...flags, stinging: !flags.stinging })}
        />
      </View>
      <Text style={{ fontSize: T.small, fontWeight: '600', color: C.text }}>Ngày hôm sau, da quanh vết thương</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <Toggle
          label="Đỏ da"
          on={!!flags.rednessNextDay}
          onPress={() => setFlags({ ...flags, rednessNextDay: !flags.rednessNextDay })}
        />
        <Toggle
          label="Sưng"
          on={!!flags.swellingNextDay}
          onPress={() => setFlags({ ...flags, swellingNextDay: !flags.swellingNextDay })}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <View style={{ flex: 1 }}>
          <Button label="Hủy" variant="ghost" onPress={() => onDone(false)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label="Lưu"
            icon="save-outline"
            disabled={before === undefined && after === undefined && !Object.values(flags).some(Boolean)}
            onPress={save}
          />
        </View>
      </View>
    </View>
  );
}

/** Tóm tắt cảm giác của một phiên, dùng cả ở màn thiết bị của bác sĩ. */
export function noteText(n: SessionNote): string {
  const parts: string[] = [];
  if (n.painBefore !== undefined || n.painAfter !== undefined)
    parts.push(`Đau ${n.painBefore ?? '–'} → ${n.painAfter ?? '–'}/10`);
  const t = [n.burning && 'nóng rát', n.stinging && 'châm chích'].filter(Boolean);
  if (t.length) parts.push(`Khi điều trị: ${t.join(', ')}`);
  const r = [n.rednessNextDay && 'đỏ da', n.swellingNextDay && 'sưng'].filter(Boolean);
  if (r.length) parts.push(`Hôm sau: ${r.join(', ')}`);
  return parts.length ? parts.join('. ') : 'Không khó chịu';
}

function Toggle({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={label}
      style={{
        minHeight: 44,
        paddingHorizontal: space.m,
        borderRadius: 22,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        backgroundColor: on ? C.primary : C.surfaceMuted,
      }}
    >
      <AppIcon name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? C.onPrimary : C.textSoft} />
      <Text style={{ color: on ? C.onPrimary : C.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function PainRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: number;
  onChange: (v: number | undefined) => void;
}) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ fontSize: T.small, fontWeight: '600', color: C.text }}>
        {label}
        {value !== undefined ? `: ${value}/10` : ''}
      </Text>
      <PainScale label={label} value={value} onChange={(n) => onChange(value === n ? undefined : n)} />
    </View>
  );
}
