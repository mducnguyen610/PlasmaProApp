import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';

import { Text } from '@/components/base/Text';
import { Button, Segmented } from '@/components/base/ui';
import {
  angleFromPoint,
  clamp01,
  defaultLines,
  normDeg,
  segmentProblem,
  type Point,
  type Segment,
} from '@/lib/images/photoMarks';
import { C, T, radius, space } from '@/theme';

export type HeadDraft = { deg: number; source: 'doctor' | 'previous_confirmed' } | null;
export type LinesDraft = { length: Segment | null; width: Segment | null } | null;

/** Mũi tên hướng đầu: từ tâm ảnh theo góc deg (0 là phía trên ảnh gốc, chiều kim đồng hồ). Tọa độ trong hệ 0..1 có bù tỉ lệ khung. */
function arrow(deg: number, ratio: number) {
  const r = (deg * Math.PI) / 180;
  const len = 0.32;
  const dx = (Math.sin(r) * len) / ratio,
    dy = -Math.cos(r) * len;
  const tip: Point = [0.5 + dx, 0.5 + dy];
  const back = (off: number): Point => {
    const a = r + Math.PI + off;
    return [tip[0] + (Math.sin(a) * 0.06) / ratio, tip[1] - Math.cos(a) * 0.06];
  };
  return { tip, left: back(0.45), right: back(-0.45) };
}

/**
 * Đánh dấu trên ảnh vừa chụp: hướng đầu bệnh nhân ("Đầu") và hai đường đo "Dài", "Rộng".
 * - Hướng đầu: chạm vào ảnh để chỉ hướng (góc từ tâm ảnh tới điểm chạm), xoay từng 15°, xóa. Gợi ý từ ảnh trước chỉ dùng khi bác sĩ bấm xác nhận.
 * - Đường đo: kéo bốn đầu mút độc lập; chỉ lưu khi bấm "Áp dụng". Phóng to 2 lần để đặt đầu mút chính xác.
 * Tọa độ chuẩn hóa 0..1 theo ảnh gốc, nên vẽ lại đúng chỗ khi xoay màn hình. Không đổi đường đo sang cm khi chưa có hiệu chuẩn hợp lệ.
 */
