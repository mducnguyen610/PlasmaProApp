import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import type { CameraReference } from '@/lib/capture/useGhostFrame';
import type { CameraGuidance } from '@/lib/capture/cameraGuidance';
import type { StampPreview } from '@/lib/capture/liveGuidance';
import { Text } from '@/components/Text';
import { space, stage, T } from '@/theme';

export function ReferenceBand({ uri, side, reference, overlap }: { overlap: CameraGuidance['overlap']; uri: string; side: number; reference: CameraReference }) {
  const { edge, holding, path: lines, opacity, geometry } = reference;
  const matched = overlap?.status === 'matched';
  const tint = matched ? stage.green : overlap ? stage.amber : stage.marker;
  const left = side * geometry.left,
    top = side * geometry.top,
    width = side * geometry.width,
    height = side * geometry.height;
  // Trace the inside edge without scaling the previous photograph.
  const vertical = edge === 0 || edge === 2;
  const boundary = edge === 0 ? width - 1 : edge === 1 ? height - 1 : 1;
  return (
    <View
      pointerEvents="none"
      testID="vung-chong-lan"
      style={{ position: 'absolute', overflow: 'hidden', left, top, width, height }}
    >
      <View
        style={{
          position: 'absolute',
          width: side,
          height: side,
          left: -side * geometry.sourceX,
          top: -side * geometry.sourceY,
        }}
      >
        {!!lines ? (
          <Svg width={side} height={side} viewBox="0 0 160 160">
            <Path d={lines} stroke={stage.bg} strokeWidth={1.6} fill="none" />
            <Path d={lines} stroke={stage.guide} strokeWidth={0.85} fill="none" />
          </Svg>
        ) : (
          <Image source={{ uri }} contentFit="cover" style={{ width: side, height: side, opacity }} />
        )}
      </View>
      {!holding && (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Rect width={width} height={height} fill={tint} opacity={0.1} />
          <Line x1={vertical ? boundary : 0} y1={vertical ? 0 : boundary}
            x2={vertical ? boundary : width} y2={vertical ? height : boundary}
            stroke={stage.underlay} strokeWidth={3} />
          <Line x1={vertical ? boundary : 0} y1={vertical ? 0 : boundary}
            x2={vertical ? boundary : width} y2={vertical ? height : boundary}
            stroke={tint} strokeWidth={3} strokeDasharray={matched ? undefined : [7, 4]} />
        </Svg>
      )}
      {!holding && <View style={{position:'absolute',bottom:space.xs,left:space.xxs,backgroundColor:stage.underlay,borderRadius:space.xs,paddingHorizontal:space.xxs}}>
        <Text style={{fontSize:T.caption,color:stage.text,fontWeight:'700'}}>{matched?'Đã khớp':'Ảnh trước'}</Text>
      </View>}
    </View>
  );
}

const arrows = { trái: 'arrow-back', phải: 'arrow-forward', lên: 'arrow-up', xuống: 'arrow-down' } as const;

/** Chỗ đặt mũi tên dịch máy trên ảnh: mép theo hướng dịch, tránh tem đã thấy. Trả về tâm và đường kính. */
export function arrowSpot(side: number, move: CameraGuidance['move'], preview: StampPreview | null) {
  const mid = side / 2;
  const diameter = Math.min(50,Math.max(36,side*0.16));
  const inset = 12 + diameter/2;
  // Try three positions on the leading edge to avoid obscuring a detected marker.
  const horizontal = move === 'trái' || move === 'phải';
  const lead = move === 'trái' || move === 'lên' ? inset : side-inset;
  const choices = [inset,side-inset,mid].map(v=>horizontal?[lead,v]:[v,lead]);
  const [x,y] = choices.find(([x,y])=>!preview?.markers.some(({corners})=>
    [x,y].every((v,i)=>v>=Math.min(...corners.map(p=>p[i]*side))-diameter/2 &&
      v<=Math.max(...corners.map(p=>p[i]*side))+diameter/2))) ?? choices[0];
  return { x, y, diameter };
}

