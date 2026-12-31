import { AppIcon } from '@/components/base/AppIcon';
import { router } from 'expo-router';
import { createContext, useContext, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { HelpButton } from '../roles/HelpGuide';
import { MoreMenu, type MenuItem } from './MoreMenu';
import type { HelpTopic } from '@/lib/roles/help';
import { useStore } from '@/lib/store';
import { C, radius, size, space } from '@/theme';

// Dùng cùng số việc cần xử lý từ bố cục tab, kể cả khi đổi tab mà màn cũ vẫn được giữ.
export const PendingCount = createContext(0);

type Props = {
  topic?: HelpTopic;
  title: string;
  label: string;
  testID: string;
  items: MenuItem[];
  remind?: boolean;
  filter?: ReactNode;
};

const touch = { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' } as const;
const compactTouch = { width: size.touch };

export function TabActions({ topic, title, label, testID, items, remind, filter }: Props) {
  const total = useContext(PendingCount);
  // Việc của bác sĩ đã nằm trọn trong "Hôm nay", nên không có thêm chuông ở từng tab.
  const bell = useStore().me?.role !== 'doctor';
  const actionStyle = ({ pressed }: { pressed: boolean }) => [
    touch,
    !!filter && compactTouch,
    { backgroundColor: pressed ? C.primarySoft : 'transparent' },
  ];
  // Dành sẵn chiều rộng để khi cuộn, tiêu đề không xuống thêm dòng và đẩy hàng cuối xuống dưới thanh tab.
  return (
    <View
      testID="thao-tac-tab"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        minWidth: filter !== undefined ? (bell ? 4 : 3) * size.touch : undefined,
      }}
    >
      {filter}
      <HelpButton compact={!!filter} topic={topic} color={C.text} />
      {bell && (
        <Pressable
          testID="chuong-thong-bao"
          onPress={() => router.push('/notifications')}
          accessibilityRole="button"
          accessibilityLabel={total ? `Thông báo, có ${total} việc cần xử lý` : 'Thông báo, không có việc cần xử lý'}
          style={actionStyle}
        >
          <AppIcon line name="notifications-outline" size={24} color={C.text} />
          {total > 0 && (
            <View
              testID="cham-do"
              style={{
                position: 'absolute',
                top: 9,
                right: 10,
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: C.red,
                borderWidth: 1.5,
                borderColor: C.card,
              }}
            />
          )}
        </Pressable>
      )}
      <MoreMenu
        title={title}
        items={items}
        testID={testID}
        label={label}
        renderTrigger={(open) => (
          <Pressable
            testID={testID}
            onPress={open}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={actionStyle}
          >
            <AppIcon name="ellipsis-vertical" size={24} color={C.text} />
            {remind && (
              <View
                testID="nhac-khao-sat"
                style={{
                  position: 'absolute',
                  top: space.xs,
                  right: space.xs,
                  backgroundColor: C.onPrimary,
                  borderRadius: radius.m,
                }}
              >
                <AppIcon name="alert-circle" color={C.amber} size={16} />
              </View>
            )}
          </Pressable>
        )}
      />
    </View>
  );
}
