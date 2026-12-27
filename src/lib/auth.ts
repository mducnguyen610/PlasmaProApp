import * as Crypto from 'expo-crypto';
import type { Account } from './types';
import { features } from './variant';
const DEMO_IDS = ['u-bs1', 'u-bs2', 'u-bn1', 'u-bn2', 'u-qt'];
export function isSampleAccount(account: Account) {
  return DEMO_IDS.includes(account.id) && !account.passwordHash;
}
// Local demo credential check only. Production must use server authentication,
// a password KDF, protected sessions and server-side authorization.
export async function hashDemoPassword(password: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, salt + ':' + password);
}

export const ACTIVATION_DAYS = 7;
/** Mã 6 chữ số ngẫu nhiên an toàn để bác sĩ đưa cho bệnh nhân kích hoạt tài khoản. */
export function generateActivationCode() {
  return String(Crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
}

// Chỉ ba tài khoản chính của dữ liệu mẫu được mở từ màn chọn vai trò.
const DEMO_LOGIN: Record<Account['role'], string> = {
  doctor: 'u-bs1',
  patient: 'u-bn1',
  admin: 'u-qt',
};

/** Tài khoản mở được từ màn đầu. Bản thu thập chỉ có một bác sĩ do người dùng tự khai trên máy, không dùng tài khoản mẫu. */
export function availableDemo(accounts: Account[], role: Account['role']) {
  if (!features.demoData)
    return role === 'doctor'
      ? accounts.find((a) => a.role === 'doctor' && !isSampleAccount(a) && !a.locked && !a.pendingApproval)
      : undefined;
  return accounts.find(
    (a) => a.id === DEMO_LOGIN[role] && a.role === role && isSampleAccount(a) && !a.locked && !a.pendingApproval,
  );
}
