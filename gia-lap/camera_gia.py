"""Chỉ cho bản dựng thử: expo-camera trên máy giả lập trả ảnh đen, thay bằng tệp đặt sẵn. Phần xử lý ảnh sau đó giữ nguyên."""
p = 'node_modules/expo-camera/android/src/main/java/expo/modules/camera/utils/CameraViewHelper.kt'
s = open(p).read(); a = '  fun generateSimulatorPhoto(width: Int, height: Int): ByteArray {\n'
assert s.count(a) == 1
open(p, 'w').write(s.replace(a, a + '    java.io.File("/data/local/tmp/anh-gia.jpg").takeIf { it.canRead() }?.let { return it.readBytes() }\n'))
# expo-camera mặc định dùng bản dựng sẵn; buộc dựng từ mã nguồn để thay đổi trên có tác dụng.
import json
g = json.load(open('package.json')); g.setdefault('expo', {}).setdefault('autolinking', {}).setdefault('android', {})['buildFromSource'] = ['expo-camera']
json.dump(g, open('package.json', 'w'), ensure_ascii=False, indent=2)
