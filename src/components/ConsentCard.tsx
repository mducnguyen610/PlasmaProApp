import { useState } from 'react';
import { View } from 'react-native';

import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Field, Muted } from '@/components/ui';
import { consentProblem } from '@/lib/consent';
import { localDay } from '@/lib/course';
import { confirmDanger, notify, success } from '@/lib/dialog';
import { fmtDate, maskDateInput } from '@/lib/format';
import { isoToVn, patientTitle } from '@/lib/patientIdentity';
import { useStore } from '@/lib/store';
import type { Patient } from '@/lib/types';
import { C, space } from '@/theme';

const vnToIso = (v: string) => v.trim().split('/').reverse().join('-');

/** Bản thu thập: ghi nhận phiếu đồng ý đã ký trên giấy. Ảnh của bệnh nhân chưa đồng ý không vào tệp xuất. */
export function ConsentCard({ patient: p, canEdit }: { patient: Patient; canEdit: boolean }) {
  const { recordPaperConsent } = useStore();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const start = () => {
    setDate(isoToVn(localDay()));
    setCode('');
    setError(null);
    setOpen(true);
  };
  const save = async () => {
    const form = { date: vnToIso(date), code };
    const problem = consentProblem(form, localDay());
    setError(problem);
    if (problem || busy) return;
    setBusy(true);
    try {
      await recordPaperConsent(p.id, form);
      setOpen(false);
      success('Đã ghi nhận đồng ý');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const withdraw = () =>
    confirmDanger(
      'Ghi nhận bệnh nhân rút đồng ý?',
      'Ảnh của bệnh nhân này không vào các lần xuất sau. Tệp đã gửi trước đó không tự thu hồi được, cần báo nơi nhận dữ liệu xóa ảnh.',
      async () => {
        try {
          await recordPaperConsent(p.id, null);
          success('Đã ghi nhận rút đồng ý');
        } catch (e) {
          notify('Chưa lưu được', e instanceof Error ? e.message : String(e));
        }
      },
      'Rút đồng ý',
    );
  return (
    <Card testID="dong-y-thu-thap" style={{ gap: space.s }}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: space.s,
        }}
      >
        <Text style={{ color: C.text, fontWeight: '700' }}>Đồng ý thu thập ảnh</Text>
        <Chip
          label={p.researchConsent ? 'Đã đồng ý' : p.consentForm ? 'Đã rút đồng ý' : 'Chưa ghi nhận'}
          tone={p.researchConsent ? 'green' : 'amber'}
        />
      </View>
      {p.researchConsent && p.consentForm ? (
        <Muted>{`Phiếu ${p.consentForm.code} · ký ngày ${fmtDate(p.consentDate)}`}</Muted>
      ) : (
        <Muted>Ảnh chưa vào tệp xuất. Ghi nhận sau khi bệnh nhân ký phiếu đồng ý.</Muted>
      )}
      {canEdit &&
        (p.researchConsent ? (
          <Button label="Ghi nhận rút đồng ý" variant="ghost" onPress={withdraw} />
        ) : (
          <Button label="Ghi nhận phiếu đồng ý" icon="document-text-outline" variant="secondary" onPress={start} />
        ))}
      <Sheet
        visible={open}
        title={`Phiếu đồng ý · ${patientTitle(p)}`}
        testID="hop-dong-y"
        onClose={() => setOpen(false)}
      >
        <Muted>Nhập theo phiếu giấy đã có chữ ký của bệnh nhân hoặc người đại diện.</Muted>
        <Field
          label="Ngày ký"
          value={date}
          onChangeText={(v) => setDate(maskDateInput(v))}
          keyboardType="number-pad"
          placeholder="ngày/tháng/năm"
          maxLength={10}
        />
        <Field
          label="Mã phiếu"
          value={code}
          onChangeText={setCode}
          hint="Mã ghi trên phiếu lưu tại đơn vị. Không nhập họ tên bệnh nhân."
          maxLength={40}
          autoCapitalize="characters"
          error={error}
        />
        <Button label="Lưu phiếu đồng ý" loading={busy} onPress={() => void save()} />
      </Sheet>
    </Card>
  );
}
