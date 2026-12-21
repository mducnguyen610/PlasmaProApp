import { View } from 'react-native';

import { Text } from './Text';
import { displayText } from '@/lib/typography';
import { inkFor, T } from '@/theme';

export const reading = { fontSize: T.titleM, lineHeight: 28 } as const;

export function GuideSteps({ lines, dark }: { lines: readonly string[]; dark?: boolean }) {
  const K = inkFor(dark ? 'stage' : 'light');
  return <View testID="cac-buoc-huong-dan" style={{ gap: 18 }}>
    {lines.map((line, i) => (
      <View key={line} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ minWidth: 30, minHeight: 30, borderRadius: 15, alignItems: 'center',
          justifyContent: 'center', backgroundColor: K.primarySoft }}>
          <Text style={{ fontSize: T.titleM, color: K.primary, fontWeight: '700' }}>{i + 1}</Text>
        </View>
        <Text style={{ ...reading, flex: 1, color: K.text }}>
          {displayText(line).split(/(“[^”]+”)/g).map((part, index) => index % 2
            ? <Text key={index} style={{ ...reading, color: K.text, fontWeight: '700' }}>{part}</Text>
            : part)}
        </Text>
      </View>
    ))}
  </View>;
}
