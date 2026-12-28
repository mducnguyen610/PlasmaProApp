import { decode } from 'jpeg-js';
import { useEffect, useReducer, useState } from 'react';
import { base64ToBytes } from './grabFrame';
import { outlinePath } from './liveGuidance';
import {
  type Edge,
  bandGeometry,
  edgeLabels,
  ghostReducer,
  initialGhost,
  layerLabels,
  luminanceGrid,
} from './ghostFrame';
import { cropFrame, SQUARE_RATIO } from './square';
import { smallJpeg } from './smallJpeg';

type Reference = { uri: string; grid: Uint8Array | null; path: string };
export function usePhotoReference(previous?: string, withOutline = false) {
  const [result, setResult] = useState<Reference | null>(null);
  useEffect(() => {
    if (!previous) return;
    let cancelled = false;
    void smallJpeg(previous, 160, 0.9)
      .then((bytes) => {
        if (cancelled) return;
        if (!bytes) throw Error('Thiếu ảnh đối chiếu');
        const frame = {
          ...decode(base64ToBytes(bytes), { useTArray: true, maxMemoryUsageInMB: 16, maxResolutionInMP: 1 }),
          channels: 4,
        };
        setResult({
          uri: previous,
          grid: luminanceGrid(cropFrame(frame, SQUARE_RATIO)),
          path: withOutline ? outlinePath(frame) : '',
        });
      })
      .catch(() => {
        if (!cancelled) setResult({ uri: previous, grid: null, path: '' });
      });
    return () => {
      cancelled = true;
    };
  }, [previous, withOutline]);
  return result && result.uri === previous ? result : null;
}

export function useGhostFrame(previous?: string, fixedEdge?: Edge) {
  const [manual, dispatch] = useReducer(ghostReducer, initialGhost);
  const state = fixedEdge == null ? manual : { ...initialGhost, edge: fixedEdge };
  const visible = !!previous && state.visible;
  const holding = visible && state.holding;
  const ref = usePhotoReference(previous, fixedEdge == null);
  const status = !previous
    ? 'unavailable'
    : !visible
      ? 'hidden'
      : !ref
        ? 'loading'
        : state.layer === 'outline' && !ref.path
          ? 'fallback'
          : 'ready';
  const reference = {
    ...state,
    visible,
    holding,
    status,
    uri: previous,
    edgeLabel: edgeLabels[state.edge],
    layerLabel: layerLabels[state.layer],
    geometry: bandGeometry(state.edge, holding),
    opacity: holding ? 0.75 : state.layer === 'strong' ? 0.58 : 0.3,
    path: visible && state.layer === 'outline' && !holding ? ref?.path || null : null,
  } as const;
  return { reference, dispatch, grid: visible && !holding ? (ref?.grid ?? null) : null };
}
export type CameraReference = ReturnType<typeof useGhostFrame>['reference'];
