import Svg, { Circle, Ellipse, G, Path, Rect, Text as Label } from 'react-native-svg';
import { SHOT_ORDER } from '@/lib/capture/protocol';
import { STAMP_SRGB } from '@/lib/capture/stampColor';
import { stage as ink } from '@/theme';

export function ChartIcon() {
  return <>
    <Rect width={30} height={30} fill={ink.text}/>
    <Rect x={2} y={2} width={26} height={26} fill={ink.bg}/>
    {STAMP_SRGB.map((fill,j)=><Rect key={j} x={2+9*(j%3)} y={2+9*Math.floor(j/3)} width={8} height={8} fill={fill}/>)}
  </>;
}

// Six marks illustrate one possible layout. Each square includes two complete marks.
export function Placement({ kind, index, small=false }: { kind: 'standard'|'large'|'sections'|'planes'; index: number; small?:boolean }) {
  const split = kind==='sections', large = kind==='large';
  // Hai mặt gặp nhau ở cạnh giữa hình, mỗi mặt có một tem riêng.
  if (kind==='planes') return <Svg width="100%" height={small?62:116} viewBox="0 0 300 116">
    <Rect width={300} height={116} rx={12} fill={ink.surface}/>
    <Path d="M40 34 L150 14 V94 L40 110 Z" fill={ink.amberSoft}/>
    <Path d="M150 14 L260 34 V110 L150 94 Z" fill={ink.surfaceHi}/>
    <Path d="M150 36 Q104 40 102 62 Q104 84 150 78 Z" fill={ink.red}/>
    <Path d="M150 36 Q196 40 198 62 Q196 84 150 78 Z" fill={ink.red} opacity={0.75}/>
    <Path d="M150 14 V94" stroke={ink.text} strokeWidth={2} strokeDasharray="5 4"/>
    <G transform="matrix(.6 -.11 0 .7 62 58)"><ChartIcon/></G>
    <G transform="matrix(.6 .11 0 .7 218 54)"><ChartIcon/></G>
    <Label x={52} y={26} fontSize={16} fontWeight="bold" textAnchor="middle" fill={ink.guide}>1</Label>
    <Label x={248} y={26} fontSize={16} fontWeight="bold" textAnchor="middle" fill={ink.guide}>2</Label>
  </Svg>;
  return <Svg width="100%" height={small?62:116} viewBox="0 0 300 116">
    <Rect width={300} height={116} rx={12} fill={ink.surface}/>
    <Rect x={4} y={26} width={292} height={84} rx={32} fill={ink.amberSoft}/>
    <Ellipse cx={150} cy={68} rx={split?126:large?78:51} ry={split?15:22} fill={ink.red}/>
    {split && index>0 && <Rect x={8+index*52} y={30} width={24} height={76} fill={ink.marker} opacity={0.32}/>}
    {(split?[20,72,124,176,228,280]:large?[60,240]:[78]).map((x,i)=>
      <G key={x} transform={`translate(${x-9} ${large?59:i%2?85:33}) scale(0.6)`}><ChartIcon/></G>)}
    {split ? [0,1,2,3,4].map(i=><G key={i}>
      <Label x={46+i*52} y={20} fontSize={16} fontWeight="bold" textAnchor="middle" fill={i===index?ink.guide:ink.text}>{i+1}</Label>
      <Rect x={8+i*52} y={30} width={76} height={76} rx={5} fill="none" stroke={ink.textSoft} strokeDasharray="4 4"/>
    </G>) : <Rect x={large?36:48} y={10} width={large?228:204} height={100} rx={8} fill="none" stroke={ink.guide} strokeWidth={2}/>}
    {split && <Rect x={8+index*52} y={30} width={76} height={76} rx={5} fill="none" stroke={ink.guide} strokeWidth={3}/>}
  </Svg>;
}

export function Grip({ tilt, split=false, compact=false, height }: { tilt: boolean; split?:boolean; compact?:boolean; height?:number }) {
  return <Svg testID="hinh-cam-may" width="100%" height={height ?? (compact?82:128)} viewBox="0 0 300 128">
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
      <Label x={x} y={y+6} fontSize={17} textAnchor="middle" fontWeight="bold" fill={i===index?ink.bg:ink.text}>{split ? i+1 : SHOT_ORDER.findIndex(v=>v===i)+1}</Label>
    </G>)}
  </Svg>;
}

// Nhìn từ trên xuống. Điện thoại ở phía cần dịch, tia ngắm luôn hướng về tâm.
export function AngleCue({ index, height=90 }: { index: number; height?: number }) {
  const [x,y] = [[36,24],[10,24],[62,24],[36,10],[36,38]][index] ?? [36,24];
  return <Svg testID="hinh-goc-may" width="100%" height={height} viewBox={x===36?"0 0 72 48":"2 10 68 28"}>
    <Ellipse cx={36} cy={24} rx={11} ry={7} fill={ink.red}/>
    <Path d={`M${x} ${y} L36 24`} stroke={ink.guide} strokeWidth={3}/>
    <Rect x={x-6} y={y-9} width={12} height={18} rx={3} stroke={ink.text} fill={ink.surfaceHi}/>
    <Circle cx={x} cy={y-4} r={2} fill={ink.guide}/>
  </Svg>;
}

// Sơ đồ hướng đi, không suy ra độ phủ thực tế từ số ảnh đã chụp.
export function ScanCue({ edge, index, captured, arrow='forward', height=88 }: { edge:number; index:number; captured:number; arrow?:'forward'|'back'|null; height?:number }) {
  const vertical = edge%2===1;
  return <Svg testID="so-do-quet" width="100%" height={height} viewBox={vertical?'0 0 66 142':'0 0 142 66'}>
    <G transform={'translate('+(vertical?'33 71':'71 33')+') rotate('+edge*90+') translate(-71 -33)'}>
      {arrow && <Path testID={'mui-ten-quet-'+(arrow==='back'?'nguoc':'xuoi')} stroke={arrow==='back'?ink.amber:ink.marker} strokeWidth={3} fill="none"
        d={arrow==='back'?'M131 12 H11 L19 5 M11 12 L19 19':'M11 12 H131 L123 5 M131 12 L123 19'}/>}
      <Ellipse cx={71} cy={41} rx={65} ry={15} fill={ink.red} opacity={0.7}/>
      {[0,1,2,3,4].map(i=>{
        const current = i===index, done = i<captured && !current;
        const x=4+i*25;
        return <G key={i}>
          <Rect x={x} y={24} width={34} height={34} rx={5} fill={done?ink.bg:'none'} fillOpacity={0.66}
            stroke={current?ink.guide:done?ink.green:ink.textSoft} strokeWidth={current?3:1.5}
            strokeDasharray={!done&&!current?[4,3]:undefined}/>
          {done && <Path transform={'rotate('+(-edge*90)+' '+(x+17)+' 41)'} d={'M'+(x+10)+' 41 l5 5 9 -11'} stroke={ink.green} strokeWidth={3} fill="none"/>}
        </G>;
      })}
      {index>0 && <Rect x={4+index*25} y={26} width={9} height={30} fill={ink.marker} opacity={0.8}/>}
    </G>
  </Svg>;
}
