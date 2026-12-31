import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { ScrollView } from 'react-native';

const Lock = createContext<((step: 1 | -1) => void) | null>(null);

/** Đếm số chỗ đang giữ vùng cuộn. Còn một chỗ giữ thì vùng cuộn đứng yên. */
export function useScrollLockHost() {
  const [held, setHeld] = useState(0);
  const change = useCallback((step: 1 | -1) => setHeld((n) => n + step), []);
  return { locked: held > 0, change };
}

export function ScrollLockProvider({
  change,
  children,
}: {
  change: ReturnType<typeof useScrollLockHost>['change'];
  children: ReactNode;
}) {
  return <Lock.Provider value={change}>{children}</Lock.Provider>;
}

/**
 * Giữ yên vùng cuộn chứa thành phần này khi `active`. Dùng khi vẽ hoặc kéo điểm trên ảnh.
 * onResponderTerminationRequest không đủ: trên iPhone vùng cuộn gốc vẫn giành thao tác của phần tử con.
 */
export function useScrollLock(active: boolean) {
  const change = useContext(Lock);
  useLayoutEffect(() => {
    if (!active || !change) return;
    change(1);
    return () => change(-1);
  }, [active, change]);
}

/** Khóa vùng cuộn gần nhất từ bên trong, cho thành phần tự dựng vùng cuộn của mình. */
export function HoldScroll({ active }: { active: boolean }) {
  useScrollLock(active);
  return null;
}

/** Vùng cuộn đứng yên khi ảnh bên trong đang được vẽ, kéo hoặc phóng. */
export function LockableScrollView({ children, scrollEnabled = true, ...props }: ComponentProps<typeof ScrollView>) {
  const { locked, change } = useScrollLockHost();
  return (
    <ScrollView {...props} scrollEnabled={scrollEnabled && !locked}>
      <ScrollLockProvider change={change}>{children}</ScrollLockProvider>
    </ScrollView>
  );
}
