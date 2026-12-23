import { Image } from 'expo-image';
import { useState } from 'react';
import { View, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import Svg, { G, Circle, Ellipse, Polygon, Rect, Text as NumberLabel } from 'react-native-svg';
import { BottomActionBar, Button, Muted, SectionTitle } from '@/components/ui';
import { ManualStampEditor } from './ManualStampEditor';
import { Text } from '@/components/Text';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CAPTURE_DISTANCE } from '@/lib/capture/ar';
import { CheckRow } from './CheckRow';
import { PartPair } from './CoverageReview';
import type { CaptureShot } from '@/lib/types';
import { distinct, framingProblem, requiredStamps } from '@/lib/capture/protocol';
import type { Framing } from '@/lib/capture/types';
import type { Point } from '@/lib/photoMarks';
import { orderCorners, quadProblem, type Quad } from '@/lib/stampCalibration';
import { stage, radius, space, T } from '@/theme';

export function PreparePhoto({ start }: { start: (mode: Framing['mode']) => void }) {
  const [mode, select] = useState<Framing['mode']>();
  const parts = mode === 'sections';
  return <>
    <ScrollView contentContainerStyle={{gap:space.m,paddingBottom:space.m}}>
      <SectionTitle>Kiểm tra tem trước khi chụp</SectionTitle>
      <Muted>Giữ máy cách vết thương {CAPTURE_DISTANCE}. Dán tem quanh bờ, ngoài vùng cần đo.</Muted>
      <View style={{gap:space.s}}>
        <View style={{flexDirection:'row',gap:space.xs}}>
          {['Đủ 4 góc','Bị che','Nghiêng','Lóa'].map((label,i) => <View key={label} style={{flex:1,alignItems:'center'}}>
            <Svg width={48} height={48} viewBox="0 0 48 48">
              <Polygon points={i===2?'12,11 35,15 41,37 6,37':'8,8 40,8 40,40 8,40'} fill={stage.text} />
              <Rect x={17} y={17} width={14} height={14} fill={stage.bg}/>
              {i===1 && <Circle cx={39} cy={38} r={15} fill={stage.red}/>}
              {i===3 && <Ellipse cx={26} cy={23} rx={9} ry={19} fill={stage.text} opacity={0.92}/>}
            </Svg>
            <Ionicons name={i===0?'checkmark-circle':'close-circle'} size={18} color={i===0?stage.accent:stage.amber}/>
            <Text style={{color:stage.text,fontSize:T.small,textAlign:'center'}}>{label}</Text>
          </View>)}
        </View>
        {parts && <Muted>Đặt tem ở vùng chung để cả hai ảnh liền kề đều thấy tem. Mỗi ảnh phải thấy đủ hai tem riêng biệt.</Muted>}
      </View>
      <SectionTitle>Có chụp trọn vết thương trong một ảnh không?</SectionTitle>
      {(['standard','sections'] as const).map(m => {
        const split = m === 'sections', selected = !!mode && split === parts;
        const label = split ? 'Không, chụp từng phần' : 'Có, chụp toàn vết';
        return <View key={m} style={{gap:space.s,padding:space.m,borderRadius:radius.card,borderWidth:2,
          backgroundColor:selected?stage.accentSoft:stage.surface,borderColor:selected?stage.accent:stage.border}}>
          <Pressable accessibilityRole="button" accessibilityState={{selected}} accessibilityLabel={label}
            style={{gap:space.s}} onPress={()=>{if(!selected)select(m);}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:space.s}}>
              <Ionicons name={selected?'radio-button-on':'radio-button-off'} color={selected?stage.accent:stage.text} size={22}/>
              <Text style={{flex:1,color:stage.text,fontWeight:'700'}}>{label}</Text>
            </View>
            <Svg width="100%" height={82} viewBox="0 0 300 82">
              <Rect width={300} height={82} rx={10} fill={stage.surfaceHi}/>
              <Ellipse cx={150} cy={41} rx={split?133:59} ry={16} fill={stage.red} opacity={0.85}/>
              {split && [3,59,115,171,227].map((x,i)=><Rect key={i} x={x} y={3} width={70} height={76} rx={6} stroke={stage.accent} strokeWidth={2} fill="none"/>)}
              {(split?[10,66,122,178,234,290]:mode==='large'?[78,222]:[78]).map((x,i)=>
                <Rect key={i} x={x-5} y={i%2?61:11} width={10} height={10} fill={stage.text}/>)}
            </Svg>
            <Muted>{split?'Dán nhiều tem 15 × 15 mm. Chụp 5 phần chồng lấn, mỗi ảnh thấy ít nhất 2 tem.':'Chụp 5 góc. Dùng 1 tem 15 × 15 mm để đo hoặc 2 tem để đối chiếu.'}</Muted>
          </Pressable>
          {selected && !split && <View style={{flexDirection:'row',gap:space.s}}>
            {(['standard','large'] as const).map((kind,i)=><Button key={kind} label={`${i+1} tem`} variant={mode===kind?'secondary':'ghost'}
              icon={mode===kind?'radio-button-on':'radio-button-off'} style={{flex:1}} onPress={()=>select(kind)}/>)}
          </View>}
        </View>;
      })}
    </ScrollView>
    <Button label="Bắt đầu chụp" icon="camera-outline" disabled={!mode} onPress={()=>mode && start(mode)} />
  </>;
}

