/**
 * Gọi máy chủ Plasma Pro (thư mục server/). Không phụ thuộc React, chạy được bằng node để kiểm thử.
 * Phiên đăng nhập chỉ giữ trong bộ nhớ: đóng ứng dụng thì đăng nhập lại, không ghi token xuống máy.
 * Dữ liệu máy chủ tách khỏi dữ liệu lưu trên máy (store.tsx): hai bên chưa đồng bộ với nhau. Các màn chính đọc hồ sơ máy chủ qua serverWorkspace.ts.
 * Phác đồ, phiên, báo cáo: serverCare.ts. Hàng đợi gửi lại khi mất mạng: syncQueue.ts.
 */
export type ServerRole = 'doctor' | 'patient' | 'admin';
export interface ServerUser {
  id: string;
  name: string;
  username: string;
  role: ServerRole;
}
export interface ServerPatient {
  id: string;
  code: string;
  name?: string | null;
  canEdit?: boolean;
  archivedAt?: string | null;
}
export interface ServerWound {
  id: string;
  code: string;
  location: string;
}
export interface NewServerPatient {
  id: string;
  name: string;
  birthDate: string;
  sex: 'male' | 'female';
  phone: string;
  woundLocation?: string;
  allowPhoneDuplicate?: boolean;
}

export class ServerError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Nhận cả địa chỉ thiếu http://, ví dụ 192.168.1.10:3000. */
export function normalizeServerUrl(value: string): string {
  const text = value.trim().replace(/\/+$/, '');
  if (!text) return '';
  return /^https?:\/\//i.test(text) ? text : `http://${text}`;
}

const TIMEOUT_MS = 15_000;
/** Gửi bộ ảnh trên mạng yếu lâu hơn một yêu cầu thường. */
const UPLOAD_TIMEOUT_MS = 120_000;
type Tokens = { accessToken: string; refreshToken: string };

