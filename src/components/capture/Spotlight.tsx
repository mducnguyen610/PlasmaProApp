import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type ComponentRef, type RefObject } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { captureGuidance } from '@/lib/store';
import { radius, stage, T } from '@/theme';
import { captions, Player, type Gesture, useMotion } from './GestureGuide';

type Box = { x: number; y: number; w: number; h: number };
type Control = {
  anchor: RefObject<ComponentRef<typeof View> | null>;
  tool: (kind?: Gesture) => void;
  replay: (fromStart?: boolean) => void;
  kind?: Gesture;
  enabled: boolean | null;
  toggle: (next: boolean) => void;
  failed: boolean;
};
const Coach = createContext<Control | null>(null);
export const useSpotlightAnchor = () => useContext(Coach)?.anchor;
export function SpotlightArea({ children, style }: { children: ReactNode; style?: import('react-native').ViewStyle }) {
  const anchor = useSpotlightAnchor();
  return <View ref={anchor} style={style} collapsable={false}>{children}</View>;
}
export function ToolHint({ kind }: { kind?: Gesture }) {
  const tool = useContext(Coach)?.tool;
  useEffect(() => {
    tool?.(kind);
    return () => tool?.(undefined);
  }, [tool, kind]);
  return null;
}

function Toggle({ control }: { control: Control }) {
  const { enabled, toggle, failed } = control;
  return <>
    <Pressable accessibilityRole="switch" aria-checked={!!enabled} accessibilityLabel="Hướng dẫn thao tác"
      accessibilityState={{ checked: !!enabled, disabled: enabled === null }}
      disabled={enabled === null} onPress={() => toggle(!enabled)}
      style={{ minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <Text style={{ flex: 1, color: stage.text, fontSize: T.body }}>Hướng dẫn thao tác</Text>
      <View pointerEvents="none" aria-hidden><Switch value={!!enabled} /></View>
    </Pressable>
    {failed && <Text accessibilityRole="alert" style={{ color: stage.amber }}>Không lưu được tùy chọn. Hãy thử lại.</Text>}
  </>;
}

export function GuideOptions({ close }: { close: () => void }) {
  const control = useContext(Coach);
  if (!control) return null;
  return <View style={{ paddingHorizontal: 12, backgroundColor: stage.surfaceHi, borderRadius: radius.m }}>
    <Toggle control={control} />
    {control.kind && <Pressable accessibilityRole="button" testID="xem-lai-thao-tac"
      style={{ minHeight: 48, justifyContent: 'center' }} onPress={() => { close(); control.replay(); }}>
      <Text style={{ fontSize: T.body, fontWeight: '700', color: stage.accent }}>Xem lại hướng dẫn</Text>
    </Pressable>}
    <Pressable accessibilityRole="button" testID="huong-dan-tu-dau" style={{ minHeight: 48, justifyContent: 'center' }}
      onPress={() => { close(); control.replay(true); }}>
      <Text style={{ fontSize: T.body, fontWeight: '700', color: stage.accent }}>Xem từ đầu</Text>
    </Pressable>
  </View>;
}

// Only the illustration receives animation data. The full-screen Modal absorbs touches,
// including inside the transparent window. The underlying editor stays mounted.
const tour: Gesture[] = ['capture', 'set', 'fit', 'target', 'head', 'outline', 'drag', 'points', 'free', 'pick', 'tissue', 'verify', 'review'];
type Demo = Gesture | 'tour';

function Overlay({ demo, control, close }: { demo: Demo; control: Control; close: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const overview = demo === 'tour';
  const kind = overview ? tour[index] : demo;
  const motion = useMotion();
  const [run, setRun] = useState(0);
  const [box, setBox] = useState<Box>();
  const root = useRef<ComponentRef<typeof View>>(null);
  const measure = useCallback(() => {
    root.current?.measureInWindow((ox, oy) => {
      control.anchor.current?.measureInWindow((x,y,w,h) => {
        if (w && h) setBox({ x: x-ox, y: y-oy, w, h });
      });
    });
  }, [control.anchor]);
  useEffect(() => {
    const timer = setTimeout(measure, 180);
    return () => clearTimeout(timer);
  }, [measure, width, height]);
  const top = insets.top + 8;
  const bottom = insets.bottom + 8;
  const maxHeight = Math.min(height-top-bottom, Math.max(210, height*0.55));
  const x = Math.max(0, box?.x ?? 0);
  const y = Math.max(top, box?.y ?? top);
  const w = Math.min(width-x, box?.w ?? 0);
  const h = Math.min((box?.y ?? 0)+(box?.h ?? 0)-y, height-bottom-y);
  const mask = { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.78)' } as const;
  return <Modal visible transparent animationType="none" statusBarTranslucent onShow={measure} onRequestClose={close}>
    <View ref={root} onLayout={measure} testID="lop-huong-dan" accessibilityViewIsModal
      style={{ flex: 1, alignItems: 'center', justifyContent: overview ? 'center' : 'flex-end', paddingBottom: bottom, paddingHorizontal: 12 }}>
      {!overview && w > 0 && h > 0 ? <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={[mask, { top: 0, height: y, left: 0, right: 0 }]} />
        <View style={[mask, { top: y+h, bottom: 0, left: 0, right: 0 }]} />
        <View style={[mask, { top: y, height: h, left: 0, width: x }]} />
        <View style={[mask, { top: y, height: h, left: x+w, right: 0 }]} />
        <View testID="vung-duoc-huong-dan" style={{ position: 'absolute', top: y, left: x, width: w, height: h, borderWidth: 2, borderColor: stage.accent }} />
      </View> : <View style={[StyleSheet.absoluteFill, mask]} />}
      <View style={{ width: '100%', maxWidth: 480, maxHeight: overview ? height-top-bottom : maxHeight, backgroundColor: stage.surfaceHi, borderRadius: radius.card, paddingHorizontal: 14, paddingVertical: 6 }}>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 4 }}>
          <Text accessibilityRole="header" style={{ fontSize: T.titleM, fontWeight: '700', color: stage.accent }}>{overview ? `Hướng dẫn · ${index+1}/${tour.length}` : 'Minh họa thao tác'}</Text>
          <Player key={kind + run} kind={kind} dark />
          <Text accessibilityLiveRegion="polite" style={{ fontSize: T.body, color: stage.text, lineHeight: 23 }}>{captions[kind]}</Text>
          {overview ? <View style={{ flexDirection: 'row', gap: 8 }}>
            {([-1,1] as const).map(delta => {
              const disabled = !tour[index + delta];
              return <Pressable key={delta} accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
                onPress={() => setIndex(index + delta)} style={{ flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontSize: T.body, color: disabled ? stage.textSoft : stage.accent }}>{delta < 0 ? 'Trước' : 'Tiếp'}</Text>
              </Pressable>;
            })}
          </View> : <Toggle control={control} />}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          {motion && <Pressable accessibilityRole="button" onPress={() => setRun(n => n+1)}
            style={{ flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: 48 }}>
            <Text style={{ color: stage.accent, fontSize: T.body, fontWeight: '700' }}>Xem lại</Text>
          </Pressable>}
          <Pressable testID="dong-huong-dan-thao-tac" accessibilityRole="button" onPress={close}
            style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: stage.accent, borderRadius: radius.m, minHeight: 48 }}>
            <Text style={{ color: stage.bg, fontWeight: '700', fontSize: T.body }}>Đã hiểu</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

