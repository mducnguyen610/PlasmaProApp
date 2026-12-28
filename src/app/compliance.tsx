import Ionicons from '@expo/vector-icons/Ionicons';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/base/Text';

import { FlatRows } from '@/components/base/Lead';
import { Disclosure, Header, ListCard, Notice, Screen, TextLink } from '@/components/base/ui';
import { HARDWARE_STANDARDS, LEGAL_GROUPS, type LegalRef } from '@/lib/research/compliance';
import { C, T, space } from '@/theme';

/**
 * C05 Căn cứ pháp lý. Stage 9A (bố cục riêng): mỗi nhóm văn bản là một danh sách; mỗi dòng cho thấy ngay số hiệu, tên và trạng thái đối chiếu, chạm để xem cơ quan, ngày, phần áp dụng và lối mở nguồn. Ghi chú sửa đổi (màu hổ phách) vẫn hiện
 * ngay dưới dòng vì ảnh hưởng tới việc trích dẫn. Trang ngắn từ khoảng 5,7 còn dưới 2 màn ở 390 px khi chưa mở mục nào.
 */
function LegalItem({ it }: { it: LegalRef }) {
  const [open, setOpen] = useState(false);
  const meta = `${it.issuer} · ban hành ${it.issued}${it.effective ? ` · hiệu lực ${it.effective}` : ''}`;
  return (
    <View style={{ paddingVertical: space.s, gap: space.s }}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${it.id}, ${it.title}, ${it.verified ? 'đã đối chiếu nguồn' : 'chưa xác minh'}`}
        style={{ flexDirection: 'row', gap: space.s, minHeight: 44 }}
      >
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={{ fontWeight: '700', color: C.text }}>{it.id}</Text>
          <Text style={{ color: C.textBody, fontSize: T.small, lineHeight: 20 }}>{it.title}</Text>
          {it.verified ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
              <Ionicons name="checkmark-circle" size={15} color={C.green} />
              <Text style={{ fontSize: T.caption, color: C.green, fontWeight: '600' }}>Đã đối chiếu nguồn</Text>
            </View>
          ) : null}
        </View>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={C.textSoft}
          style={{ marginTop: space.xxs }}
        />
      </Pressable>
      {it.note && it.verified ? (
        <Text style={{ color: C.amber, fontSize: T.small, lineHeight: 20 }}>{it.note}</Text>
      ) : null}
      {open && (
        <View style={{ gap: space.s, paddingTop: space.xxs }}>
          {/* Phần còn phải đối chiếu của nhóm phát triển: chỉ hiện khi mở chi tiết văn bản. */}
          {!it.verified ? (
            <Text
              style={{ color: C.textBody, fontSize: T.small }}
            >{`Chưa đối chiếu đủ với nguồn. ${it.note ?? ''}`}</Text>
          ) : null}
          <Text style={{ color: C.textSoft, fontSize: T.caption, lineHeight: 18 }}>{meta}</Text>
          <Text style={{ color: C.textBody, fontSize: T.small, lineHeight: 21 }}>
            <Text style={{ fontWeight: '700', color: C.text }}>Áp dụng: </Text>
            {it.appliesTo}
          </Text>
          <Text style={{ color: C.textBody, fontSize: T.small, lineHeight: 21 }}>
            <Text style={{ fontWeight: '700', color: C.text }}>Trong ứng dụng: </Text>
            {it.inApp}
          </Text>
          <TextLink
            label="Mở nguồn"
            accessibilityLabel={`Mở nguồn ${it.id}`}
            onPress={() => WebBrowser.openBrowserAsync(it.source)}
          />
        </View>
      )}
    </View>
  );
}

export default function Compliance() {
  const all = LEGAL_GROUPS.flatMap((g) => g.items);
  const verified = all.filter((i) => i.verified).length;
  return (
    <Screen
      header={<Header back title="Căn cứ pháp lý" subtitle={`${all.length} văn bản, ${verified} đã đối chiếu nguồn`} />}
    >
      <Notice tone="gray" icon="information-circle-outline">
        Danh sách được đối chiếu số hiệu, ngày ban hành với nguồn ngày 12/10/2026. Đây không phải tư vấn pháp lý. Cần
        đọc văn bản gốc trước khi triển khai thật.
      </Notice>
      <FlatRows>
        {LEGAL_GROUPS.map((g) => (
          <Disclosure key={g.group} title={g.group} summary={`${g.items.length} văn bản`}>
            <ListCard>
              {g.items.map((it) => (
                <LegalItem key={it.id} it={it} />
              ))}
            </ListCard>
          </Disclosure>
        ))}
        <Disclosure title="Tiêu chuẩn phần cứng" summary={`${HARDWARE_STANDARDS.length} tiêu chuẩn`}>
          {HARDWARE_STANDARDS.map((s) => (
            <Text key={s} style={{ color: C.text }}>
              • {s}
            </Text>
          ))}
          <Text style={{ color: C.textSoft, fontSize: T.small, marginTop: space.xs }}>
            Đây là tiêu chuẩn quốc tế IEC, không phải văn bản của Bộ Y tế.
          </Text>
        </Disclosure>
      </FlatRows>
    </Screen>
  );
}
