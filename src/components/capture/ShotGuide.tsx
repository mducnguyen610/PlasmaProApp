import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect, Text as Label } from 'react-native-svg';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { CAPTURE_DISTANCE } from '@/lib/capture/ar';
import { STAMP_SRGB } from '@/lib/capture/stampColor';
import { shotInstruction } from '@/lib/capture/protocol';
import { C, space, stage as ink, T } from '@/theme';

export function ChartIcon() {
  return <>
    <Rect width={30} height={30} fill={ink.text}/>
    <Rect x={2} y={2} width={26} height={26} fill={ink.bg}/>
    {STAMP_SRGB.map((fill,j)=><Rect key={j} x={2+9*(j%3)} y={2+9*Math.floor(j/3)} width={8} height={8} fill={fill}/>)}
  </>;
}

// Six marks illustrate one possible layout. Each square includes two complete marks.
export function Placement({ split, index, small=false }: { split: boolean; index: number; small?:boolean }) {
  return <Svg width="100%" height={small?62:116} viewBox="0 0 300 116">
    <Rect width={300} height={116} rx={12} fill={ink.surface}/>
    <Rect x={4} y={26} width={292} height={84} rx={32} fill={ink.amberSoft}/>
    <Ellipse cx={150} cy={68} rx={split?126:51} ry={split?15:22} fill={ink.red}/>
    {split && index>0 && <Rect x={8+index*52} y={30} width={24} height={76} fill={ink.marker} opacity={0.32}/>}
    {(split?[20,72,124,176,228,280]:[78]).map((x,i)=>
      <G key={x} transform={`translate(${x-9} ${i%2?85:33}) scale(0.6)`}><ChartIcon/></G>)}
    {split ? [0,1,2,3,4].map(i=><G key={i}>
      <Label x={46+i*52} y={20} fontSize={16} fontWeight="bold" textAnchor="middle" fill={i===index?ink.guide:ink.text}>{i+1}</Label>
      <Rect x={8+i*52} y={30} width={76} height={76} rx={5} fill="none" stroke={ink.textSoft} strokeDasharray="4 4"/>
    </G>) : <Rect x={48} y={10} width={204} height={100} rx={8} fill="none" stroke={ink.guide} strokeWidth={2}/>}
    {split && <Rect x={8+index*52} y={30} width={76} height={76} rx={5} fill="none" stroke={ink.guide} strokeWidth={3}/>}
  </Svg>;
}

export function Grip({ tilt, split=false, compact=false }: { tilt: boolean; split?:boolean; compact?:boolean }) {
  return <Svg width="100%" height={compact?82:128} viewBox="0 0 300 128">
    <Rect width={300} height={128} rx={12} fill={ink.surface}/>
    <Rect x={52} y={10} width={62} height={108} rx={10} fill={ink.bg} stroke={ink.textSoft} strokeWidth={2}/>
    <Rect x={57} y={17} width={52} height={90} rx={6} fill={ink.amberSoft}/>
    <Ellipse cx={83} cy={60} rx={14} ry={21} fill={ink.red}/>
    <G transform="translate(62 23) scale(.4)"><ChartIcon/></G>
    {split && <G transform="translate(92 75) scale(.4)"><ChartIcon/></G>}
    <Circle cx={83} cy={96} r={7} fill={ink.text}/>
    {[false,true].map(right=><G key={String(right)} transform={right?'translate(166 0) scale(-1 1)':'translate(0 0)'}>
      <Path d="M10 105 L24 85 Q19 61 28 49 L43 32 Q51 27 51 37 L49 64 L57 49 Q64 42 66 51 L58 78 Q58 90 44 99 L36 118 Z" fill={ink.accent} stroke={ink.bg} strokeWidth={2}/>
    </G>)}
    <Path d="M166 102 H290" stroke={ink.amber} strokeWidth={9} strokeLinecap="round"/>
    <Ellipse cx={228} cy={99} rx={24} ry={6} fill={ink.red}/>
    <G transform={tilt?'rotate(-25 228 99)':'rotate(0 228 99)'}>
      <Path d="M228 30 V96" stroke={ink.marker} strokeWidth={2} strokeDasharray="5 4"/>
      <Rect x={196} y={17} width={68} height={11} rx={5} fill={ink.text}/>
      <Circle cx={228} cy={29} r={4} fill={ink.marker}/>
      {!tilt && <Path d="M229 83 H241 V96" fill="none" stroke={ink.text}/>}
    </G>
  </Svg>;
}