export function PhotoMarker({
  uri,
  width,
  height,
  head,
  onHead,
  suggestion,
  lines,
  onLines,
}: {
  uri: string;
  width: number;
  height: number;
  head: HeadDraft;
  onHead: (h: HeadDraft) => void;
  /** Hướng đầu đã xác nhận ở ảnh trước của cùng vết (gợi ý, cần bác sĩ xác nhận). */
  suggestion?: { deg: number; date: string } | null;
  lines: LinesDraft;
  onLines: (l: LinesDraft) => void;
}) {
  const ratio = width && height ? width / height : 4 / 3;
  const [mode, setMode] = useState<'head' | 'lines'>('head');
  const [zoom, setZoom] = useState<'1' | '2'>('1');
  const [work, setWork] = useState<{ length: Segment; width: Segment }>(() => ({
    length: lines?.length ?? defaultLines().length,
    width: lines?.width ?? defaultLines().width,
  }));
  const [size, setSize] = useState({ w: 0, h: 0 });
  const applied = !!lines && JSON.stringify([lines.length, lines.width]) === JSON.stringify([work.length, work.width]);
  const err = segmentProblem(work.length) ?? segmentProblem(work.width);
  const handle = 36;
  const showLines = mode === 'lines' || !!lines;
  const shown = mode === 'lines' ? work : lines;

  const frame = (
    <View
      testID="khung-danh-dau"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onStartShouldSetResponder={() => mode === 'head'}
      onResponderRelease={(e) => {
        if (mode !== 'head' || !size.w) return;
        const p: Point = [clamp01(e.nativeEvent.locationX / size.w), clamp01(e.nativeEvent.locationY / size.h)];
        onHead({ deg: angleFromPoint(p, ratio), source: 'doctor' });
      }}
      style={{
        width: zoom === '2' ? '200%' : '100%',
        aspectRatio: ratio,
        borderRadius: radius.m,
        overflow: 'hidden',
        backgroundColor: C.photoPlaceholder,
      }}
    >
      <Image
        source={{ uri }}
        style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
        contentFit="fill"
        accessibilityLabel="Ảnh vừa chụp"
      />
      <Svg
        pointerEvents="none"
        width="100%"
        height="100%"
        style={{ position: 'absolute', left: 0, top: 0 }}
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
      >
        {head
          ? (() => {
              const a = arrow(head.deg, ratio);
              return (
                <>
                  <Line x1={0.5} y1={0.5} x2={a.tip[0]} y2={a.tip[1]} stroke={C.amber} strokeWidth={0.012} />
                  <Polygon
                    points={`${a.tip[0]},${a.tip[1]} ${a.left[0]},${a.left[1]} ${a.right[0]},${a.right[1]}`}
                    fill={C.amber}
                  />
                </>
              );
            })()
          : null}
        {showLines && shown?.length ? (
          <Line
            x1={shown.length.a[0]}
            y1={shown.length.a[1]}
            x2={shown.length.b[0]}
            y2={shown.length.b[1]}
            stroke={C.primary}
            strokeWidth={0.008}
          />
        ) : null}
        {showLines && shown?.width ? (
          <Line
            x1={shown.width.a[0]}
            y1={shown.width.a[1]}
            x2={shown.width.b[0]}
            y2={shown.width.b[1]}
            stroke={C.green}
            strokeWidth={0.008}
          />
        ) : null}
        {head ? <Circle cx={0.5} cy={0.5} r={0.01} fill={C.amber} /> : null}
      </Svg>
      {/* Nhãn chữ đặt bằng View để không bị kéo giãn theo tỉ lệ khung. */}
      {head && size.w
        ? (() => {
            const a = arrow(head.deg, ratio);
            return <Tag x={a.tip[0] * size.w} y={a.tip[1] * size.h} text="Đầu" color={C.amber} />;
          })()
        : null}
      {showLines && shown?.length && size.w ? (
        <Tag x={shown.length.b[0] * size.w} y={shown.length.b[1] * size.h} text="Dài" color={C.primary} />
      ) : null}
      {showLines && shown?.width && size.w ? (
        <Tag x={shown.width.b[0] * size.w} y={shown.width.b[1] * size.h} text="Rộng" color={C.green} />
      ) : null}
      {mode === 'lines' && size.w > 0
        ? (['length', 'width'] as const).flatMap((k) =>
            (['a', 'b'] as const).map((end) => (
              <EndHandle
                key={`${k}${end}`}
                label={`${k === 'length' ? 'Dài' : 'Rộng'} đầu ${end === 'a' ? '1' : '2'}`}
                point={work[k][end]}
                size={size}
                handle={handle}
                color={k === 'length' ? C.primary : C.green}
                onMove={(p) => setWork((w) => ({ ...w, [k]: { ...w[k], [end]: p } }))}
              />
            )),
          )
        : null}
    </View>
  );

  return (
    <View style={{ gap: space.s }} testID="danh-dau-anh">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'head', label: 'Hướng đầu' },
          { value: 'lines', label: 'Đường đo' },
        ]}
      />
      {zoom === '2' ? (
        <ScrollView horizontal testID="khung-phong-to" contentContainerStyle={{ width: size.w || undefined }}>
          {frame}
        </ScrollView>
      ) : (
        frame
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <Text style={{ flex: 1, color: C.textSoft, fontSize: T.small }}>Phóng to</Text>
        <View style={{ width: 160 }}>
          <Segmented
            value={zoom}
            onChange={setZoom}
            options={[
              { value: '1', label: '1×' },
              { value: '2', label: '2×' },
            ]}
          />
        </View>
      </View>
      {mode === 'head' ? (
        <View style={{ gap: space.s }} testID="cong-cu-huong-dau">
          <Text style={{ color: C.text, fontSize: T.small }} testID="goc-huong-dau">
            {head
              ? `Hướng đầu: ${head.deg}° so với ảnh gốc${head.source === 'previous_confirmed' ? ' (theo gợi ý ảnh trước, đã xác nhận)' : ''}`
              : 'Chưa đặt hướng đầu. Chạm vào ảnh về phía đầu bệnh nhân.'}
          </Text>
          {!head && suggestion ? (
            <View
              testID="goi-y-huong-dau"
              style={{ gap: space.s, padding: space.s, borderRadius: radius.m, backgroundColor: C.sectionHeaderBg }}
            >
              <Text
                style={{ color: C.text, fontSize: T.small }}
              >{`Ảnh trước (${suggestion.date}) có hướng đầu ${suggestion.deg}°. Chỉ dùng khi tư thế chụp giống lần trước.`}</Text>
              <Button
                label="Xác nhận dùng gợi ý"
                icon="checkmark"
                variant="secondary"
                onPress={() => onHead({ deg: suggestion.deg, source: 'previous_confirmed' })}
              />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button
              label="−15°"
              variant="secondary"
              disabled={!head}
              onPress={() => head && onHead({ deg: normDeg(head.deg - 15), source: 'doctor' })}
              style={{ flex: 1 }}
            />
            <Button
              label="+15°"
              variant="secondary"
              disabled={!head}
              onPress={() => head && onHead({ deg: normDeg(head.deg + 15), source: 'doctor' })}
              style={{ flex: 1 }}
            />
            <Button
              label="Xóa"
              icon="trash-outline"
              variant="secondary"
              disabled={!head}
              onPress={() => onHead(null)}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      ) : (
        <View style={{ gap: space.s }} testID="cong-cu-duong-do">
          <Text style={{ color: C.textSoft, fontSize: T.small }}>
            Kéo các đầu mút: xanh dương là “Dài”, xanh lá là “Rộng”. Chạm “Áp dụng” để giữ hai đường.
          </Text>
          {err ? (
            <Text accessibilityRole="alert" style={{ color: C.red, fontSize: T.small, fontWeight: '600' }}>
              {err}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button
              label={applied ? 'Đã áp dụng' : 'Áp dụng'}
              icon="checkmark"
              disabled={!!err || applied}
              onPress={() => onLines({ length: work.length, width: work.width })}
              style={{ flex: 1 }}
            />
            <Button
              label="Xóa đường đo"
              icon="trash-outline"
              variant="secondary"
              disabled={!lines}
              onPress={() => {
                onLines(null);
                setWork(defaultLines());
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      )}
    </View>
  );
}

function Tag({ x, y, text, color }: { x: number; y: number; text: string; color: string }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: x + 6,
        top: y - 22,
        paddingHorizontal: space.s,
        paddingVertical: 1,
        borderRadius: radius.s,
        backgroundColor: color,
      }}
    >
      <Text style={{ color: C.onPrimary, fontSize: T.caption, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

function EndHandle({
  label,
  point,
  size,
  handle,
  color,
  onMove,
}: {
  label: string;
  point: Point;
  size: { w: number; h: number };
  handle: number;
  color: string;
  onMove: (p: Point) => void;
}) {
  const start = useRef<{ pt: Point; x: number; y: number } | null>(null);
  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        start.current = { pt: point, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      }}
      onResponderMove={(e) => {
        const st = start.current;
        if (!st) return;
        onMove([
          clamp01(st.pt[0] + (e.nativeEvent.pageX - st.x) / size.w),
          clamp01(st.pt[1] + (e.nativeEvent.pageY - st.y) / size.h),
        ]);
      }}
      onResponderRelease={() => {
        start.current = null;
      }}
      style={{
        position: 'absolute',
        left: point[0] * size.w - handle / 2,
        top: point[1] * size.h - handle / 2,
        width: handle,
        height: handle,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: 9,
          backgroundColor: color,
          borderWidth: 2,
          borderColor: C.onPrimary,
        }}
      />
    </View>
  );
}

/** Xem lại trên ảnh đã lưu: vẽ hướng đầu và hai đường đo (chỉ đọc). */
export function MarksOverlay({
  ratio,
  head,
  lines,
  target,
}: {
  ratio: number;
  head?: { deg: number } | null;
  lines?: LinesDraft;
  target?: Point | null;
}) {
  const a = head ? arrow(head.deg, ratio) : null;
  return (
    <Svg
      pointerEvents="none"
      width="100%"
      height="100%"
      style={{ position: 'absolute', left: 0, top: 0 }}
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
    >
      {a ? (
        <>
          <Line x1={0.5} y1={0.5} x2={a.tip[0]} y2={a.tip[1]} stroke={C.amber} strokeWidth={0.012} />
          <Polygon
            points={`${a.tip[0]},${a.tip[1]} ${a.left[0]},${a.left[1]} ${a.right[0]},${a.right[1]}`}
            fill={C.amber}
          />
          <SvgText x={a.tip[0]} y={a.tip[1] - 0.02} fontSize={0.04} fill={C.amber}>
            Đầu
          </SvgText>
        </>
      ) : null}
      {lines?.length ? (
        <Line
          x1={lines.length.a[0]}
          y1={lines.length.a[1]}
          x2={lines.length.b[0]}
          y2={lines.length.b[1]}
          stroke={C.primary}
          strokeWidth={0.008}
        />
      ) : null}
      {lines?.width ? (
        <Line
          x1={lines.width.a[0]}
          y1={lines.width.a[1]}
          x2={lines.width.b[0]}
          y2={lines.width.b[1]}
          stroke={C.green}
          strokeWidth={0.008}
        />
      ) : null}
      {target ? (
        <Circle cx={target[0]} cy={target[1]} r={0.02} fill={C.red} stroke={C.onPrimary} strokeWidth={0.006} />
      ) : null}
    </Svg>
  );
}
