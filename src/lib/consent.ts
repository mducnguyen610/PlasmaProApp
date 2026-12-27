import type { Patient } from './types';

/** Phiếu đồng ý trên giấy (bản thu thập). date dạng yyyy-mm-dd, code là mã ghi trên phiếu lưu tại đơn vị. */
export interface PaperConsent {
  date: string;
  code: string;
}

export function consentProblem(form: PaperConsent, today: string): string | null {
  const t = Date.parse(form.date + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date) || Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== form.date)
    return 'Nhập ngày ký theo dạng ngày/tháng/năm.';
  if (form.date > today) return 'Ngày ký không được sau hôm nay.';
  const code = form.code.trim();
  if (!code) return 'Nhập mã phiếu đồng ý.';
  if (code.length > 40) return 'Mã phiếu tối đa 40 ký tự.';
  return null;
}

export const applyPaperConsent = (p: Patient, form: PaperConsent, by: string, at: string): Patient => ({
  ...p,
  researchConsent: true,
  consentDate: form.date,
  consentForm: { code: form.code.trim(), by, at },
});

/** Rút đồng ý: ảnh rời lần xuất kế tiếp, mã phiếu cũ giữ để đối chiếu. Tệp đã gửi trước đó không tự thu hồi. */
export const withdrawConsent = (p: Patient, today: string): Patient => ({
  ...p,
  researchConsent: false,
  consentDate: today,
});