const center = (q: Quad): Point => [0,1].map(i => q.reduce((a,p) => a+p[i],0)/4) as Point;

export function FramingReview({ similarIndex = -1, uri, width, height, mode, candidates, detailed, accept, retake, adjacent, position = 0, replacing }: {
  adjacent?: {shot:CaptureShot; index:number}[]; similarIndex?: number; position?: number; replacing?: boolean;
  uri: string; width: number; height: number; mode: Framing['mode']; candidates: Quad[]; detailed?: boolean;
  accept: (framing: Framing, overlap?: boolean) => void; retake?: () => void;
}) {
  const count = requiredStamps(mode);
  const [quads,setQuads] = useState<Quad[]>(()=>candidates.slice(0,count).map(q=>orderCorners(q,width,height)));
  const [index, setIndex] = useState<number | null>(null);
  const [points,setPoints] = useState<Point[]>([]);
  const [overlap, setOverlap] = useState(false);
  const [side,setSide] = useState(0);
  const begin = (i: number, all = quads) => { setPoints(all[i] ?? []); setIndex(i); };
  if (index !== null) {
    const error = quadProblem(points,width,height) ??
      (quads.some((q,i) => i !== index && !distinct(q,points)) ? 'Đã chọn trùng tem. Hãy chọn tem khác.' : null);
    return <ScrollView key={index} contentContainerStyle={{gap:space.s}}>
      <SectionTitle>{index ? 'Tem 2 · Đối chiếu' : 'Tem 1 · Hiệu chuẩn'}</SectionTitle>
      <ManualStampEditor key={index} uri={uri} width={width} height={height} focus={quads[index] ? center(quads[index]) : undefined} corners={points} onCorners={setPoints} />
      {error && points.length === 4 && <Muted>{error}</Muted>}
      <Button label={'Xác nhận tem ' + (index+1)} disabled={!!error} onPress={() => {
        const next = quads.slice();
        next[index] = orderCorners(points,width,height);
        setQuads(next);
        if (next.length < count) begin(next.length,next);
        else setIndex(null);
      }} />
      <Button label="Về toàn ảnh" variant="ghost" onPress={() => setIndex(null)} />
    </ScrollView>;
  }
  const parts = mode === 'sections';
  const framing: Framing = { mode, whole: !parts, stamps: quads };
  const problem = framingProblem(framing,width,height);
  const neighbor=adjacent?.[side];
  const part={uri,width,height};
  const action=detailed?(count===2?'Xác nhận hai tem':'Xác nhận tem'):parts?'Dùng phần này':'Dùng ảnh này';
  return <>
    <ScrollView contentContainerStyle={{gap:space.m,paddingBottom:space.m}}>
      {replacing && <Muted>{`Chỉ thay ảnh ${position+1} khi xác nhận ảnh mới.`}</Muted>}
      {neighbor && parts && <>
        <SectionTitle>Hai phần có vùng chung?</SectionTitle>
        <PartPair first={neighbor.index<position?neighbor.shot:part} second={neighbor.index<position?part:neighbor.shot} index={Math.min(position,neighbor.index)} />
        {adjacent && adjacent.length>1 && <Button variant="secondary" label={side?'So với phần trước':'So với phần sau'} onPress={()=>setSide(side?0:1)}/>}
      </>}
      {neighbor && parts && !replacing && <CheckRow label={`Phần ${position} và ${position+1} có vùng chung`}
        on={overlap} onPress={() => setOverlap(!overlap)} />}
      {!neighbor && <SectionTitle>{detailed?'Ảnh đại diện':parts?`Phần ${position+1}/5`:`Ảnh ${position+1}/5`}</SectionTitle>}
      {similarIndex>=0 && <Text accessibilityRole="alert" testID="anh-tuong-tu" style={{color:stage.amber,fontWeight:'600'}}>
        {parts ? `Ảnh gần giống phần ${similarIndex+1}. Kiểm tra đã lấy thêm vùng mới.` : `Ảnh gần giống ảnh ${similarIndex+1}. Kiểm tra lại góc chụp.`}
      </Text>}
      <StampView uri={uri} ratio={width/height} quads={quads} compact={detailed || !!neighbor} />
      {problem ? <Text accessibilityRole="alert" style={{color:stage.amber}}>{problem}</Text> : <>
        <Muted>{detailed?'Kiểm tra bốn góc mỗi khung vàng trước khi xác nhận.':parts?'Kiểm tra hai tem và phần bờ vừa chụp.':'Kiểm tra toàn bộ bờ và khung vàng quanh từng tem.'}</Muted>
        {candidates.length>count && <Muted>Ảnh có nhiều vùng giống tem. Kiểm tra các tem được đánh số.</Muted>}
      </>}
      {!problem && <View style={{flexDirection:'row',gap:space.s}}>
        {quads.map((q,i)=><View key={i} style={{flex:1,gap:space.s}}>
          {detailed && <StampView uri={uri} ratio={width/height} quads={quads} focus={q} />}
          <Button label={`Chỉnh tem ${i+1}`} variant="secondary" onPress={()=>begin(i)} />
        </View>)}
      </View>}
    </ScrollView>
    <BottomActionBar>
      {retake && <Button variant="secondary" label="Chụp lại" onPress={retake}/>}
      {problem ? <Button label="Xác định tem thủ công" onPress={()=>begin(0)}/> :
        <Button label={action} onPress={()=>accept(framing, overlap)} />}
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
