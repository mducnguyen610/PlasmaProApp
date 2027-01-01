import { useState, useSyncExternalStore } from 'react';
import { Pressable } from 'react-native';

import { onTrace, shareTrace, traceCount } from '@/lib/capture/stampTrace';
import { C, radius, space, T } from '@/theme';
import { Text } from './Text';

/** Nút của bản gỡ lỗi tem: số khung trượt trên tổng số khung, bấm để gửi tệp. */
export function StampTraceButton() {
  const count = useSyncExternalStore(onTrace, traceCount, traceCount);
  const [state, setState] = useState('');
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        setState('Đang gói…');
        shareTrace().then(
          () => setState(''),
          (error: unknown) => setState(error instanceof Error ? error.message : 'Lỗi'),
        );
      }}
      style={{
        position: 'absolute',
        left: 0,
        top: '42%',
        zIndex: 999,
        elevation: 20,
        maxWidth: 180,
        padding: space.s,
        borderRadius: radius.m,
        backgroundColor: C.scrim,
      }}
    >
      <Text style={{ color: C.onPrimary, fontSize: T.body, fontWeight: '700' }}>{state || `Gửi log ${count}`}</Text>
    </Pressable>
  );
}
