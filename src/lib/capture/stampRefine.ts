import type { Point } from '../photoMarks';
// @ts-ignore TS5097: chạy kiểm thử bằng Node
import { applyHomography, homographyFrom, solve, type Homography, type Quad } from '../stampCalibration.ts';
import type { Raster } from './stampColor';

const PLANE: Point[] = [
  [0, 0],
  [15, 0],
  [15, 15],
  [0, 15],
];
const CELLS = 9;
// 9 ô màu, viền trắng, khe tối và độ dốc ánh sáng theo hai trục.
const BASES = CELLS + 4;
const GEOMETRY = 8;

// Ống kính làm nhòe ánh sáng, không làm nhòe mã sRGB. Khớp trên sRGB kéo mép về phía ô tối.
const LINEAR = Float64Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

// Bước chuyển đã nhòe. Hàm logistic với hệ số 1,702 xấp xỉ phân phối tích lũy chuẩn.
const step = (d: number, sigma: number) => 1 / (1 + Math.exp((-1.702 * d) / sigma));
const box = (v: number, a: number, b: number, sigma: number) => step(v - a, sigma) - step(v - b, sigma);

/** Giá trị các hàm cơ sở trên lưới. Chỉ phụ thuộc bản thiết kế tem và độ nhòe, không phụ thuộc ảnh. */
function design(lattice: number[], sigma: number) {
  const n = lattice.length;
  const axis = lattice.map((v) => [0, 1, 2].map((i) => box(v, 1 + 4.5 * i, 5 + 4.5 * i, sigma)));
  const inner = lattice.map((v) => box(v, 1, 14, sigma));
  const basis = new Float64Array(n * n * BASES);
  const gram = Array.from({ length: BASES }, () => Array<number>(BASES).fill(0));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const at = (y * n + x) * BASES;
      let cells = 0;
      for (let k = 0; k < CELLS; k++) cells += basis[at + k] = axis[x][k % 3] * axis[y][Math.floor(k / 3)];
      const cluster = inner[x] * inner[y];
      basis[at + CELLS] = 1 - cluster;
      basis[at + CELLS + 1] = cluster - cells;
      basis[at + CELLS + 2] = (lattice[x] - 7.5) / 7.5;
      basis[at + CELLS + 3] = (lattice[y] - 7.5) / 7.5;
      for (let i = 0; i < BASES; i++) for (let j = 0; j <= i; j++) gram[i][j] += basis[at + i] * basis[at + j];
    }
  for (let i = 0; i < BASES; i++) {
    for (let j = 0; j < i; j++) gram[j][i] = gram[i][j];
    gram[i][i] += 1e-6;
  }
  return { basis, gram };
}

/**
 * Tinh chỉnh bốn góc bằng cách khớp toàn bộ bản vẽ tem (viền, 9 ô, 4 khe) với ảnh, độ chính xác dưới một pixel.
 * Bốn góc ngoài suy ra từ mép cụm ô chỉ dựa trên bốn đường thẳng, nên sai số nhỏ ở góc bị khuếch đại khi đo vùng xa tem.
 * Trả null khi không hội tụ hoặc lệch quá xa vị trí ban đầu. Nơi gọi giữ góc cũ.
 */