export function createServerClient(fetchImpl: typeof fetch = (...args) => fetch(...args)) {
  let session: (Tokens & { url: string; user: ServerUser }) | null = null;
  let refreshing: Promise<void> | null = null;

  async function send(url: string, path: string, method: string, body?: unknown, token?: string): Promise<any> {
    const abort = new AbortController();
    const form = typeof FormData !== 'undefined' && body instanceof FormData;
    const timer = setTimeout(() => abort.abort(), form ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS);
    let response: Response;
    let text: string;
    try {
      // x-client-time: máy chủ so với giờ của mình để biết điện thoại lệch giờ bao nhiêu.
      response = await fetchImpl(`${url}/api/v1${path}`, {
        method,
        signal: abort.signal,
        headers: {
          ...(body && !form ? { 'content-type': 'application/json', 'x-client-time': new Date().toISOString() } : {}),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: form ? body : body ? JSON.stringify(body) : undefined,
      });
      text = await response.text();
    } catch {
      throw new ServerError('Không kết nối được máy chủ. Kiểm tra địa chỉ và mạng.');
    } finally {
      clearTimeout(timer);
    }
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // Đường hầm hoặc proxy vẫn trả trang lỗi HTML khi máy chủ phía sau đã tắt.
      throw new ServerError(
        response.status >= 500
          ? 'Máy chủ đang tắt hoặc chưa sẵn sàng. Thử lại sau.'
          : 'Địa chỉ này không phải máy chủ Plasma Pro.',
        response.status,
      );
    }
    if (!response.ok) {
      const message = Array.isArray(data?.message) ? 'Thông tin nhập chưa đúng định dạng.' : data?.message;
      // Khóa tạm do sai mật khẩu có câu riêng nêu số phút. Giới hạn tần suất chung trả câu tiếng Anh của thư viện.
      throw new ServerError(
        response.status === 429 && data?.code !== 'login_locked'
          ? 'Đã thử quá nhiều lần. Đợi một phút rồi thử lại.'
          : message || `Máy chủ báo lỗi ${response.status}.`,
        response.status,
        data?.code,
      );
    }
    return data;
  }

  /** Nhiều yêu cầu cùng hết hạn chỉ làm mới một lần: máy chủ thu hồi phiên nếu refresh token bị dùng hai lần. */
  function refresh(): Promise<void> {
    const current = session!;
    refreshing ??= send(current.url, '/auth/refresh', 'POST', { refreshToken: current.refreshToken })
      .then((tokens: Tokens) => {
        if (session === current)
          Object.assign(current, { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
      })
      .catch((e) => {
        if (e.status === 401 && session === current) session = null;
        throw e;
      })
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  }

  async function request(path: string, method = 'GET', body?: unknown): Promise<any> {
    const current = session;
    if (!current) throw new ServerError('Cần đăng nhập.', 401);
    const used = current.accessToken;
    try {
      return await send(current.url, path, method, body, used);
    } catch (e) {
      if (!(e instanceof ServerError) || e.status !== 401 || session !== current) throw e;
      if (current.accessToken === used) await refresh();
      return send(current.url, path, method, body, current.accessToken);
    }
  }

  async function file(path: string): Promise<string | null> {
    const current = session;
    if (!current) return null;
    const get = () =>
      fetchImpl(`${current.url}/api/v1${path}`, { headers: { authorization: `Bearer ${current.accessToken}` } });
    let response = await get();
    if (response.status === 401 && session === current) {
      await refresh();
      response = await get();
    }
    if (response.status === 404) return null;
    if (!response.ok) throw new ServerError(`Máy chủ báo lỗi ${response.status}.`, response.status);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Không đọc được ảnh tải về.'));
      reader.readAsDataURL(blob);
    });
  }

  return {
    current: () => (session ? { url: session.url, user: session.user } : null),
    async login(address: string, username: string, password: string): Promise<ServerUser> {
      const url = normalizeServerUrl(address);
      if (!url) throw new ServerError('Nhập địa chỉ máy chủ.');
      const tokens = await send(url, '/auth/login', 'POST', { username, password });
      const user: ServerUser = await send(url, '/auth/me', 'GET', undefined, tokens.accessToken);
      session = { url, user, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
      return user;
    },
    /** Đặt mật khẩu bằng mã kích hoạt rồi đăng nhập. */
    async activate(address: string, username: string, code: string, password: string): Promise<ServerUser> {
      const url = normalizeServerUrl(address);
      if (!url) throw new ServerError('Nhập địa chỉ máy chủ.');
      await send(url, '/auth/activate', 'POST', { username: username.trim(), code: code.trim(), password });
      return this.login(url, username.trim(), password);
    },
    /** Máy chủ đăng xuất mọi máy khác và cấp phiên mới cho máy này. */
    async changePassword(currentPassword: string, newPassword: string): Promise<void> {
      const current = session;
      const tokens: Tokens = await request('/auth/password', 'POST', { currentPassword, newPassword });
      if (session === current && current)
        Object.assign(current, { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
    },
    async logout() {
      const leaving = session;
      try {
        await request('/auth/logout', 'POST');
      } catch {
        /* Mất mạng: phiên trên máy chủ tự hết hạn. */
      }
      // Đã đăng nhập lại trong lúc chờ thì giữ phiên mới.
      if (session === leaving) session = null;
    },
    /** Tệp ảnh dạng data URL để hiện trên màn (thẻ ảnh không gửi kèm được token). null khi máy chủ không có tệp. */
    image: (id: string, thumb = false) => file(`/images/${id}/file${thumb ? '?size=thumb' : ''}`),
    /** Tệp ở một đường dẫn bất kỳ của máy chủ, dạng data URL. */
    file,
    /** Gọi một đường dẫn bất kỳ của máy chủ bằng phiên hiện tại. */
    request,
    patients: (): Promise<ServerPatient[]> => request('/patients'),
    patient: (id: string): Promise<ServerPatient & { wounds: ServerWound[] }> => request(`/patients/${id}`),
    createPatient: (input: NewServerPatient): Promise<ServerPatient> => request('/patients', 'POST', input),
  };
}

export const serverClient = createServerClient();
