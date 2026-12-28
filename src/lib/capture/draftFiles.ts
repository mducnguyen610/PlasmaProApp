/**
 * Ảnh của nháp máy chủ trong lúc mở hồ sơ. Web: object URL trong bộ nhớ. Android, iOS: tệp trong bộ nhớ đệm của ứng dụng, như ảnh tạm của camera.
 * Xóa hết khi đóng hồ sơ và khi ứng dụng mở lại; ảnh chưa gửi xong có bản riêng ở draftShelf.ts. Không dùng chung nơi lưu với ảnh nháp của dữ liệu trên máy (draftImageBackend.ts).
 */
import { Platform } from 'react-native';

import type { DraftFiles } from './draftSync';

const urls = new Set<string>();
const hold = (blob: Blob) => {
  const url = URL.createObjectURL(blob);
  urls.add(url);
  return url;
};
const web: DraftFiles = {
  async keep(_name, uri) {
    const response = await fetch(uri);
    if (!response.ok) throw new Error('Không đọc được ảnh vừa chụp.');
    return hold(await response.blob());
  },
  put: async (_name, dataUrl) => hold(await (await fetch(dataUrl)).blob()),
  read: async (uri) => (await fetch(uri)).blob(),
  remove(uris) {
    for (const uri of uris) if (urls.delete(uri)) URL.revokeObjectURL(uri);
  },
  clear() {
    this.remove([...urls]);
  },
};

const FOLDER = 'nhap-may-chu';
const fs = () => import('expo-file-system');
const folder = async () => {
  const { Directory, Paths } = await fs();
  const dir = new Directory(Paths.cache, FOLDER);
  if (!dir.exists) dir.create();
  return dir;
};
const target = async (name: string) => {
  const { File } = await fs();
  const file = new File(await folder(), name);
  if (file.exists) file.delete();
  return file;
};
const native: DraftFiles = {
  async keep(name, uri) {
    const { File } = await fs();
    const file = await target(name);
    await new File(uri).copy(file);
    if (!file.exists) throw new Error('Chép ảnh nháp chưa thành công.');
    return file.uri;
  },
  async put(name, dataUrl) {
    const file = await target(name);
    await file.write(dataUrl.slice(dataUrl.indexOf(',') + 1), { encoding: 'base64' });
    return file.uri;
  },
  async read(uri) {
    const { File } = await fs();
    const file = new File(uri);
    if (!file.exists) throw new Error('Không còn tệp ảnh.');
    return file as unknown as Blob;
  },
  remove(uris) {
    void fs()
      .then(({ File }) => {
        for (const uri of uris.filter((u) => u.includes(`/${FOLDER}/`))) {
          const file = new File(uri);
          if (file.exists) file.delete();
        }
      })
      .catch(() => undefined);
  },
  clear() {
    return fs()
      .then(({ Directory, Paths }) => {
        const dir = new Directory(Paths.cache, FOLDER);
        if (dir.exists) dir.delete();
      })
      .catch(() => undefined);
  },
};

export const draftFiles: DraftFiles = Platform.OS === 'web' ? web : native;