export function refineCorners(image: Raster, corners: Quad): Quad | null {
  const { data, width: w, height: h } = image;
  const start = corners.map(([x, y]): Point => [x * w, y * h]);
  const side = start.reduce((s, [x, y], i) => s + Math.hypot(start[(i + 1) % 4][0] - x, start[(i + 1) % 4][1] - y), 0) / 4;
  const pixel = 15 / side;
  // Không lấy sát mép ngoài vì màu nền quanh tem chưa biết.
  const margin = Math.min(0.75, Math.max(0.3, 1.6 * pixel));
  const count = Math.max(24, Math.min(36, Math.round((15 - 2 * margin) / pixel)));
  const lattice = Array.from({ length: count }, (_, i) => margin + ((15 - 2 * margin) * i) / (count - 1));
  const total = count * count;
  const values = new Float64Array(total);
  const slopes = new Float64Array(total * 2);

  const light = (j: number) => (LINEAR[data[j]] + 2 * LINEAR[data[j + 1]] + LINEAR[data[j + 2]]) / 4;
  function read(map: Homography) {
    for (let k = 0; k < total; k++) {
      const [px, py] = applyHomography(map, [lattice[k % count], lattice[Math.floor(k / count)]]);
      const x = px - 0.5,
        y = py - 0.5;
      const i = Math.floor(x),
        j = Math.floor(y);
      if (!(i >= 0 && j >= 0 && i < w - 1 && j < h - 1)) return false;
      const a = x - i,
        b = y - j,
        p = 4 * (j * w + i),
        q = p + 4 * w;
      const v00 = light(p),
        v10 = light(p + 4),
        v01 = light(q),
        v11 = light(q + 4);
      values[k] = (v00 * (1 - a) + v10 * a) * (1 - b) + (v01 * (1 - a) + v11 * a) * b;
      slopes[2 * k] = (v10 - v00) * (1 - b) + (v11 - v01) * b;
      slopes[2 * k + 1] = (v01 - v00) * (1 - a) + (v11 - v10) * a;
    }
    return true;
  }

  // Độ sáng của ô, viền và khe là ẩn tuyến tính, giải lại theo từng ảnh nên không phụ thuộc cân bằng trắng.
  function residuals({ basis, gram }: ReturnType<typeof design>) {
    const rhs = Array<number>(BASES).fill(0);
    for (let k = 0; k < total; k++) for (let i = 0; i < BASES; i++) rhs[i] += basis[k * BASES + i] * values[k];
    const level = solve(gram, rhs);
    if (!level) return null;
    const out = new Float64Array(total);
    let energy = 0;
    for (let k = 0; k < total; k++) {
      let model = 0;
      for (let i = 0; i < BASES; i++) model += basis[k * BASES + i] * level[i];
      out[k] = values[k] - model;
      energy += out[k] ** 2;
    }
    return { out, energy };
  }

  const blurs = [0.55, 0.9, 1.4].map((sigma) => design(lattice, sigma * pixel));
  let quad = start;
  let map = homographyFrom(PLANE, quad);
  if (!map || !read(map)) return null;
  let model = blurs[1];
  let current = residuals(model);
  if (!current) return null;
  const initial = current.energy;
  const shift = Array.from({ length: GEOMETRY }, () => new Float64Array(total * 2));
  for (let round = 0; round < 8; round++) {
    if (round === 2) {
      for (const candidate of blurs) {
        const tried = residuals(candidate);
        if (tried && tried.energy < current.energy) {
          model = candidate;
          current = tried;
        }
      }
    }
    // Độ dời của từng điểm lưới khi mỗi góc đi một pixel.
    for (let g = 0; g < GEOMETRY; g++) {
      const moved = quad.map((p): Point => [...p]);
      moved[g >> 1][g & 1] += 1;
      const next = homographyFrom(PLANE, moved);
      if (!next) return null;
      for (let k = 0; k < total; k++) {
        const p: Point = [lattice[k % count], lattice[Math.floor(k / count)]];
        const from = applyHomography(map, p),
          to = applyHomography(next, p);
        shift[g][2 * k] = to[0] - from[0];
        shift[g][2 * k + 1] = to[1] - from[1];
      }
    }
    const normal = Array.from({ length: GEOMETRY }, () => Array<number>(GEOMETRY).fill(0));
    const right = Array<number>(GEOMETRY).fill(0);
    // Loại phần thay đổi có thể giải thích bằng màu, chỉ giữ phần do hình học.
    const columns = shift.map((s) => {
      const column = new Float64Array(total);
      const rhs = Array<number>(BASES).fill(0);
      for (let k = 0; k < total; k++) {
        column[k] = slopes[2 * k] * s[2 * k] + slopes[2 * k + 1] * s[2 * k + 1];
        for (let i = 0; i < BASES; i++) rhs[i] += model.basis[k * BASES + i] * column[k];
      }
      const level = solve(model.gram, rhs);
      if (level)
        for (let k = 0; k < total; k++) for (let i = 0; i < BASES; i++) column[k] -= model.basis[k * BASES + i] * level[i];
      return column;
    });
    for (let g = 0; g < GEOMETRY; g++)
      for (let k = 0; k < total; k++) {
        right[g] -= columns[g][k] * current.out[k];
        for (let f = 0; f <= g; f++) normal[g][f] += columns[g][k] * columns[f][k];
      }
    for (let g = 0; g < GEOMETRY; g++) for (let f = 0; f < g; f++) normal[f][g] = normal[g][f];
    const scale = normal.reduce((s, row, g) => s + row[g], 0) / GEOMETRY;
    const delta = solve(
      normal.map((row, g) => row.map((v, f) => (g === f ? v + 1e-3 * scale : v))),
      right,
    );
    if (!delta) return null;
    // Giảm bước khi sai số không giảm.
    let accepted = false;
    for (const rate of [1, 0.5, 0.25]) {
      const next = quad.map(([x, y], i): Point => [x + rate * delta[2 * i], y + rate * delta[2 * i + 1]]);
      const candidate = homographyFrom(PLANE, next);
      if (!candidate || !read(candidate)) continue;
      const tried = residuals(model);
      if (!tried || tried.energy >= current.energy) continue;
      quad = next;
      map = candidate;
      current = tried;
      accepted = true;
      break;
    }
    if (!accepted) {
      read(map);
      break;
    }
    if (Math.max(...delta.map(Math.abs)) < 0.02) break;
  }
  const drift = Math.max(...quad.map(([x, y], i) => Math.hypot(x - start[i][0], y - start[i][1])));
  if (current.energy > initial || drift > Math.max(2.5, side * 0.09)) return null;
  const slack = 1.5;
  if (quad.some(([x, y]) => x < -slack || y < -slack || x > w + slack || y > h + slack)) return null;
  return quad.map(([x, y]): Point => [Math.max(0, Math.min(1, x / w)), Math.max(0, Math.min(1, y / h))]) as Quad;
}
