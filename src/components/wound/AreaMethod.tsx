import { View } from 'react-native';
import { Text } from '@/components/base/Text';
import { AppIcon } from '@/components/base/AppIcon';
import { useInk } from '@/components/base/surface';
import { areaMethodText } from '@/lib/wound/areaLabel';
import { space, T } from '@/theme';

/**
 * Phương pháp đo ghi thành từng dòng ngắn: "Ước tính theo tem", rồi trạng thái duyệt viền.
 * Viết liền một câu thì gãy giữa cụm từ trên điện thoại. Trình đọc màn hình vẫn đọc trọn câu.
 */
export function AreaMethod({ method, tone, compact }: { method?: string | null; tone?: string; compact?: boolean }) {
  const K = useInk();
  const text = areaMethodText(method);
  if (!text) return null;
  const color = tone ?? K.textBody;
  return (
    <View accessible accessibilityLabel={text} style={{ flexShrink: 1 }}>
      {(text.startsWith('Ước tính theo tem') ? text.split(' · ') : [text]).map((line) => (
        <View key={line} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
          {!compact && line === 'Bác sĩ đã duyệt viền' && (
            <AppIcon name="checkmark-circle-outline" size={18} color={color} />
          )}
          <Text style={{ flexShrink: 1, color, fontSize: compact ? T.caption : T.small, lineHeight: 22 }}>{line}</Text>
        </View>
      ))}
    </View>
  );
}
