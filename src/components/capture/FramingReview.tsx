import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { View, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import Svg, { G, Circle, Ellipse, Polygon, Rect, Text as NumberLabel } from 'react-native-svg';
import { BottomActionBar, Button, Muted, SectionTitle } from '@/components/ui';
import { ZoomSurface } from './PhotoSet';
import { stampCrop, type StampReading } from '@/lib/capture/colorGrid';
import { Text } from '@/components/Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { readColorStamps } from '@/lib/capture/readStamp';
import { fitSamples, STAMP_SRGB } from '@/lib/capture/stampColor';
import { CAPTURE_DISTANCE } from '@/lib/capture/ar';
import type { CaptureShot } from '@/lib/types';
import { distinct, quickFrame } from '@/lib/capture/protocol';
import type { Framing } from '@/lib/capture/types';
import type { Point } from '@/lib/photoMarks';
import { type Quad } from '@/lib/stampCalibration';
import { stage, radius, space, T } from '@/theme';

function ChartIcon() {
  return <>
    <Rect width={30} height={30} fill={stage.text}/>
    <Rect x={2} y={2} width={26} height={26} fill={stage.bg}/>
    {STAMP_SRGB.map((fill,j)=><Rect key={fill} x={2+9*(j%3)} y={2+9*Math.floor(j/3)} width={8} height={8} fill={fill}/>)}
  </>;
}

export function PreparePhoto({ start, first }: { first: boolean; start: (mode: Framing['mode']) => void }) {
  const [guide, setGuide] = useState(first);
  return <>
    <ScrollView contentContainerStyle={{gap:space.m,paddingBottom:space.m}}>
      <SectionTitle>Chọn cách chụp 5 ảnh</SectionTitle>
      <Muted>Dán tem ngoài bờ vết thương. Giữ rõ 9 ô màu và viền trắng.</Muted>
      <Button label={guide?'Thu gọn hướng dẫn':'Xem cách dán tem'} icon={guide?'chevron-up':'help-circle-outline'} variant="ghost" onPress={()=>setGuide(!guide)} />
      {guide && <>
      <Muted>Gợi ý {CAPTURE_DISTANCE}. Giữ trọn bốn góc, tránh bóng và lóa.</Muted>
      <View style={{gap:space.s}}>
        <View style={{flexDirection:'row',gap:space.xs}}>
          {['Đủ 4 góc','Bị che','Nghiêng','Lóa'].map((label,i) => <View key={label} style={{flex:1,alignItems:'center'}}>
            <Svg width={48} height={48} viewBox="0 0 48 48">
              <G transform={i===2?'translate(12 13) skewX(-18) scale(1 0.68)':'translate(9 9)'}><ChartIcon /></G>
              {i===1 && <Circle cx={39} cy={38} r={15} fill={stage.red}/>}
              {i===3 && <Ellipse cx={26} cy={23} rx={9} ry={19} fill={stage.text} opacity={0.92}/>}
            </Svg>
            <Ionicons name={i===0?'checkmark-circle':'close-circle'} size={18} color={i===0?stage.accent:stage.amber}/>
            <Text style={{color:stage.text,fontSize:T.small,textAlign:'center'}}>{label}</Text>
          </View>)}
        </View>

      </View>
      </>}
      {(['standard','sections'] as const).map(m => {
        const split = m === 'sections';
        const label = split ? 'Chụp từng phần' : 'Chụp toàn vết';
        return <View key={m} style={{gap:space.s,padding:space.m,borderRadius:radius.card,borderWidth:1,
          backgroundColor:stage.surface,borderColor:stage.border}}>
          <Pressable accessibilityRole="button" accessibilityLabel={label}
            style={{gap:space.s}} onPress={()=>start(m)}>
            <View style={{flexDirection:'row',alignItems:'center',gap:space.s}}>
              <Ionicons name="camera-outline" color={stage.accent} size={22}/>
              <Text style={{flex:1,color:stage.text,fontWeight:'700'}}>{label}</Text>
            </View>
            {guide && <Svg width="100%" height={82} viewBox="0 0 300 82">
              <Rect width={300} height={82} rx={10} fill={stage.surfaceHi}/>
              <Ellipse cx={150} cy={41} rx={split?133:59} ry={16} fill={stage.red} opacity={0.85}/>
              {split && [3,59,115,171,227].map((x,i)=><Rect key={i} x={x} y={3} width={70} height={76} rx={6} stroke={stage.accent} strokeWidth={2} fill="none"/>)}
              {(split?[10,66,122,178,234,290]:[78,222]).map((x,i)=>
                <G key={i} transform={`translate(${x-6} ${i%2?60:10}) scale(0.4)`}><ChartIcon /></G>)}
            </Svg>}
            <Muted>{split?'Không lấy trọn vết. Chụp 5 phần có vùng chung, mỗi ảnh rõ 2 tem.':'Lấy trọn bờ và 1–2 tem. Chụp chính diện rồi thêm 4 góc.'}</Muted>
          </Pressable>
        </View>;
      })}
    </ScrollView>

  </>;
}

const center = (q: Quad): Point => [0,1].map(i => q.reduce((a,p) => a+p[i],0)/4) as Point;

export function StampRetry({shot,mode,initial,accept,retake,position}: {
  shot: CaptureShot; mode: Framing['mode']; initial: StampReading[]; position:number;
  accept: (framing: Framing) => void; retake: () => void;
}) {
  const {uri,width,height} = shot;
  const [known,keep] = useState(() => mode==='sections' && initial.length===1 ? initial : []);
  const [reading,setReading] = useState(false);
  const [error,setError] = useState('');
  const active = useRef(true);
  const lock = useRef(false);
  const selection = useRef({scale:1,x:0,y:0});
  const win = useWindowDimensions();
  const side = Math.min(win.width-64,Math.max(158,win.height-420),360);
  useEffect(()=>{active.current=true;return ()=>{active.current=false;};},[]);
  const retry = async () => {
    if(lock.current) return;
    const region=stampCrop(width,height,side,selection.current);
    if(!region) {setError('Đưa trọn tem vào khung.');return;}
    lock.current=true; setReading(true); setError('');
    try {
      const found=await readColorStamps(uri,width,height,region);
      if (!active.current) return;
      const fresh=found.readings.filter(r=>known.every(k=>distinct(k.corners,r.corners)));
      if (!fresh.length) {
        setError(found.readings.length?'Đã nhận diện tem này. Chọn tem còn lại.':'Chưa tìm thấy tem. Chỉnh khung hoặc chụp lại.');
        return;
      }
      const readings=[...known,...fresh];
      if(mode==='sections' && readings.length===1) { keep(readings); return; }
      const frame=quickFrame(shot.capture,mode,readings.map(r=>r.corners));
      if(!frame) { setError('Chọn riêng một tem rõ đủ bốn góc hoặc chụp lại.');return; }
      accept({...frame,readings,color:fitSamples(readings)});
    } catch { if(active.current) setError('Không đọc được ảnh. Thử lại hoặc chụp lại.'); }
    finally { lock.current=false; if(active.current) setReading(false); }
  };
  return <ScrollView contentContainerStyle={{gap:space.s,paddingBottom:space.m}}>
    <SectionTitle>{`Ảnh ${position+1}/5 · ${known.length?'Đã tìm thấy 1/2 tem':'Chưa nhận diện đủ tem'}`}</SectionTitle>
    <Muted>{known.length?'Đưa tem còn lại vào khung.':'Đưa trọn một tem vào khung.'} Phóng ảnh rồi chạm vào tâm tem hoặc kéo ảnh.</Muted>
    <View style={{width:side,height:side+48,alignSelf:'center'}} pointerEvents={reading?'none':'auto'}>
      <ZoomSurface key={side} selectionRef={selection} testID="chon-vung-tem" controls>
        <Image draggable={false} pointerEvents="none" source={{uri}} contentFit="contain" style={{width:side,height:side}}/>
        {known.map((r,i)=>{
          const scale=side/Math.max(width,height);
          const points=r.corners.map(([x,y])=>[side/2+(x-.5)*width*scale,side/2+(y-.5)*height*scale].join(',')).join(' ');
          return <Svg key={i} pointerEvents="none" width={side} height={side} style={{position:'absolute'}}>
            <Polygon points={points} stroke={stage.accent} strokeWidth={2} fill="none"/>
          </Svg>;
        })}
      </ZoomSurface>
      <View pointerEvents="none" style={{position:'absolute',left:side/4,top:side/4,width:side/2,height:side/2,borderWidth:2,borderColor:stage.guide}}/>
    </View>
    {!!error && <Text accessibilityRole="alert" style={{color:stage.amber}}>{error}</Text>}
    <Button label={reading?'Đang tìm tem…':'Nhận diện lại'} disabled={reading} onPress={retry}/>
    <Button variant="secondary" label="Chụp lại" disabled={reading} onPress={retake}/>
  </ScrollView>;
}

export function FramingReview({uri,width,height,existing,accept,retake}: {
  uri:string; width:number; height:number; existing:Framing; accept:(framing:Framing)=>void; retake?:()=>void;
}) {
  return <>
    <ScrollView contentContainerStyle={{gap:space.s}}>
      <SectionTitle>Ảnh đại diện</SectionTitle>
      <StampView uri={uri} ratio={width/height} quads={existing.stamps} compact/>
      <Muted>Ứng dụng đã xác định vị trí tem. Nếu khung lệch, hãy chụp lại.</Muted>
      <View style={{flexDirection:'row',gap:space.s}}>
        {existing.stamps.map((q,i)=><View key={i} style={{flex:1}}>
          <StampView uri={uri} ratio={width/height} quads={existing.stamps} focus={q}/>
        </View>)}
      </View>
    </ScrollView>
    <BottomActionBar>
      {retake && <Button variant="secondary" label="Chụp lại" onPress={retake}/>}
      <Button label="Tiếp tục" onPress={()=>accept(existing)}/>
    </BottomActionBar>
  </>;
}

/** Dùng chung phép biến đổi cho ảnh và lớp khung, kể cả tem gần mép ảnh. */
function StampView({uri,ratio,quads,focus,compact}:{compact?:boolean;uri:string;ratio:number;quads:Quad[];focus?:Quad}){
  const { height: screenHeight } = useWindowDimensions();
  const [w,resize]=useState(0);
  const h=w/ratio;
  const [cx,cy]=focus?center(focus):[0.5,0.5];
  const z=focus?Math.max(1,Math.min(15,0.33/Math.max(...focus.flatMap(([x,y])=>[Math.abs(cx-x),Math.abs(cy-y)])))):1;
  const left=w*(.5-z*cx),top=h*(.5-z*cy);
  return <View onLayout={e=>resize(e.nativeEvent.layout.width)} style={{width:'100%',aspectRatio:ratio,alignSelf:'center',
    maxWidth: focus ? 180 : compact ? Math.min(206, Math.max(116, screenHeight - 545)) : Math.min(360, Math.max(180, screenHeight - 355)),borderRadius:radius.m,overflow:'hidden',backgroundColor:stage.surfaceHi}}>
    {w>0 && <>
      <Image source={{uri}} contentFit="fill" style={{position:'absolute',width:w*z,height:h*z,left,top}} />
      <Svg testID="khung-tem" pointerEvents="none" width={w} height={h} style={{position:'absolute',left:0,top:0}}>
        {quads.map((q,i)=>{
          const pts=q.map(([x,y])=>[left+x*w*z,top+y*h*z]);
          const line=pts.map(p=>p.join(',')).join(' ');
          const x=Math.min(w-13,Math.max(13,Math.max(...pts.map(p=>p[0])))),y=Math.max(13,Math.min(...pts.map(p=>p[1])));
          return <G key={i}>
            <Polygon points={line} stroke={stage.bg} strokeWidth={5} fill="none"/>
            <Polygon points={line} stroke={stage.guide} strokeWidth={3} fill="none"/>
            {focus ? pts.map(([px,py],j)=><Circle key={j} cx={px} cy={py} r={5} fill={stage.text} stroke={stage.bg}/>) : <>
              <Circle cx={x} cy={y} r={12} fill={stage.guide} stroke={stage.bg} />
              <NumberLabel x={x} y={y+5} fontSize={T.small} fontWeight="bold" textAnchor="middle" fill={stage.bg}>{i+1}</NumberLabel>
            </>}
          </G>;
        })}
      </Svg>
    </>}
  </View>;
}
