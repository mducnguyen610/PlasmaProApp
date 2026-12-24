import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontScaleContext, Text } from '@/components/Text';
import { boxText } from '@/components/ui';
import { captureGuidance, captureLayout, type CaptureLayout } from '@/lib/store';
import { Motion, Placement } from './ShotGuide';
import { shotInstruction } from '@/lib/capture/protocol';
import { captureUI, space, APP_SCALE, primaryActionWeight, radius, stage, T } from '@/theme';
import { captions, Player, type Gesture, useMotion } from './GestureGuide';

type Control = {
  tool: (kind?: Gesture) => void;
  replay: (fromStart?: boolean) => void;
  kind?: Gesture;
  enabled: boolean | null;
  toggle: (next: boolean) => void;
  failed: boolean;
  layout: CaptureLayout;
  change: (next: CaptureLayout) => void;
  sections: boolean;
  saving: boolean;
};
const Coach = createContext<Control | null>(null);
export function useExpertCapture() {
  return useContext(Coach)?.layout.expert ?? false;
}

export function ShutterRow({ shutter, mode, timer }: { shutter: ReactNode; mode: ReactNode; timer: ReactNode }) {
  const hand = useContext(Coach)?.layout.hand ?? 'center';
  const button = <View testID="shutter-slot" style={{width:captureUI.shutter,height:captureUI.shutter}}>{shutter}</View>;
  return <View style={{flexDirection:'row', alignItems:'center',width:'100%', gap:space.s}}>
    {hand==='left' && button}
    <View style={{flex:1,alignItems:'center'}}>{hand==='left' ? timer : mode}</View>
    {hand==='center' && button}
    <View style={{flex:1,alignItems:'center'}}>{hand==='left' ? mode : timer}</View>
    {hand==='right' && button}
  </View>;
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
  const { enabled, toggle, failed, saving } = control;
  return <>
    <Pressable accessibilityRole="switch" aria-checked={!!enabled} accessibilityLabel="Hướng dẫn thao tác"
      accessibilityState={{ checked: !!enabled, disabled: saving || enabled === null }}
      disabled={saving || enabled === null} onPress={() => toggle(!enabled)}
      style={{ minHeight: captureUI.touch, flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
      <Text style={{ flex: 1, color: stage.text, fontSize: T.body }}>Hướng dẫn thao tác</Text>
      <View pointerEvents="none" aria-hidden><Switch value={!!enabled} /></View>
    </Pressable>
    {failed && <Text accessibilityRole="alert" style={{ color: stage.amber }}>Không lưu được tùy chọn. Hãy thử lại.</Text>}
  </>;
}

export function GuideOptions({ close, camera }: { close: () => void; camera?: boolean }) {
  const control = useContext(Coach);
  if (!control) return null;
  const { layout, change, saving } = control;
  const disabled = saving || control.enabled === null;
  return <View style={captureUI.card}>
    {(camera || layout.expert) && <>
      <Text style={{color:stage.text,fontWeight:'700'}}>Vị trí nút chụp</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Vị trí nút chụp" style={{flexDirection:'row',gap:space.s}}>
        {(['left','center','right'] as const).map((hand,i)=>{
          const selected = layout.hand === hand;
          return <Pressable key={hand} testID={'nut-chup-'+hand} accessibilityRole="radio"
            accessibilityState={{checked:selected,disabled}} aria-checked={selected} disabled={disabled}
            onPress={()=>change({...layout,hand})}
            style={[captureUI.action,{flex:1,borderRadius:radius.m,backgroundColor:selected?stage.accent:stage.surface}]}>
            <Text style={[captureUI.label,{color:selected?stage.bg:stage.text}]}>{['Trái','Giữa','Phải'][i]}</Text>
          </Pressable>;
        })}
      </View>
      <Pressable testID="chup-thu-gon" accessibilityLabel="Giao diện thu gọn" accessibilityRole="switch"
        accessibilityState={{checked:layout.expert,disabled}} aria-checked={layout.expert} disabled={disabled}
        onPress={()=>change({...layout,expert:!layout.expert})}
        style={{minHeight:captureUI.touch,flexDirection:'row',alignItems:'center',gap:space.s}}>
        <Text style={{flex:1,color:stage.text}}>Giao diện thu gọn</Text>
        <View pointerEvents="none" aria-hidden><Switch value={layout.expert}/></View>
      </Pressable>
      <Text style={{color:stage.textSoft,fontSize:T.small}}>Ẩn minh họa tự động. Mở “Chi tiết” hoặc “Ảnh trước” để xem hình. Tùy chọn lưu trên máy này.</Text>
    </>}
    {!layout.expert && <Toggle control={control} />}
    {layout.expert && control.failed && <Text accessibilityRole="alert" style={{color:stage.amber}}>Không lưu được tùy chọn. Hãy thử lại.</Text>}
    {control.kind && <Pressable accessibilityRole="button" testID="xem-lai-thao-tac"
      style={{ minHeight: captureUI.touch, justifyContent: 'center' }} onPress={() => { close(); control.replay(); }}>
      <Text style={{ fontSize: T.body, fontWeight: '700', color: stage.accent }}>Xem lại hướng dẫn</Text>
    </Pressable>}
    <Pressable accessibilityRole="button" testID="huong-dan-tu-dau" style={{ minHeight: captureUI.touch, justifyContent: 'center' }}
      onPress={() => { close(); control.replay(true); }}>
      <Text style={{ fontSize: T.body, fontWeight: '700', color: stage.accent }}>Xem từ đầu</Text>
    </Pressable>
  </View>;
}

// Only the illustration receives animation data. The full-screen Modal absorbs touches.
// The underlying editor stays mounted.
const tour: Gesture[] = ['capture', 'fit', 'set', 'corner', 'target', 'outline', 'free', 'verify', 'pick', 'tissue', 'review'];
type Demo = Gesture | 'tour';

function Practice({ split }: { split:boolean }) {
  const [step, setStep] = useState(0);
  const hint = shotInstruction(split?'sections':'standard',step);
  return <View testID="tap-chup" style={{gap:space.s}}>
    <Text style={{color:stage.textSoft,fontSize:T.small}}>Tập chụp · Không lưu ảnh</Text>
    {split ? <Placement split index={step}/> : <Motion split={false} index={step}/>}
    <Text accessibilityLiveRegion="polite" style={{color:stage.text,fontWeight:'700'}}>
      {split ? hint.title : `Ảnh ${step+1}/5 · ${hint.title}`}
    </Text>
    <Text style={{color:stage.text}}>{split
      ? (step===0 ? 'Lấy bờ đầu và ít nhất 2 tem.' : step===4 ? 'Giữ vùng chung và kiểm tra bờ cuối.' : 'Dịch máy theo vết thương. Giữ vùng tô sáng trong cả hai ảnh.')
      : (step===0 ? 'Giữ máy song song, lấy trọn bờ và 1–2 tem.' : 'Dịch cả máy đến vị trí màu vàng. Hướng ống kính về tâm vết thương.')}</Text>
    <Pressable testID="tap-anh-tiep" accessibilityRole="button" onPress={()=>setStep(i=>(i+1)%5)}
      style={[captureUI.action,{backgroundColor:stage.surface,borderRadius:radius.m}]}>
      <Text style={captureUI.label}>{step===4?'Tập lại':'Thử ảnh '+(step+2)}</Text>
    </Pressable>
  </View>;
}

function Overlay({ demo, control, close }: { demo: Demo; control: Control; close: () => void }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const overview = demo === 'tour';
  const kind = overview ? tour[index] : demo;
  const practice = demo === 'capture';
  const motion = useMotion();
  const [run, setRun] = useState(0);
  const top = insets.top + 8;
  const bottom = insets.bottom + 8;
  const maxHeight = Math.min(height-top-bottom, height*0.85);
  // Buồng chụp dùng hệ số chữ 1; hộp này dùng cùng cỡ chữ với mọi hộp thông báo khác.
  return <FontScaleContext value={APP_SCALE}><Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
    <View testID="lop-huong-dan" accessibilityViewIsModal
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: Math.max(top, bottom), paddingHorizontal: 20 }}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.78)' }]} />
      <View testID="hop-minh-hoa" style={{ width: '100%', maxWidth: 480, maxHeight: overview ? height-top-bottom : maxHeight, backgroundColor: stage.surfaceHi, borderRadius: radius.card, paddingHorizontal: 20, paddingVertical: space.l }}>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space.s }}>
          <Text accessibilityRole="header" style={{ ...boxText.title, color: stage.text }}>{overview ? `Hướng dẫn · ${index+1}/${tour.length}` : 'Minh họa thao tác'}</Text>
          {practice ? <Practice split={control.sections}/> : <>
          <Player key={kind + run} kind={kind} dark />
          <Text accessibilityLiveRegion="polite" style={{ ...boxText.body, color: stage.text }}>{captions[kind]}</Text></>}
          {overview ? <View style={{ flexDirection: 'row', gap: space.s }}>
            {([-1,1] as const).map(delta => {
              const disabled = !tour[index + delta];
              return <Pressable key={delta} accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
                onPress={() => setIndex(index + delta)} style={{ flex: 1, minHeight: captureUI.touch, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontSize: T.body, color: disabled ? stage.textSoft : stage.accent }}>{delta < 0 ? 'Trước' : 'Tiếp'}</Text>
              </Pressable>;
            })}
          </View> : !practice && !control.layout.expert && <Toggle control={control} />}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: space.s, marginTop: space.m }}>
          {motion && !practice && <Pressable accessibilityRole="button" onPress={() => setRun(n => n+1)}
            style={{ flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: captureUI.touch }}>
            <Text style={{ color: stage.accent, fontSize: T.body, fontWeight: '600' }}>Xem lại</Text>
          </Pressable>}
          <Pressable testID="dong-huong-dan-thao-tac" accessibilityRole="button" onPress={close}
            style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: stage.accent, borderRadius: radius.m, minHeight: captureUI.touch }}>
            <Text style={{ color: stage.bg, fontWeight: primaryActionWeight.doctor, fontSize: T.body }}>Đã hiểu</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </Modal></FontScaleContext>;
}

