import { Redirect, router } from 'expo-router';

import { Guide } from '@/components/roles/HelpGuide';
import { useStore } from '@/lib/store';
import { C } from '@/theme';

/** Hướng dẫn sử dụng của ba vai trò, cùng một bố cục. Nội dung lấy theo vai trò đang đăng nhập (lib/roles/help.ts). */
export default function Help() {
  const { me } = useStore();
  if (!me) return <Redirect href="/" />;
  const home = ({ doctor: '/doctor/account', patient: '/patient', admin: '/admin' } as const)[me.role];
  return <Guide color={C.primary} close={() => (router.canGoBack() ? router.back() : router.replace(home))} />;
}
