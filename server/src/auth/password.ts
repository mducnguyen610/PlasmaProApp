import { hash, verify } from '@node-rs/argon2';

// Argon2id 19 MiB, 2 vòng, 1 luồng: mức tối thiểu OWASP khuyến nghị. Thuật toán mặc định của thư viện là Argon2id.
export const hashPassword = (value: string) => hash(value, { memoryCost: 19456, timeCost: 2, parallelism: 1 });

const decoy = hashPassword('khong-co-tai-khoan-nay');

/** Tài khoản không tồn tại vẫn băm một lần để thời gian trả lời không làm lộ tên đăng nhập. */
export async function checkPassword(stored: string | null | undefined, value: string): Promise<boolean> {
  const ok = await verify(stored ?? (await decoy), value);
  return !!stored && ok;
}
