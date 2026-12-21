import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { createContext, useContext } from 'react';
import { Pressable, View } from 'react-native';

import { DoctorHelp } from './DoctorHelp';
import { MoreMenu, type MenuItem } from './MoreMenu';
import type { Topic } from '@/lib/doctorHelp';
import { C, radius, space } from '@/theme';

// Dùng cùng số việc cần xử lý từ bố cục tab, kể cả khi đổi tab mà màn cũ vẫn được giữ.
export const PendingCount = createContext(0);

type Props = {
  topic?: Topic;
  title: string;
  label: string;
  testID: string;
  items: MenuItem[];
  remind?: boolean;
};

const touch = { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' } as const;
const actionStyle = ({ pressed }: { pressed: boolean }) => ({ ...touch, backgroundColor: pressed ? C.primarySoft : 'transparent' });

export function DoctorTabActions({ topic, title, label, testID, items, remind }: Props) {
  const total = useContext(PendingCount);
  return <View testID="thao-tac-tab-bac-si" style={{ flexDirection: 'row', alignItems: 'center' }}>
    <DoctorHelp topic={topic} color={C.text} />
    <Pressable testID="chuong-thong-bao" onPress={() => router.push('/notifications')} accessibilityRole="button"
      accessibilityLabel={total ? `Thông báo, có ${total} việc cần xử lý` : 'Thông báo, không có việc cần xử lý'} style={actionStyle}>
      <Ionicons name="notifications-outline" size={24} color={C.text} />
      {total > 0 && <View testID="cham-do" style={{ position: 'absolute', top: 9, right: 10, width: 10, height: 10,
        borderRadius: 5, backgroundColor: C.red, borderWidth: 1.5, borderColor: C.card }} />}
    </Pressable>
    <MoreMenu title={title} items={items} testID={testID} label={label}
      renderTrigger={open => <Pressable testID={testID} onPress={open} accessibilityRole="button" accessibilityLabel={label} style={actionStyle}>
        <Ionicons name="ellipsis-vertical" size={24} color={C.text} />
        {remind && <View testID="nhac-khao-sat" style={{ position: 'absolute', top: space.xs, right: space.xs, backgroundColor: C.onPrimary, borderRadius: radius.m }}>
          <Ionicons name="alert-circle" color={C.amber} size={16} />
        </View>}
      </Pressable>} />
  </View>;
}
