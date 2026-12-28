import { useState } from 'react';
import { View } from 'react-native';

import { CheckRow } from '@/components/patient/Consent';
import { Card, Muted, Section } from '@/components/base/ui';

// Nội dung có sẵn của bản trình diễn, cần bác sĩ trong nhóm duyệt. Không tự thêm bước mới ở đây.
const BEFORE = [
  'Rửa tay, thay băng và làm sạch vết thương theo dặn',
  'Không lau khô hẳn vết thương',
  'Lắp đầu phát riêng của bạn',
];

/** Việc chuẩn bị trước khi điều trị, đặt ở bước đọc phác đồ. Chỉ để bệnh nhân tự đối chiếu, không khóa nút nào. */
export function BeforeChecklist() {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  return (
    <Section testID="truoc-khi-dieu-tri" title="Trước khi điều trị">
      <Card flat>
        <View>
          {BEFORE.map((t) => (
            <CheckRow key={t} label={t} checked={!!checked[t]} onChange={(on) => setChecked({ ...checked, [t]: on })} />
          ))}
        </View>
        <Muted>Đây là nội dung tham khảo. Hãy làm theo hướng dẫn của bác sĩ.</Muted>
      </Card>
    </Section>
  );
}
