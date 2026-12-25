// Chỉ nằm trên nhánh thử. Chạy V5 trên các ảnh đặt sẵn trong Documents/thu rồi ghi kết quả.
import { File, Directory, Paths } from 'expo-file-system';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { getRecognizer, recognizePhoto } from '@/lib/ai';
void recognizePhoto;
setTimeout(async () => {
  const dir = new Directory(Paths.document, 'thu');
  if (!dir.exists) return;
  const native = requireOptionalNativeModule<{ segment(uri: string): Promise<string> }>('PlasmaSeg');
  const out: Record<string, unknown> = { id: getRecognizer().id, native: !!native };
  const save = (name: string) => { const f = new File(Paths.document, name); f.create({ overwrite: true }); f.write(JSON.stringify(out)); };
  for (const f of dir.list()) {
    const t = Date.now();
    try {
      const mask = await native!.segment(f.uri), ms = Date.now() - t;
      const r = await getRecognizer().recognize(f.uri);
      out[f.name] = { mask, ms, model: r.modelId, found: r.found, hull: r.hull.length, area: r.areaFraction };
    } catch (e) { out[f.name] = { error: String(e) }; }
    save('dang-chay.json');
  }
  for (const bad of ['https://example.com/a.jpg', new File(Paths.document, 'khong-co.jpg').uri]) {
    try { await native!.segment(bad); out['loi:' + bad.slice(0, 5)] = 'không báo lỗi'; } catch (e) { out['loi:' + bad.slice(0, 5)] = String(e); }
  }
  save('kq.json');
}, 3000);
