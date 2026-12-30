import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CompactTextContext, FontScaleContext, Text } from '@/components/base/Text';
import { SurfaceContext, useInk } from '@/components/base/surface';
import { boxText, Disclosure } from '@/components/base/ui';
import { guideSeen } from '@/lib/capture/reviewState';
import { captureGuidance } from '@/lib/store';
import { captureUI, space, APP_SCALE, primaryActionWeight, radius, stage, T } from '@/theme';
import { captions, Player, type Gesture, useMotion } from './GestureGuide';

type Control = {
  tool: (kind?: Gesture) => void;
  replay: (fromStart?: boolean) => void;
  kind?: Gesture;
  enabled: boolean | null;
  toggle: (next: boolean) => void;
  failed: boolean;
  saving: boolean;
};
const Coach = createContext<Control | null>(null);
export function ShutterRow({ shutter, mode, timer }: { shutter: ReactNode; mode: ReactNode; timer: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', gap: space.s }}>
      <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>{mode}</View>
      <View testID="shutter-slot" style={{ width: captureUI.shutter, height: captureUI.shutter }}>
        {shutter}
      </View>
      <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>{timer}</View>
    </View>
  );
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
  const K = useInk();
  const { enabled, toggle, failed, saving } = control;
  return (
    <>
      <Pressable
        accessibilityRole="switch"
        aria-checked={!!enabled}
        accessibilityLabel="Hướng dẫn thao tác"
        accessibilityState={{ checked: !!enabled, disabled: saving || enabled === null }}
        disabled={saving || enabled === null}
        onPress={() => toggle(!enabled)}
        style={{ minHeight: captureUI.touch, flexDirection: 'row', gap: space.s, alignItems: 'center' }}
      >
        <Text style={{ flex: 1, color: K.text, fontSize: T.body }}>Hướng dẫn thao tác</Text>
        <View pointerEvents="none" aria-hidden>
          <Switch value={!!enabled} />
        </View>
      </Pressable>
      {failed && (
        <Text accessibilityRole="alert" style={{ color: K.amber }}>
          Không lưu được tùy chọn. Hãy thử lại.
        </Text>
      )}
    </>
  );
}

export function GuideOptions({ close }: { close: () => void }) {
  const K = useInk();
  const control = useContext(Coach);
  if (!control) return null;
  return (
    <Disclosure title="Hướng dẫn" icon="help-circle-outline" testID="muc-huong-dan">
      <Toggle control={control} />
      {control.kind && (
        <Pressable
          accessibilityRole="button"
          testID="xem-lai-thao-tac"
          style={{ minHeight: captureUI.touch, justifyContent: 'center' }}
          onPress={() => {
            close();
            control.replay();
          }}
        >
          <Text style={{ fontSize: T.body, fontWeight: '700', color: K.primary }}>Xem lại hướng dẫn</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        testID="huong-dan-tu-dau"
        style={{ minHeight: captureUI.touch, justifyContent: 'center' }}
        onPress={() => {
          close();
          control.replay(true);
        }}
      >
        <Text style={{ fontSize: T.body, fontWeight: '700', color: K.primary }}>Xem từ đầu</Text>
      </Pressable>
    </Disclosure>
  );
}

// Only the illustration receives animation data. The full-screen Modal absorbs touches.
// The underlying editor stays mounted.
const tour: Gesture[] = [
  'capture',
  'fit',
  'set',
  'corner',
  'target',
  'outline',
  'free',
  'verify',
  'pick',
  'tissue',
  'review',
];
type Demo = Gesture | 'tour';

function Overlay({ demo, control, close }: { demo: Demo; control: Control; close: () => void }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const overview = demo === 'tour';
  const kind = overview ? tour[index] : demo;
  const motion = useMotion();
  const [run, setRun] = useState(0);
  const top = insets.top + 8;
  const bottom = insets.bottom + 8;
  const maxHeight = Math.min(height - top - bottom, height * 0.85);
  // Buồng chụp dùng hệ số chữ 1; hộp này dùng cùng cỡ chữ với mọi hộp thông báo khác.
  return (
    <FontScaleContext value={APP_SCALE}>
      <CompactTextContext value={false}>
        <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
          <View
            testID="lop-huong-dan"
            accessibilityViewIsModal
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: Math.max(top, bottom),
              paddingHorizontal: space.l,
            }}
          >
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.78)' }]} />
            <View
              testID="hop-minh-hoa"
              style={{
                width: '100%',
                maxWidth: 480,
                maxHeight: overview ? height - top - bottom : maxHeight,
                backgroundColor: stage.surfaceHi,
                borderRadius: radius.card,
                paddingHorizontal: space.l,
                paddingVertical: space.l,
              }}
            >
              <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space.s }}>
                <Text accessibilityRole="header" style={{ ...boxText.title, color: stage.text }}>
                  {overview ? `Hướng dẫn · ${index + 1}/${tour.length}` : 'Minh họa thao tác'}
                </Text>
                <Player key={kind + run} kind={kind} dark />
                <Text accessibilityLiveRegion="polite" style={{ ...boxText.body, color: stage.text }}>
                  {captions[kind]}
                </Text>
                {overview ? (
                  <View style={{ flexDirection: 'row', gap: space.s }}>
                    {([-1, 1] as const).map((delta) => {
                      const disabled = !tour[index + delta];
                      return (
                        <Pressable
                          key={delta}
                          accessibilityRole="button"
                          disabled={disabled}
                          accessibilityState={{ disabled }}
                          onPress={() => setIndex(index + delta)}
                          style={{
                            flex: 1,
                            minHeight: captureUI.touch,
                            justifyContent: 'center',
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ fontSize: T.body, color: disabled ? stage.textSoft : stage.accent }}>
                            {delta < 0 ? 'Trước' : 'Tiếp'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <SurfaceContext value="stage">
                    <Toggle control={control} />
                  </SurfaceContext>
                )}
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: space.s, marginTop: space.m }}>
                {motion && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setRun((n) => n + 1)}
                    style={{ flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: captureUI.touch }}
                  >
                    <Text style={{ color: stage.accent, fontSize: T.body, fontWeight: '600' }}>Xem lại</Text>
                  </Pressable>
                )}
                <Pressable
                  testID="dong-huong-dan-thao-tac"
                  accessibilityRole="button"
                  onPress={close}
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    alignItems: 'center',
                    backgroundColor: stage.accent,
                    borderRadius: radius.m,
                    minHeight: captureUI.touch,
                  }}
                >
                  <Text style={{ color: stage.bg, fontWeight: primaryActionWeight.doctor, fontSize: T.body }}>
                    Đã hiểu
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </CompactTextContext>
    </FontScaleContext>
  );
}