export function Motion({ split, index, compact=false }: { split: boolean; index: number; compact?:boolean }) {
  const positions = split ? [38,94,150,206,262].map(x=>[x,56]) : [[150,65],[54,65],[246,65],[150,19],[150,111]];
  return <Svg width="100%" height={compact?80:130} viewBox="0 0 300 130">
    <Rect width={300} height={130} rx={12} fill={ink.surface}/>
    {split ? <>
      <Ellipse cx={150} cy={102} rx={134} ry={14} fill={ink.red}/>
      <Path d="M34 20 H267 L258 12 M267 20 L258 28" stroke={ink.marker} strokeWidth={3} fill="none"/>
    </> : <>
      <Ellipse cx={150} cy={65} rx={58} ry={27} fill={ink.red}/>
      <Path d="M130 65 H75 L83 57 M75 65 L83 73 M170 65 H225 L217 57 M225 65 L217 73 M150 47 V38 L145 43 M150 38 L155 43 M150 83 V92 L145 87 M150 92 L155 87"
        fill="none" stroke={ink.text} strokeWidth={2}/>
    </>}
    {positions.map(([x,y],i)=><G key={i}>
      {split && <Path d={`M${x} 75 V102`} stroke={ink.accent} strokeDasharray="3 3"/>}
      <Rect x={x-13} y={y-17} width={26} height={34} rx={5} fill={i===index?ink.guide:ink.surfaceHi} stroke={ink.textSoft}/>
      <Label x={x} y={y+6} fontSize={17} textAnchor="middle" fontWeight="bold" fill={i===index?ink.bg:ink.text}>{i+1}</Label>
    </G>)}
  </Svg>;
}

// Nhìn từ trên xuống. Điện thoại ở phía cần dịch, tia ngắm luôn hướng về tâm.
export function AngleCue({ index }: { index: number }) {
  const [x,y] = [[36,24],[10,24],[62,24],[36,10],[36,38]][index] ?? [36,24];
  return <Svg width={100} height={64} viewBox="0 0 72 48">
    <Ellipse cx={36} cy={24} rx={11} ry={7} fill={ink.red}/>
    <Path d={`M${x} ${y} L36 24`} stroke={ink.guide} strokeWidth={3}/>
    <Rect x={x-6} y={y-9} width={12} height={18} rx={3} stroke={ink.text} fill={ink.surfaceHi}/>
    <Circle cx={x} cy={y-4} r={2} fill={ink.guide}/>
  </Svg>;
}

export function ShotGuide({ split, current }: { split: boolean; current?: number }) {
  const [open,setOpen] = useState(false);
  const [step,setStep] = useState(0);
  const preview = current === undefined;
  const label = split ? 'Xem cách chụp từng phần' : 'Xem cách chụp toàn vết';
  const hint = shotInstruction(split?'sections':'standard',step);
  const copy = { color:C.text, fontSize:T.body };
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={()=>{setStep(current ?? 0); setOpen(true);}}
      style={{minHeight:48,minWidth:48,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:space.xs}}>
      <Ionicons name="images-outline" color={ink.accent} size={22}/>
      <Text style={{color:ink.accent,fontSize:T.small,flexShrink:1}}>{preview?label:'Xem hình'}</Text>
    </Pressable>
    {open && <Sheet visible title={split?'Chụp từng phần':'Chụp toàn vết'} onClose={()=>setOpen(false)}>
      <View style={{flexDirection:'row',justifyContent:'space-between',flexWrap:'wrap'}}>
        {[0,1,2,3,4].map(i=><Pressable key={i} accessibilityRole="button" accessibilityState={{selected:step===i}}
          accessibilityLabel={`Xem hướng dẫn ảnh ${i+1}`} onPress={()=>setStep(i)}
          style={{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:step===i?C.primary:C.primarySoft}}>
          <Text style={{color:step===i?ink.text:C.primary,fontWeight:'700'}}>{i+1}</Text>
        </Pressable>)}
      </View>
      <Motion split={split} index={step}/>
      <Text accessibilityLiveRegion="polite" style={[copy,{fontWeight:'700'}]}>{hint.title} · {hint.detail}</Text>
      <Text style={copy}>{split?'Dịch máy dọc theo vết thương. Hình minh họa từ trái sang phải. Từ ảnh 2, dùng “Đổi cạnh” để căn dải ảnh trước theo hướng di chuyển.':'Nhìn từ trên xuống. Di chuyển máy theo gợi ý từ vị trí chính diện. Hướng ống kính về tâm và giữ trọn bờ ở mỗi góc.'}</Text>
      <Grip split={split} tilt={!split && step>0}/>
      <Text style={copy}>Cầm hai tay, giữ chắc hai cạnh máy. {!split && step>0?'Nghiêng nhẹ về tâm vết thương. Hình bên phải là góc nhìn ngang.':'Giữ máy song song với vùng chụp.'} Khoảng cách gợi ý {CAPTURE_DISTANCE}.</Text>
      <Placement split={split} index={step}/>
      <Text style={copy}>Dán tem ngoài bờ. {split?'Bố trí tem dọc theo vết thương để mỗi khung có ít nhất 2 tem riêng biệt. Khung vàng là phần đang xem.':'Dùng đúng 1 tem cho cả 5 góc.'} Lấy đủ 4 góc và 9 ô màu của từng tem. Tránh lóa.</Text>
      {split && step>0 && <Text style={copy}>Dải xanh là vùng chung với ảnh trước. Giữ cùng một chi tiết của vết thương trong cả hai ảnh.</Text>}
    </Sheet>}
  </>;
}
