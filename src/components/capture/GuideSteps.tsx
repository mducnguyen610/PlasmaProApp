import { View } from 'react-native';

import { Text } from '../base/Text';
import { displayText } from '@/lib/typography';
import { inkFor, T, space } from '@/theme';

export const reading = { fontSize: T.titleM, lineHeight: 28 } as const;

/** box: bản rút gọn trong hộp giữa màn hình, giãn dòng 26 như các hộp thông báo. */
export function GuideSteps({ lines, dark, box }: { lines: readonly string[]; dark?: boolean; box?: boolean }) {
  const text = box ? { ...reading, lineHeight: 26 } : reading;
  const K = inkFor(dark ? 'stage' : 'light');
  return (
    <View testID="cac-buoc-huong-dan" style={{ gap: box ? 12 : 18 }}>
      {lines.map((line, i) => (
        <View key={line} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
          <View
            style={{
              minWidth: 30,
              minHeight: 30,
              borderRadius: 15,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: K.primarySoft,
            }}
          >
            <Text style={{ fontSize: T.titleM, color: K.primary, fontWeight: '600' }}>{i + 1}</Text>
          </View>
          <Text style={{ ...text, flex: 1, color: K.text, paddingTop: box ? 2 : 1 }}>
            {displayText(line)
              .split(/(“[^”]+”)/g)
              .map((part, index) =>
                index % 2 ? (
                  <Text key={index} style={{ ...text, color: K.text, fontWeight: '600' }}>
                    {part}
                  </Text>
                ) : (
                  part
                ),
              )}
          </Text>
        </View>
      ))}
    </View>
  );
}
