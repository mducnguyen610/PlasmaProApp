import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useInk } from '@/components/surface';
import { Text } from '@/components/Text';
import { Button, Muted, SectionTitle } from '@/components/ui';
import { radius, space, stage, T } from '@/theme';
import type { CaptureShot } from '@/lib/types';
import { CheckRow } from './CheckRow';
import { ShotPreview } from './PhotoSet';

type Part = Pick<CaptureShot, 'uri' | 'width' | 'height'>;

/** Xem ảnh nguyên gốc. Không ghép, cắt hoặc suy ra độ phủ từ vị trí tem. */
export function PartPair({ first, second, index }: { first: Part; second: Part; index: number }) {
  const K = useInk();
  const [zoom, setZoom] = useState<number | null>(null);
  return <View style={{flexDirection:'row', gap:space.s}}>
    {[first,second].map((shot,i) => <Pressable key={i} accessibilityRole="imagebutton" accessibilityLabel={`Phóng to phần ${index+i+1}`}
      onPress={()=>setZoom(i)} style={{flex:1,gap:space.xs}}>
      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
        <Text style={{color:K.text,fontWeight:'700'}}>Phần {index+i+1}</Text>
        <Ionicons name="expand-outline" size={20} color={K.primary} />
      </View>
      <Image source={{uri:shot.uri}} contentFit="contain" style={{width:'100%',aspectRatio:1,borderRadius:radius.m}} />
    </Pressable>)}
    {zoom !== null && <Modal visible onRequestClose={()=>setZoom(null)}>
      <SafeAreaView style={{flex:1,backgroundColor:stage.bg}}>
        <View style={{flex:1,padding:space.m}}>
          <SectionTitle>Phần {index+zoom+1}</SectionTitle>
          <ShotPreview key={zoom} photo={zoom === 0 ? first : second} title={`Phần ${index+zoom+1}`}
            onSwipe={step=>setZoom(Math.max(0,Math.min(1,zoom+step)))} />
          <Button variant="secondary" label="Đóng" icon="close" onPress={()=>setZoom(null)} />
        </View>
      </SafeAreaView>
    </Modal>}
  </View>;
}

export function CoverageReview({shots, checked, toggle, retake}: {checked:boolean[]; toggle:(pair:number)=>void; shots:CaptureShot[]; retake:(key:string)=>void}) {
  const K = useInk();
  const [pair, setPair] = useState(() => Math.max(0,checked.indexOf(false)));
  const touch = useRef(0);
  const change = (i:number) => setPair(Math.max(0,Math.min(i,shots.length-2)));
  return <View style={{gap:space.m,paddingBottom:space.m}}>
    <SectionTitle>Đã kiểm tra {checked.filter(Boolean).length}/{checked.length} cặp ảnh</SectionTitle>
    <View style={{flexDirection:'row',gap:space.xs}}>
      {shots.map((s,i)=><Pressable key={s.key} accessibilityRole="button" accessibilityLabel={`Xem cặp có phần ${i+1}`}
        onPress={()=>change(i)} style={{flex:1,borderRadius:radius.m,overflow:'hidden',borderWidth:2,
          borderColor:i===pair||i===pair+1?K.primary:K.border}}>
        <Image source={{uri:s.uri}} contentFit="contain" style={{width:'100%',aspectRatio:1}} />
        <Text style={{color:K.text,textAlign:'center',fontSize:T.small}}>{i+1}</Text>
      </Pressable>)}
    </View>
    <View style={{flexDirection:'row',alignItems:'center',gap:space.xs}}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cặp trước" disabled={pair===0} onPress={()=>change(pair-1)}
        style={{width:44,height:44,alignItems:'center',justifyContent:'center',opacity:pair===0?0.4:1}}>
        <Ionicons name="chevron-back" size={22} color={K.primary}/>
      </Pressable>
      {checked.map((done,i)=><Pressable key={i} accessibilityRole="button" accessibilityState={{selected:i===pair}}
        accessibilityLabel={`Cặp ${i+1}, ${done?'đã kiểm tra':'chưa kiểm tra'}`} onPress={()=>change(i)}
        style={{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:space.xs,
          backgroundColor: i===pair ? stage.accentSoft : stage.surface, borderRadius: radius.m}}>
        <Ionicons name={done?'checkmark-circle':'ellipse-outline'} size={18} color={done?stage.accent:stage.textSoft}/>
        <Text style={{color:stage.text,fontSize:T.small}}>{i+1}</Text>
      </Pressable>)}
      <Pressable accessibilityRole="button" accessibilityLabel="Cặp sau" disabled={pair===shots.length-2} onPress={()=>change(pair+1)}
        style={{width:44,height:44,alignItems:'center',justifyContent:'center',opacity:pair===shots.length-2?0.4:1}}>
        <Ionicons name="chevron-forward" size={22} color={K.primary}/>
      </Pressable>
    </View>
    <View onTouchStart={e=>{touch.current=e.nativeEvent.pageX;}}
      onTouchEnd={e=>{const dx=e.nativeEvent.pageX-touch.current;if(Math.abs(dx)>50)change(pair+(dx<0?1:-1));}}>
      <PartPair index={pair} first={shots[pair]} second={shots[pair+1]} />
    </View>
    <CheckRow on={checked[pair]} label={`Phần ${pair+1} và ${pair+2} có vùng chung`} onPress={()=>toggle(pair)} />
    <View style={{flexDirection:'row',gap:space.s}}>
      {[pair,pair+1].map(i=><Button key={i} style={{flex:1}} variant="secondary" label={`Chụp lại phần ${i+1}`} onPress={()=>retake(shots[i].key)} />)}
    </View>
    <Muted>Chạm để phóng to. Đối chiếu bờ vết thương và tem của từng cặp ảnh trước khi xác nhận.</Muted>
  </View>;
}
