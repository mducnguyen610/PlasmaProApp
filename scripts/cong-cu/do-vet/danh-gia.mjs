// node scripts/cong-cu/do-vet/danh-gia.mjs <thư mục do huan-luyen.py tạo> [thư mục chứa woundDetect.ts cần so sánh]
// val: ảnh gốc. valz: ảnh cắt gần, vết chiếm khoảng 3-30% khung. da: góc ảnh không có vết.
import fs from 'node:fs';
import path from 'node:path';

const [, , root, lib = path.join(import.meta.dirname, '../../../src/lib/capture')] = process.argv;
const { detectWound } = await import(path.resolve(lib, 'woundDetect.ts'));
const inside = (hull, x, y) => {
  let hit = false;
  for (let a = 0, b = hull.length - 1; a < hull.length; b = a++) {
    const [ax, ay] = hull[a],
      [bx, by] = hull[b];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};
const share = (a, b) => (b ? ((100 * a) / b).toFixed(0) + '%' : '-');

for (const set of ['val', 'valz', 'da']) {
  let wounds = 0,
    shown = 0,
    centered = 0,
    falseEdge = 0,
    blank = 0,
    falseAlarm = 0,
    time = 0;
  const dice = [];
  for (const name of fs.readdirSync(path.join(root, set))) {
    const [, w, h] = name.slice(0, -4).split('_').map(Number);
    const bytes = fs.readFileSync(path.join(root, set, name)),
      truth = bytes.subarray(w * h * 3);
    const start = performance.now();
    const r = detectWound(bytes.subarray(0, w * h * 3), w, h, 3);
    time += performance.now() - start;
    let area = 0,
      truthAtEdge = false;
    for (let i = 0; i < w * h; i++)
      if (truth[i]) {
        area++;
        const x = i % w,
          y = Math.floor(i / w);
        if (Math.min(x, y, w - 1 - x, h - 1 - y) < 0.02 * Math.max(w, h)) truthAtEdge = true;
      }
    if (!area) {
      blank++;
      if (r.found) falseAlarm++;
      continue;
    }
    wounds++;
    if (!r.found) continue;
    shown++;
    let both = 0,
      predicted = 0;
    for (let i = 0; i < w * h; i++)
      if (inside(r.hull, ((i % w) + 0.5) / w, (Math.floor(i / w) + 0.5) / h)) {
        predicted++;
        both += truth[i] ? 1 : 0;
      }
    dice.push((2 * both) / (predicted + area));
    if (truth[Math.min(h - 1, Math.floor(r.center.y * h)) * w + Math.min(w - 1, Math.floor(r.center.x * w))])
      centered++;
    const b = r.box;
    if (!truthAtEdge && Math.min(b.x, b.y, 1 - b.x - b.width, 1 - b.y - b.height) < 0.02) falseEdge++;
  }
  const sum = dice.reduce((s, d) => s + d, 0);
  console.log(
    set.padEnd(5),
    wounds
      ? {
          'ảnh có vết': wounds,
          'có viền': share(shown, wounds),
          'Dice khi có viền': (sum / (shown || 1)).toFixed(2),
          'Dice mọi ảnh': (sum / wounds).toFixed(2),
          'tâm nằm trong vết khi có viền': share(centered, shown),
          'viền chạm mép nhầm': share(falseEdge, wounds),
        }
      : '',
    blank ? { 'ảnh không có vết': blank, 'báo nhầm': share(falseAlarm, blank) } : '',
    (time / (wounds + blank)).toFixed(1) + ' ms',
  );
}
