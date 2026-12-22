import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Ellipse, Polygon, Rect, Text as NumberLabel } from 'react-native-svg';
import { Button, Card, Muted, SectionTitle } from '@/components/ui';
import { ManualStampEditor } from './ManualStampEditor';
import { MarkingFrame } from './MarkingFrame';
import { distinct, framingProblem, requiredStamps } from '@/lib/capture/protocol';
import type { Framing } from '@/lib/capture/types';
import type { Point } from '@/lib/photoMarks';
import { orderCorners, quadProblem, type Quad } from '@/lib/stampCalibration';
import { stage } from '@/theme';

export function PreparePhoto({ start }: { start: (mode: Framing['mode']) => void }) {
  const [mode, select] = useState<Framing['mode']>();
  const parts = mode === 'sections';
  return <View style={{ gap: 12 }}>
    <SectionTitle>Có chụp trọn vết thương trong một ảnh không?</SectionTitle>
    <Muted>Chọn theo phần bờ vết thương nhìn thấy khi lấy nét rõ.</Muted>
    {(['standard', 'sections'] as const).map(m => {
      const selected = mode && (m === 'sections' ? parts : !parts);
      return <Card key={m}>
        <Svg width="100%" height={64} viewBox="0 0 260 70">
          <Rect x={8} y={1} width={244} height={68} rx={12} fill={stage.surfaceHi} />
          <Ellipse cx={130} cy={35} rx={m === 'sections' ? 106 : 48} ry={20} fill={stage.red} opacity={0.7} />
          {(m === 'sections' ? [16, 60, 104, 148, 192] : [44]).map(x =>
            <Rect key={x} x={x} y={5} width={m === 'sections' ? 52 : 172} height={60} rx={5} stroke={stage.text} strokeWidth={1.5} fill="none" />)}
        </Svg>
        <Button label={m === 'sections' ? 'Không, chụp từng phần' : 'Có, chụp toàn vết'}
          variant={selected ? 'primary' : 'secondary'} onPress={() => select(m)} />
        {selected && !parts ? <View style={{gap: 8}}>
          <Muted>Dán tem 15 × 15 mm. Chụp 5 góc, mỗi ảnh thấy trọn bờ và đủ tem.</Muted>
          <View style={{flexDirection:'row', gap:8}}>
            <Button label="1 tem" variant={mode === 'standard' ? 'primary' : 'secondary'} style={{flex:1}} onPress={() => select('standard')} />
            <Button label="2 tem" variant={mode === 'large' ? 'primary' : 'secondary'} style={{flex:1}} onPress={() => select('large')} />
          </View>
        </View> : null}
        {selected && parts ? <Muted>Dán nhiều tem 15 × 15 mm dọc hai bên. Chụp 5 phần liên tiếp, có vùng chồng lấn. Mỗi ảnh cần thấy ít nhất 2 tem. Cả bộ phải bao phủ toàn vết.</Muted> : null}
      </Card>;
    })}
    <Button label="Bắt đầu chụp" disabled={!mode} onPress={() => mode && start(mode)} />
  </View>;
}

const center = (q: Quad): Point => [0,1].map(i => q.reduce((a,p) => a+p[i],0)/4) as Point;

export function FramingReview({ uri, width, height, mode, candidates, detailed, accept, retake }: {
  uri: string; width: number; height: number; mode: Framing['mode']; candidates: Quad[]; detailed?: boolean;
  accept: (framing: Framing) => void; retake?: () => void;
}) {
  const count = requiredStamps(mode);
  const [quads,setQuads] = useState<Quad[]>(candidates.slice(0,count));
  const [index, setIndex] = useState<number | null>(null);
  const [points,setPoints] = useState<Point[]>([]);
  const [checked,setChecked] = useState(false);
  const begin = (i: number, all = quads) => { setPoints(all[i] ?? []); setIndex(i); };
  if (index !== null) {
    const error = quadProblem(points,width,height) ??
      (quads.some((q,i) => i !== index && !distinct(q,points)) ? 'Đã chọn trùng tem. Hãy chọn tem khác.' : null);
    return <View style={{ gap: 10 }}>
      <SectionTitle>{index ? 'Tem 2 · Đối chiếu' : 'Tem 1 · Hiệu chuẩn'}</SectionTitle>
      <ManualStampEditor key={index} uri={uri} width={width} height={height} focus={quads[index] ? center(quads[index]) : undefined} corners={points} onCorners={setPoints} />
      {error && points.length === 4 && <Muted>{error}</Muted>}
      <Button label={'Xác nhận tem ' + (index+1)} disabled={!!error} onPress={() => {
        const next = quads.slice();
        next[index] = orderCorners(points,width,height);
        setQuads(next);
        if (index+1 < count) begin(index+1,next);
        else { setChecked(true); setIndex(null); }
      }} />
      <Button label="Về toàn ảnh" variant="ghost" onPress={() => setIndex(null)} />
    </View>;
  }
  const parts = mode === 'sections';
  const framing: Framing = { mode, whole: !parts, stamps: quads };
  const problem = framingProblem(framing,width,height);
  const inspect = problem || (detailed && !checked) || (candidates.length > count && !checked);
  return <View style={{ gap: 12 }}>
    <SectionTitle>{detailed ? 'Kiểm tra tem trên ảnh đại diện' : 'Kiểm tra ảnh vừa chụp'}</SectionTitle>
    <MarkingFrame ratio={width/height} checking>
      <Image source={{uri}} contentFit="fill" style={{position:'absolute', inset:0}} />
      <Svg width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none">
        {quads.map((q,i) => <Polygon key={i} points={q.map(([x,y]) => [x*1000,y*1000].join(',')).join(' ')} fill="none" stroke={stage.amber} strokeWidth={8} />)}
        {quads.map((q,i) => <NumberLabel key={i} x={center(q)[0]*1000} y={center(q)[1]*1000+22} textAnchor="middle" fill={stage.bg} fontSize={60}>{i+1}</NumberLabel>)}
      </Svg>
    </MarkingFrame>
    <Muted>{problem ?? (inspect ? 'Kiểm tra lần lượt bốn góc từng tem. Có thể chỉnh góc khi phóng to.' : parts ? 'Kiểm tra phần vừa chụp và hai tem. Các phần liền kề phải có vùng chung.' : 'Chỉ dùng ảnh khi thấy trọn bờ vết thương và khung vàng khớp từng tem.')}</Muted>
    {inspect ? <Button label={problem ? 'Xác định tem thủ công' : 'Kiểm tra từng tem'} onPress={() => begin(0)} /> : <>
      <Button label={detailed ? 'Xác nhận hiệu chuẩn' : parts ? 'Dùng phần này' : 'Ảnh đủ vết và tem'} onPress={() => accept(framing)} />
      <Button variant="secondary" label="Chỉnh tem" onPress={() => begin(0)} />
    </>}
    {retake && <Button variant="ghost" label="Chụp lại" onPress={retake} />}
  </View>;
}