export function Spotlight({ children, fallback, paused, menu, automatic }: {
  children: ReactNode; fallback?: Gesture; paused: boolean; menu: boolean; automatic: boolean;
}) {
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [tool, setTool] = useState<Gesture>();
  const [focused, setFocused] = useState(false);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const [visible, show] = useState<Demo>();
  const [requested, request] = useState<Demo>();
  const seen = useRef(new Set<string>());
  const writing = useRef(false);
  const kind = tool ?? fallback;
  useFocusEffect(useCallback(() => {
    let active = true;
    setFocused(true);
    Promise.all([captureGuidance.read(), captureGuidance.readSeen()]).then(([value, kinds]) => {
      if (!active) return;
      kinds.forEach(k => seen.current.add(k));
      setEnabled(value); setFailed(false);
    }).catch(() => { if (active) { setEnabled(false); setFailed(true); } });
    return () => { active = false; setFocused(false); show(undefined); };
  }, []));
  const toggle = async (next: boolean) => {
    if (writing.current) return;
    writing.current = true;
    try {
      await captureGuidance.write(next);
      setFailed(false);
      setEnabled(next);
      if (next) seen.current.clear();
      if (visible && visible !== 'tour') seen.current.add(visible);
      if (next) await captureGuidance.writeSeen([...seen.current]);
    } catch { setFailed(true); }
    finally { writing.current = false; }
  };
  useEffect(() => {
    if (!focused || menu || visible) return;
    if (requested === 'tour') {
      const timer = setTimeout(() => { request(undefined); show('tour'); }, 350);
      return () => clearTimeout(timer);
    }
    if (paused || !kind) return;
    if (!requested && (!enabled || !automatic || seen.current.has(kind))) return;
    const timer = setTimeout(() => {
      seen.current.add(kind);
      request(undefined);
      show(requested ?? kind);
    }, requested ? 350 : 180);
    return () => clearTimeout(timer);
  }, [kind, focused, enabled, automatic, menu, paused, requested, visible]);
  // Mỗi thao tác chỉ tự hiện một lần trên máy. Bật lại công tắc thì hiện lại từ đầu.
  const close = () => {
    if (visible && visible !== 'tour') captureGuidance.writeSeen([...seen.current]).catch(() => undefined);
    show(undefined);
  };
  const control = { anchor, tool: setTool, replay: (fromStart = false) => request(fromStart ? 'tour' : kind), enabled, toggle, failed, kind: paused ? undefined : kind };
  return <Coach.Provider value={control}>
    {children}
    {focused && visible && <Overlay demo={visible} control={control} close={close} />}
  </Coach.Provider>;
}
