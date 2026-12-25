import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import type { CameraReference } from '@/lib/capture/useGhostFrame';
import type { CameraGuidance } from '@/lib/capture/cameraGuidance';
import type { StampPreview } from '@/lib/capture/liveGuidance';
import type { arcSpot, Direction } from '@/lib/capture/stageLayout';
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

export const arrows = { trái: 'arrow-back', phải: 'arrow-forward', lên: 'arrow-up', xuống: 'arrow-down' } as const;

/** Cung chỉ hướng: cam kèm mũi tên khi cần dịch máy, xanh lá khi đã đúng góc. */
export type Arc = ReturnType<typeof arcSpot> & { side: Direction; done: boolean };

export function LiveGuide({ width, height, arc, stability, preview }: {
  width: number;
  height: number;
  arc: Arc | null;
  stability: CameraGuidance['stability'];
  preview: StampPreview | null;
}) {
  const tint = arc?.done ? stage.green : stage.amber;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        [arc && (arc.done ? 'Đã đúng góc' : 'Gợi ý dịch máy sang hướng ' + arc.side), stability === 'steady' && 'Khung hình ổn định']
          .concat(preview?.markers.map((m, i) => 'Tem ' + (i + 1) + (m.issues.length ? ' cần kiểm tra' : ' đã nhận diện')) ?? [])
          .filter(Boolean)
          .join('. ') || 'Khung ngắm'
      }
    >
      <Svg testID="lop-chi-dan" width={width} height={height}>
        {preview?.markers.map(({ corners, valid, issues }, i) => {
          const review = !valid || issues.length > 0;
          const color = review ? stage.amber : stage.marker;
          const points = corners.map(([x, y]) => [x * width, y * height].join(',')).join(' ');
          // Place the badge outside the marker, including when it touches the top edge.
          const x = Math.max(10, Math.min(width - 10, corners[0][0] * width));
          const top = Math.min(...corners.map(p => p[1] * height));
          const bottom = Math.max(...corners.map(p => p[1] * height));
          const y = top >= 21 ? top - 11 : Math.min(height - 10, bottom + 11);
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
        {arc && <>
          <Path d={arc.path} fill="none" stroke={stage.underlay} strokeWidth={11} strokeLinecap="round" />
          <Path testID={arc.done ? 'cung-dung-goc' : 'cung-chi-huong'} d={arc.path} fill="none" stroke={tint} strokeWidth={7} strokeLinecap="round" />
        </>}
      </Svg>
      {arc && !arc.done && (
        <View style={{ position: 'absolute', left: arc.arrow.x - arc.arrow.diameter / 2, top: arc.arrow.y - arc.arrow.diameter / 2,
          borderRadius: arc.arrow.diameter / 2, width: arc.arrow.diameter, height: arc.arrow.diameter,
          alignItems: 'center', justifyContent: 'center', backgroundColor: stage.underlay }}>
          <Ionicons testID="mui-ten-dich" name={arrows[arc.side]} size={arc.arrow.diameter * 0.7} color={tint} />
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