export function LiveGuide({
  side,
  move,
  stability,
  preview,
}: {
  side: number;
  move: CameraGuidance['move'];
  stability: CameraGuidance['stability'];
  preview: StampPreview | null;
}) {
  const r = Math.max(9, Math.min(16, side * 0.045));
  const mid = side / 2;
  const { x: arrowX, y: arrowY, diameter } = arrowSpot(side, move, preview);
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessible
      accessibilityLabel={
        [move && 'Gợi ý dịch máy sang hướng ' + move, stability === 'steady' && 'Khung hình ổn định']
          .concat(preview?.markers.map((m, i) => 'Tem ' + (i + 1) + (m.issues.length ? ' cần kiểm tra' : ' đã nhận diện')) ?? [])
          .filter(Boolean)
          .join('. ') || 'Tâm ngắm'
      }
    >
      <Svg testID="luoi-can-khung" width={side} height={side}>
        {preview?.markers.map(({ corners, valid, issues }, i) => {
          const review = !valid || issues.length > 0;
          const color = review ? stage.amber : stage.marker;
          const points = corners.map(([x, y]) => [x * side, y * side].join(',')).join(' ');
          // Place the badge outside the marker, including when it touches the top edge.
          const x = Math.max(10, Math.min(side - 10, corners[0][0] * side));
          const top = Math.min(...corners.map(p => p[1] * side));
          const bottom = Math.max(...corners.map(p => p[1] * side));
          const y = top >= 21 ? top - 11 : Math.min(side - 10, bottom + 11);
          return <G key={i}>
            <Polygon points={points} fill="none" stroke={stage.underlay} strokeWidth={4} />
            <Polygon points={points} fill="none" stroke={color} strokeWidth={2}
              strokeDasharray={review ? [5, 3] : undefined} />
            <G transform={`translate(${x} ${y})`}>
              <Circle r={9} fill={stage.bg} />
              <Path d={review ? 'M0 -5 V1 M0 4 v0.5' : 'M-4 0 l3 3 5 -6'} fill="none"
                stroke={color} strokeWidth={2.5} strokeLinecap="round" />
            </G>
          </G>;
        })}
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={stage.bg} strokeWidth={3} opacity={0.55} />
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={stage.text} strokeWidth={1.2} />
        <Circle cx={mid} cy={mid} r={2} fill={stage.text} stroke={stage.bg} strokeWidth={1}/>
      </Svg>
      {move && (
        <View
          style={{
            position: 'absolute',
            left: arrowX-diameter/2, top: arrowY-diameter/2,
            borderRadius: diameter/2, width: diameter, height: diameter,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: stage.underlay,
          }}
        >
          <Ionicons testID="mui-ten-dich" name={arrows[move]} size={diameter*0.8} color={stage.marker} />
        </View>
      )}
    </View>
  );
}

// Keep the measured displacement separate from the fixed visual reference band.
// The dashed outline is the reference. The solid outline depicts the current frame.
export function FrameComparison({ guide }: { guide: CameraGuidance }) {
  const { pose, overlap } = guide;
  const image = pose?.status === 'tracked' && pose.source === 'image' ? pose : null;
  const ar = pose?.status === 'tracked' && pose.source === 'ar' ? pose : null;
  const pair = overlap?.status === 'matched' || overlap?.status === 'duplicate' ? overlap : null;
  if (!image && !ar && !pair) return null;
  const label = image ? 'Nội dung so với ảnh đầu' : ar ? 'Vị trí máy so với ảnh đầu' : 'So với ảnh trước';
  // Schematic only. No distance or angle target is implied by the drawing.
  const color = pair?.status === 'duplicate' || ar?.direction === 'opposite' || ar?.direction === 'off_axis'
    ? stage.amber : stage.marker;
  return (
    <View pointerEvents="none" testID="so-sanh-khung"
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s }}>
      <Svg width={92} height={60} viewBox="-46 -30 92 60">
        {ar ? <>
          <Path d="M-39 0H39 M0 -26V26" stroke={stage.border} strokeWidth={1.5} />
          <Circle r={4} stroke={stage.textSoft} fill="none" />
          <G transform={`translate(${36*Math.tanh(10*ar.rightM)} ${-21*Math.tanh(10*ar.upM)})`}>
            <Rect x={-5} y={-8} width={10} height={16} rx={2} fill={stage.surface} stroke={color} strokeWidth={2}/>
            <Circle cx={-2} cy={-5} r={1.5} fill={color}/>
          </G>
        </> : <>

          {image && <G transform={`translate(${28*image.dx} ${28*image.dy}) rotate(${image.rotationDeg}) scale(${image.scale})`}>
            <Rect x={-14} y={-14} width={28} height={28} fill={color} fillOpacity={0.1} stroke={color} strokeWidth={2}/>
            <Path d="M-9 -6H-3 M-9 -2H4" stroke={color} strokeWidth={2}/>
          </G>}
          {pair && <Rect x={28*pair.dx-14} y={28*pair.dy-14} width={28} height={28}
            stroke={color} strokeWidth={2} fill={color} fillOpacity={0.16}/>}
          <Rect x={-14} y={-14} width={28} height={28} stroke={stage.text} strokeWidth={1.5}
            fill="none" strokeDasharray={[4,3]} />
        </>}
      </Svg>
      <View style={{ flexShrink: 1 }}>
        <Text style={{ color: stage.textBody, fontSize: T.caption }}>{label}</Text>
        <Text style={{ color: stage.textSoft, fontSize: T.caption }}>
          {ar ? 'Vòng tròn là vị trí ban đầu' : image ? 'Nét đứt là khung ảnh đầu' : 'Nét đứt là khung ảnh trước'}
        </Text>
      </View>
    </View>
  );
}