export function Spotlight({ children, fallback, paused, menu, automatic, sections=false }: {
  sections?: boolean;
  children: ReactNode; fallback?: Gesture; paused: boolean; menu: boolean; automatic: boolean;
}) {
  const [tool, setTool] = useState<Gesture>();
  const [focused, setFocused] = useState(false);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [layout, setLayout] = useState<CaptureLayout>({expert:false,hand:'center'});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [visible, show] = useState<Demo>();
  const [requested, request] = useState<Demo>();
  const seen = useRef(new Set<string>());
  const writing = useRef(false);
  const kind = tool ?? fallback;
  const seenKey = kind === 'capture' && sections ? 'capture-sections' : kind;
  const change = async (next: CaptureLayout) => {
    if (writing.current) return;
    writing.current=true;
    setSaving(true);
    try {
      await captureLayout.write(next);
      setLayout(next);
      setFailed(false);
    } catch { setFailed(true); }
    finally { writing.current=false; setSaving(false); }
  };
  useFocusEffect(useCallback(() => {
    let active = true;
    setFocused(true);
    Promise.all([captureGuidance.read(), captureGuidance.readSeen(), captureLayout.read()]).then(([value, kinds, prefs]) => {
      if (!active) return;
      kinds.forEach(k => seen.current.add(k));
      setLayout(prefs); setEnabled(value); setFailed(false);
    }).catch(() => { if (active) { setEnabled(false); setFailed(true); } });
    return () => { active = false; setFocused(false); show(undefined); };
  }, []));
  const toggle = async (next: boolean) => {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    try {
      await captureGuidance.write(next);
      setFailed(false);
      setEnabled(next);
      if (next) seen.current.clear();
      if (visible && visible !== 'tour') seen.current.add(visible==='capture' && sections ? 'capture-sections' : visible);
      if (next) await captureGuidance.writeSeen([...seen.current]);
    } catch { setFailed(true); }
    finally { writing.current = false; setSaving(false); }
  };
  useEffect(() => {
    if (!focused || menu || visible) return;
    if (requested === 'tour') {
      const timer = setTimeout(() => { request(undefined); show('tour'); }, 350);
      return () => clearTimeout(timer);
    }
    if (paused || !kind || !seenKey) return;
    if (!requested && (!enabled || layout.expert || !automatic || seen.current.has(seenKey))) return;
    const timer = setTimeout(() => {
      seen.current.add(seenKey);
      request(undefined);
      show(requested ?? kind);
    }, requested ? 350 : 180);
    return () => clearTimeout(timer);
  }, [kind, seenKey, layout.expert, focused, enabled, automatic, menu, paused, requested, visible]);
  // Mỗi thao tác chỉ tự hiện một lần trên máy. Bật lại công tắc thì hiện lại từ đầu.
  const close = () => {
    if (visible && visible !== 'tour') captureGuidance.writeSeen([...seen.current]).catch(() => undefined);
    show(undefined);
  };
  const control = { layout, change, saving, sections, tool: setTool, replay: (fromStart = false) => request(fromStart ? 'tour' : kind), enabled, toggle, failed, kind: paused ? undefined : kind };
  return <Coach.Provider value={control}>
    {children}
    {focused && visible && <Overlay demo={visible} control={control} close={close} />}
  </Coach.Provider>;
}
