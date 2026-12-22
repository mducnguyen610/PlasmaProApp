import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { Button, Muted, SectionTitle } from '@/components/ui';
import { radius, space, stage, T } from '@/theme';
import type { CaptureShot } from '@/lib/types';
import { ShotPreview } from './PhotoSet';

type Part = Pick<CaptureShot, 'uri' | 'width' | 'height'>;

/** Xem ảnh nguyên gốc. Không ghép, cắt hoặc suy ra độ phủ từ vị trí tem. */
export function PartPair({ first, second, index }: { first: Part; second: Part; index: number }) {
  const [zoom, setZoom] = useState<number | null>(null);
  return <View style={{flexDirection:'row', gap:space.s}}>
    {[first,second].map((shot,i) => <Pressable key={i} accessibilityRole="imagebutton" accessibilityLabel={`Phóng to phần ${index+i+1}`}
      onPress={()=>setZoom(i)} style={{flex:1,gap:space.xs}}>
      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
        <Text style={{color:stage.text,fontWeight:'700'}}>Phần {index+i+1}</Text>
        <Ionicons name="expand-outline" size={20} color={stage.accent} />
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

export function CoverageReview({shots, retake}: {shots:CaptureShot[]; retake:(key:string)=>void}) {
  const [pair, setPair] = useState(0);
  const touch = useRef(0);
  const change = (i:number) => setPair(Math.max(0,Math.min(i,shots.length-2)));
  return <ScrollView contentContainerStyle={{gap:space.m,paddingBottom:space.m}}>
    <SectionTitle>Đối chiếu các phần liền kề</SectionTitle>
    <View style={{flexDirection:'row',gap:space.xs}}>
      {shots.map((s,i)=><Pressable key={s.key} accessibilityRole="button" accessibilityLabel={`Xem cặp có phần ${i+1}`}
        onPress={()=>change(i)} style={{flex:1,borderRadius:radius.m,overflow:'hidden',borderWidth:2,
          borderColor:i===pair||i===pair+1?stage.accent:stage.surface}}>
        <Image source={{uri:s.uri}} contentFit="contain" style={{width:'100%',aspectRatio:1}} />
        <Text style={{color:stage.text,textAlign:'center',fontSize:T.small}}>{i+1}</Text>
      </Pressable>)}
    </View>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
      <Button variant="ghost" style={{flex:1}} label="Cặp trước" disabled={pair===0} onPress={()=>change(pair-1)} />
      <Text style={{color:stage.text,fontWeight:'700'}}>{pair+1}/{shots.length-1}</Text>
      <Button variant="ghost" style={{flex:1}} label="Cặp sau" disabled={pair===shots.length-2} onPress={()=>change(pair+1)} />
    </View>
    <View onTouchStart={e=>{touch.current=e.nativeEvent.pageX;}}
      onTouchEnd={e=>{const dx=e.nativeEvent.pageX-touch.current;if(Math.abs(dx)>50)change(pair+(dx<0?1:-1));}}>
      <PartPair index={pair} first={shots[pair]} second={shots[pair+1]} />
    </View>
    <View style={{flexDirection:'row',gap:space.s}}>
      {[pair,pair+1].map(i=><Button key={i} style={{flex:1}} variant="secondary" label={`Chụp lại phần ${i+1}`} onPress={()=>retake(shots[i].key)} />)}
    </View>
    <Muted>Chạm để phóng to. Đối chiếu bờ vết thương và tem của từng cặp ảnh trước khi xác nhận.</Muted>
  </ScrollView>;
}