export function Spotlight({
  children,
  fallback,
  paused,
  menu,
  automatic,
}: {
  children: ReactNode;
  fallback?: Gesture;
  paused: boolean;
  menu: boolean;
  automatic: boolean;
}) {
  const [tool, setTool] = useState<Gesture>();
  const [focused, setFocused] = useState(false);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [visible, show] = useState<Demo>();
  const [requested, request] = useState<Demo>();
  const seen = useRef(new Set<string>());
  const writing = useRef(false);
  const kind = tool ?? fallback;
  const seenKey = kind;
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setFocused(true);
      Promise.all([captureGuidance.read(), captureGuidance.readSeen()])
        .then(([value, kinds]) => {
          if (!active) return;
          kinds.forEach((k) => seen.current.add(k));
          setEnabled(value);
          setFailed(false);
        })
        .catch(() => {
          if (active) {
            setEnabled(false);
            setFailed(true);
          }
        });
      return () => {
        active = false;
        setFocused(false);
        show(undefined);
      };
    }, []),
  );
  const toggle = async (next: boolean) => {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    try {
      await captureGuidance.write(next);
      setFailed(false);
      setEnabled(next);
      if (next) seen.current.clear();
      if (visible && visible !== 'tour') seen.current.add(visible);
      if (next) await captureGuidance.writeSeen([...seen.current]);
    } catch {
      setFailed(true);
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };
  useEffect(() => {
    if (!focused || menu || visible) return;
    if (requested === 'tour') {
      const timer = setTimeout(() => {
        request(undefined);
        show('tour');
      }, 350);
      return () => clearTimeout(timer);
    }
    if (paused || !kind || !seenKey) return;
    if (!requested && (!enabled || !automatic || guideSeen(seen.current, seenKey))) return;
    const timer = setTimeout(
      () => {
        seen.current.add(seenKey);
        request(undefined);
        show(requested ?? kind);
      },
      requested ? 350 : 180,
    );
    return () => clearTimeout(timer);
  }, [kind, seenKey, focused, enabled, automatic, menu, paused, requested, visible]);
  // Mỗi việc (khoanh viền, gán vùng mô…) chỉ tự hiện một lần trên máy. Bật lại công tắc thì hiện lại từ đầu.
  const close = () => {
    if (visible && visible !== 'tour') captureGuidance.writeSeen([...seen.current]).catch(() => undefined);
    show(undefined);
  };
  const control = {
    saving,
    tool: setTool,
    replay: (fromStart = false) => request(fromStart ? 'tour' : kind),
    enabled,
    toggle,
    failed,
    kind: paused ? undefined : kind,
  };
  return (
    <Coach.Provider value={control}>
      {children}
      {focused && visible && <Overlay demo={visible} control={control} close={close} />}
    </Coach.Provider>
  );
}
