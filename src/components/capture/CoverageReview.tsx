import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useInk } from '@/components/surface';
import { Text } from '@/components/Text';
import { Button, Field, Muted, SectionTitle } from '@/components/ui';
import { radius, space, stage } from '@/theme';
import type { CaptureSetDraft, CaptureShot } from '@/lib/types';
import { CheckRow } from './CheckRow';
import { ColorReview } from './ColorReview';
import { ShotPreview } from './PhotoSet';

type Part = Pick<CaptureShot, 'uri' | 'width' | 'height'> & Partial<Pick<CaptureShot,'capture'>>;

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
          <ColorReview key={"color"+zoom} uri={zoom===0?first.uri:second.uri} color={(zoom===0?first:second).capture?.framing?.color} />
          <Button variant="secondary" label="Đóng" icon="close" onPress={()=>setZoom(null)} />
        </View>
      </SafeAreaView>
    </Modal>}
  </View>;
}

export type Coverage = NonNullable<CaptureSetDraft['coverage']>;

export function CoverageReview({shots, value, change, retake, warnings}: {
  shots: CaptureShot[]; warnings: string[]; value?: Coverage; change:(value?:Coverage)=>void; retake:(key:string)=>void;
}) {
  const K = useInk();
  const [pair, setPair] = useState<number|null>(null);
  const captureIds = shots.map(s=>s.capture.captureId);
  return <View style={{gap:space.s}}>
    <Muted>Kiểm tra bờ đầu, bờ cuối và vùng chung. Chạm ảnh để xem hai phần liền kề.</Muted>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:space.s}}>
      {shots.map((shot,i)=><Pressable key={shot.key} accessibilityRole="button" accessibilityLabel={`Xem phần ${i+1}`} accessibilityHint={warnings[i]}
        onPress={()=>setPair(Math.min(i,shots.length-2))} style={{width:'30%',gap:space.xs}}>
        <Image source={{uri:shot.uri}} contentFit="contain" style={{width:'100%',aspectRatio:1,borderRadius:radius.m}} />
        <Text style={{color:K.text,textAlign:'center',fontWeight:'600'}}>Phần {i+1}</Text>
        {!!warnings[i] && <Text testID={'canh-bao-anh-'+(i+1)} style={{color:K.amber,textAlign:'center'}}>{warnings[i]}</Text>}
      </Pressable>)}
    </View>
    {pair!==null && <>
      <PartPair index={pair} first={shots[pair]} second={shots[pair+1]} />
      <View style={{flexDirection:'row',gap:space.s}}>
        {[pair,pair+1].map(i=><Button key={i} style={{flex:1}} variant="secondary" label={`Chụp lại phần ${i+1}`} onPress={()=>retake(shots[i].key)} />)}
      </View>
      <Button variant="ghost" label="Thu gọn" onPress={()=>setPair(null)} />
    </>}
    <CheckRow on={value?.status==='full'} label="Đã phủ đủ toàn vết, các phần có vùng chung"
      onPress={()=>change(value?.status==='full'?undefined:{captureIds,status:'full',reason:''})} />
    <Button variant="ghost" label="Chưa phủ hết vết thương" onPress={()=>change({captureIds,status:'partial',reason:value?.reason??''})}/>
    {value?.status==='partial' && <>
      <Field label="Lý do chưa phủ đủ" placeholder="Ví dụ không thể xoay chân" value={value.reason}
        onChangeText={reason=>change({...value,reason})}/>
      <Muted>Bộ 5 ảnh sẽ được ghi rõ là chưa phủ đủ vết thương.</Muted>
    </>}
  </View>;
}
