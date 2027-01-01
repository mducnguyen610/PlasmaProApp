import { Platform } from 'react-native';

/**
 * Chỉ có trong bản gỡ lỗi tem (EXPO_PUBLIC_STAMP_TRACE=1). Giữ khung camera và kết quả tìm tem trong bộ nhớ,
 * chỉ ra khỏi máy khi người dùng bấm gửi. Đóng ứng dụng là mất.
 */
export const TRACE = process.env.EXPO_PUBLIC_STAMP_TRACE === '1';

/** Khung trượt giữ nhiều hơn khung nhận được, vì đó là phần cần xem lại. */
const KEEP = { missed: 40, found: 12, photo: 16 };
const MAX_ROWS = 3000;

type Kind = keyof typeof KEEP;
type Row = Record<string, unknown> & { at: number; kind: Kind; file: string };

const rows: Row[] = [];
const pictures = new Map<string, { kind: Kind; jpeg: string }>();
const listeners = new Set<() => void>();
let serial = 0;
let missed = 0;

export function traceStamp(kind: Kind, jpeg: string | undefined, info: Record<string, unknown>) {
  if (!TRACE) return;
  const file = `${String(++serial).padStart(5, '0')}-${kind}.jpg`;
  rows.push({ at: Date.now(), kind, file, ...info });
  if (rows.length > MAX_ROWS) rows.shift();
  if (kind === 'missed') missed++;
  if (jpeg) {
    pictures.set(file, { kind, jpeg });
    const same = [...pictures].filter(([, p]) => p.kind === kind);
    if (same.length > KEEP[kind]) pictures.delete(same[0][0]);
  }
  listeners.forEach((tell) => tell());
}

export const traceCount = () => `${missed}/${serial}`;
export function onTrace(tell: () => void) {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

export async function shareTrace() {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const { Model, Brand, Release } = Platform.constants as { Model?: string; Brand?: string; Release?: string };
  zip.file(
    'nhat-ky.json',
    JSON.stringify({ os: Platform.OS, Model, Brand, Release, rows }, (_, v: unknown) =>
      ArrayBuffer.isView(v) ? undefined : v,
    ),
  );
  for (const [file, { jpeg }] of pictures) zip.file(file, jpeg, { base64: true, compression: 'STORE' });
  const { File, Paths } = await import('expo-file-system');
  const out = new File(Paths.cache, `tem-${new Date().toISOString().slice(0, 19).replaceAll(':', '')}.zip`);
  out.create({ overwrite: true });
  out.write(await zip.generateAsync({ type: 'uint8array' }));
  const Sharing = await import('expo-sharing');
  await Sharing.shareAsync(out.uri, { UTI: 'public.zip-archive', mimeType: 'application/zip' });
}
