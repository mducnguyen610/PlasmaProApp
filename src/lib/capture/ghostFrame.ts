// @ts-ignore TS5097: Node runs tests directly on TypeScript.
import { BAND } from './liveGuidance.ts';

export type Edge = 0 | 1 | 2 | 3;
export type Layer = 'soft' | 'strong' | 'outline';
export const layerLabels = { soft: 'Mờ', strong: 'Đậm', outline: 'Viền' };
export const edgeLabels = ['trái', 'trên', 'phải', 'dưới'] as const;
export type GhostState = { visible: boolean; edge: Edge; layer: Layer; holding: boolean };
export const initialGhost: GhostState = { visible: true, edge: 0, layer: 'soft', holding: false };
export type GhostAction = 'cycleLayer' | 'cycleEdge' | 'toggle' | 'hold' | 'release';

export function ghostReducer(state: GhostState, action: GhostAction): GhostState {
  switch (action) {
    case 'cycleLayer':
      return { ...state, layer: state.layer === 'soft' ? 'strong' : state.layer === 'strong' ? 'outline' : 'soft' };
    case 'cycleEdge':
      return { ...state, edge: ((state.edge + 1) % 4) as Edge };
    case 'toggle':
      return { ...state, visible: !state.visible, holding: false };
    case 'hold':
      return state.visible ? { ...state, holding: true } : state;
    case 'release':
      return { ...state, holding: false };
  }
}

// All positions are fractions of the square preview. The previous frame stays at 1:1 scale.
export function bandGeometry(edge: Edge, holding: boolean) {
  const offset = holding ? 0 : 1 - BAND;
  return {
    left: edge === 2 ? offset : 0,
    top: edge === 3 ? offset : 0,
    width: edge % 2 === 0 ? 1 - offset : 1,
    height: edge % 2 === 1 ? 1 - offset : 1,
    sourceX: edge === 0 ? offset : 0,
    sourceY: edge === 1 ? offset : 0,
  };
}

// Average a small footprint to limit aliasing between the photo thumbnail and the live preview.
export function luminanceGrid(frame: {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  channels: number;
}) {
  const { data, width, height, channels } = frame;
  if (width !== height || width < 50 || (channels !== 3 && channels !== 4) || data.length !== width * height * channels)
    return null;
  const grid = new Uint8Array(50 * 50);
  for (let y = 0; y < 50; y++)
    for (let x = 0; x < 50; x++) {
      const x0 = Math.floor(((x + 0.25) * width) / 50),
        x1 = Math.floor(((x + 0.75) * width) / 50);
      const y0 = Math.floor(((y + 0.25) * height) / 50),
        y1 = Math.floor(((y + 0.75) * height) / 50);
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        const i = channels * ((k < 2 ? y0 : y1) * width + (k % 2 ? x1 : x0));
        sum += data[i] + 2 * data[i + 1] + data[i + 2];
      }
      grid[y * 50 + x] = sum >> 4;
    }
  return grid;
}

export function bandCorrelation(previous: Uint8Array | null, current: Uint8Array | null, edge: Edge): number | null {
  if (previous?.length !== 2500 || current?.length !== 2500) return null;
  const box = bandGeometry(edge, false);
  const from = Math.round(box.sourceX * 50) + 50 * Math.round(box.sourceY * 50);
  const to = Math.round(box.left * 50) + 50 * Math.round(box.top * 50);
  let n = 0,
    a = 0,
    b = 0,
    aa = 0,
    bb = 0,
    ab = 0;
  for (let y = 0; y < Math.round(box.height * 50); y++)
    for (let x = 0; x < Math.round(box.width * 50); x++) {
      const i = y * 50 + x,
        u = previous[from + i],
        v = current[to + i];
      n++;
      a += u;
      b += v;
      aa += u * u;
      bb += v * v;
      ab += u * v;
    }
  const va = aa - (a * a) / n,
    vb = bb - (b * b) / n;
  if (Math.min(va, vb) < n * 64) return null;
  return Math.max(-1, Math.min(1, (ab - (a * b) / n) / Math.sqrt(va * vb)));
}
