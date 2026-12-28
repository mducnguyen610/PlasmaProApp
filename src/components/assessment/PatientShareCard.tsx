/** Thẻ "Cho bệnh nhân xem" trên màn Đã lưu đánh giá: ảnh chính diện và lời dặn, mặc định tắt. */
import { useState } from 'react';

import { Button, Card, Field, Notice, SwitchRow } from '@/components/base/ui';
import { useStore } from '@/lib/store';
import type { Evaluation } from '@/lib/types';
import { space } from '@/theme';

export function PatientShareCard({ evaluation: e }: { evaluation: Evaluation }) {
  const { data, shareEvaluation } = useStore();
  const [text, setText] = useState(e.instructions);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const imageId = e.criteria?.imageId ?? e.imageId;
  const image = data.images.find((i) => i.id === imageId);
  const imageShown = !!image?.sharedWithPatientAt && image.status !== 'excluded';
  const save = async (shared: boolean) => {
    setBusy(true);
    setError('');
    try {
      await shareEvaluation(e.id, { shared, instructions: text });
    } catch (x) {
      setError(x instanceof Error ? x.message : 'Chưa lưu được. Thử lại.');
    } finally {
      setBusy(false);
    }
  };
  const detail = !e.visibleToPatient
    ? 'Ảnh chính diện và lời dặn'
    : imageShown
      ? 'Bệnh nhân đang thấy ảnh chính diện, số đo của ảnh và lời dặn'
      : 'Bệnh nhân đang thấy lời dặn. Ảnh đang ẩn';
  return (
    <Card flat testID="cho-benh-nhan-xem" style={{ gap: space.s }}>
      <SwitchRow label="Cho bệnh nhân xem" detail={detail} value={e.visibleToPatient} disabled={busy} onChange={save} />
      <Field
        label="Lời dặn"
        optional
        multiline
        value={text}
        onChangeText={setText}
        placeholder="Ví dụ: Giữ vết khô sạch."
        maxLength={500}
      />
      {e.visibleToPatient && text.trim() !== e.instructions ? (
        <Button variant="secondary" label="Cập nhật lời dặn" disabled={busy} onPress={() => save(true)} />
      ) : null}
      {error ? <Notice tone="red">{error}</Notice> : null}
    </Card>
  );
}
