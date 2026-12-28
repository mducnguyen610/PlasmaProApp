// Đo sai số diện tích bằng mã của ứng dụng (số liệu trong đồ án đo tại commit 3f27d7f) trên ảnh tem dựng từ bản vẽ 15 mm.
// Chạy: node scripts/cong-cu/mo-phong/mo-phong-do-tem.mts . [số ảnh mỗi điều kiện] (ghi do-tem.json vào thư mục hiện hành)
import { writeFileSync } from 'node:fs';
const repo = new URL(
    process.argv[2] ?? '../../..',
    process.argv[2] ? `file://${process.cwd()}/` : import.meta.url,
  ).href.replace(/\/$/, ''),
  N = +(process.argv[3] ?? 100);
const lib = (p: string) => import(repo + '/src/lib/' + p);
const { applyHomography, buildStampCalibration, FIXED_STAMP, homographyFrom, polygonCm2ByStamp } =
  await lib('stampCalibration.ts');
const { colorGrids, inspectCharts } = await lib('capture/colorGrid.ts');
const { STAMP_SRGB } = await lib('capture/stampColor.ts');
type P = [number, number];
let seed = 20261225;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const rgb = (h: string) => [1, 3, 5].map((i) => linear(parseInt(h.slice(i, i + 2), 16) / 255));
const cells = STAMP_SRGB.map(rgb),
  white = rgb('#F6F6F6'),
  seam = rgb('#101010'),
  skin = rgb('#C68F6B');
const S = 800,
  gain = [1, 0.93, 0.82];
function photo(side: number, turn: number, persp: number, ox: number, oy: number, noise: number) {
  const scale = side / 15;
  const map = (x: number, y: number): P => {
    const a = x - 7.5,
      b = y - 7.5;
    const u = (a * Math.cos(turn) - b * Math.sin(turn)) * scale;
    const v = (a * Math.sin(turn) + b * Math.cos(turn)) * scale * (1 - 6 * persp);
    const depth = 1 + (persp * v) / (15 * scale);
    return [S * 0.7 + ox + u / depth, S * 0.5 + oy + v / depth];
  };
  const plane: P[] = [
    [0, 0],
    [15, 0],
    [15, 15],
    [0, 15],
  ];
  const corners = plane.map(([x, y]) => map(x, y));
  const inv = homographyFrom(corners, plane)!;
  const data = new Uint8ClampedArray(S * S * 4);
  const xs = corners.map((c) => c[0]),
    ys = corners.map((c) => c[1]);
  const x0 = Math.min(...xs) - 3,
    x1 = Math.max(...xs) + 3,
    y0 = Math.min(...ys) - 3,
    y1 = Math.max(...ys) + 3;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const near = x >= x0 && x <= x1 && y >= y0 && y <= y1;
      let sum = skin;
      if (near) {
        sum = [0, 0, 0];
        for (let j = 0; j < 6; j++)
          for (let i = 0; i < 6; i++) {
            const [u, v] = applyHomography(inv, [x + 0.5 + (i - 2.5) / 4, y + 0.5 + (j - 2.5) / 4]);
            const inside = Math.min(u, v) >= 0 && Math.max(u, v) < 15;
            const border = Math.min(u, v) < 1 || Math.max(u, v) >= 14;
            const col = !inside
              ? skin
              : border
                ? white
                : (u - 1) % 4.5 >= 4 || (v - 1) % 4.5 >= 4
                  ? seam
                  : cells[3 * Math.floor((v - 1) / 4.5) + Math.floor((u - 1) / 4.5)];
            for (let c = 0; c < 3; c++) sum[c] += col[c] / 36;
          }
      }
      const light = 0.85 + (0.2 * x) / S;
      const k = 4 * (y * S + x);
      for (let c = 0; c < 3; c++) data[k + c] = 255 * encode(sum[c] * light * gain[c]) + noise * gauss();
      data[k + 3] = 255;
    }
  return { image: { data, width: S, height: S }, map };
}
const truth = (36 * 144 * Math.sin(Math.PI / 36)) / 100;
const rows: unknown[] = [];
for (const side of [40, 55, 74, 100])
  for (const noise of [0, 4, 8]) {
    const before: number[] = [],
      after: number[] = [];
    let missed = 0;
    for (let n = 0; n < N; n++) {
      const turn = rand() * 2 * Math.PI,
        persp = rand() * 0.05;
      const { image, map } = photo(side, turn, persp, rand() - 0.5, rand() - 0.5, noise);
      const circle = Array.from({ length: 72 }, (_, i): P => {
        const t = (i * Math.PI) / 36;
        const [x, y] = map(7.5 - 30 * Math.cos(turn) + 12 * Math.cos(t), 7.5 + 30 * Math.sin(turn) + 12 * Math.sin(t));
        return [x / S, y / S];
      });
      const area = (q: any) =>
        polygonCm2ByStamp(
          circle,
          buildStampCalibration({
            imageId: '',
            corners: q,
            size: FIXED_STAMP,
            imageWidth: S,
            imageHeight: S,
            by: '',
            at: '',
          }),
        )!;
      const coarse = colorGrids(image),
        fine = inspectCharts(image, S, S).stamps;
      if (coarse.length !== 1 || fine.length !== 1) {
        missed++;
        continue;
      }
      before.push(100 * Math.abs(area(coarse[0]) / truth - 1));
      after.push(100 * Math.abs(area(fine[0]) / truth - 1));
    }
    const st = (a: number[]) => {
      const s = [...a].sort((p, q) => p - q);
      return {
        mean: a.reduce((p, q) => p + q, 0) / a.length,
        median: s[Math.floor(s.length / 2)],
        p95: s[Math.floor(0.95 * (s.length - 1))],
      };
    };
    const row = {
      side,
      noise,
      n: before.length,
      missed,
      before: before.length ? st(before) : null,
      after: after.length ? st(after) : null,
    };
    rows.push(row);
    console.log(JSON.stringify(row, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
    writeFileSync('do-tem.json', JSON.stringify(rows, null, 1));
  }
