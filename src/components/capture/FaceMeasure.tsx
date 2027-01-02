import { AreaMethod } from '@/components/wound/AreaMethod';
import { AppIcon } from '@/components/base/AppIcon';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { LockableScrollView } from '@/components/base/scrollLock';

import { OutlineEditor } from '@/components/images/OutlineEditor';
import { Text } from '@/components/base/Text';
import { BottomActionBar, Button, Card, InfoRow, Muted, SectionTitle } from '@/components/base/ui';
import { recognizeAt, recognizePhoto, TAP_ID, V5_ID, type RecognitionResult } from '@/lib/ai';
import { FACE_SHOTS, faceAreaOf, faceAreas, faceStamp, facesPending } from '@/lib/capture/protocol';
import type { FaceArea } from '@/lib/capture/types';
import { STAMP_AREA_LABEL, STAMP_REVIEWED_LABEL } from '@/lib/wound/areaLabel';
import { formatAreaDisplay } from '@/lib/naming';
import type { Point } from '@/lib/images/photoMarks';
import type { CaptureShot } from '@/lib/types';
import { numeric, space, stage, T } from '@/theme';
import { StampLabels } from './FramingReview';
import { MarkedPhoto } from './StepMarkers';

/** Viền đưa ra xác nhận phải từ V5 hoặc từ điểm bác sĩ chạm, giống màn Viền của ảnh toàn vết. */
const hullOf = (r: RecognitionResult | null) =>
  r?.found && (r.modelId === V5_ID || r.modelId === TAP_ID) && r.hull.length >= 3 ? (r.hull as Point[]) : null;

/** Đo diện tích từng mặt của vết nằm trên hai mặt phẳng, mỗi mặt theo tem của chính mặt đó. */
export function FaceMeasure({
  shots,
  busy,
  save,
  done,
  retake,
}: {
  shots: CaptureShot[];
  busy: boolean;
  /** null: không đo mặt này. */
  save: (key: string, area: FaceArea | null) => void;
  done: () => void;
  retake: (key: string) => void;
}) {
  const [face, setFace] = useState<number | null>(() => {
    const first = FACE_SHOTS.findIndex((i) => shots[i].capture.faceArea === undefined);
    return first < 0 ? null : first;
  });
  if (face !== null) {
    const shot = shots[FACE_SHOTS[face]];
    const keep = (area: FaceArea | null) => {
      save(shot.key, area);
      const other = shots[FACE_SHOTS[1 - face]];
      setFace(other.capture.faceArea === undefined ? 1 - face : null);
    };
    return (
      <OneFace key={shot.key} face={face + 1} shot={shot} busy={busy} keep={keep} retake={() => retake(shot.key)} />
    );
  }
  const { areas, total } = faceAreas(shots.map((s) => s.capture));
  const both = areas.every(Boolean),
    joined = areas.every((a) => a?.joined);
  const join = () => FACE_SHOTS.forEach((i, k) => save(shots[i].key, { ...areas[k]!, joined: !joined }));
  return (
    <View style={{ flex: 1, gap: space.s }}>
      <LockableScrollView contentContainerStyle={{ gap: space.m, paddingBottom: space.m }}>
        {areas.map((area, k) => (
          <Card key={k} style={{ gap: space.s }}>
            <InfoRow label={`Mặt ${k + 1}`} value={area ? formatAreaDisplay(area.areaCm2) : 'Không đo'} />
            <Button
              label={area ? `Sửa viền mặt ${k + 1}` : `Đo mặt ${k + 1}`}
              variant="secondary"
              disabled={busy}
              onPress={() => setFace(k)}
            />
          </Card>
        ))}
        {both && (
          <Pressable
            testID="ranh-chung"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: joined }}
            disabled={busy}
            onPress={join}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 48 }}
          >
            <AppIcon name={joined ? 'checkbox' : 'square-outline'} size={24} color={stage.accent} />
            <Text style={{ flex: 1, color: stage.text }}>
              Viền hai mặt dừng ở cùng một đường ranh, không phủ lên nhau
            </Text>
          </Pressable>
        )}
        {total !== null ? (
          <Card>
            <InfoRow label="Tổng hai mặt" value={formatAreaDisplay(total)} />
            <AreaMethod method={STAMP_REVIEWED_LABEL} tone={stage.amber} />
          </Card>
        ) : (
          both && <Muted>Chỉ cộng hai mặt khi viền không phủ lên nhau.</Muted>
        )}
      </LockableScrollView>
      <BottomActionBar>
        <Button label="Điền phiếu" disabled={busy || facesPending(shots)} onPress={done} />
      </BottomActionBar>
    </View>
  );
}

function OneFace({
  face,
  shot,
  busy,
  keep,
  retake,
}: {
  face: number;
  shot: CaptureShot;
  busy: boolean;
  keep: (area: FaceArea | null) => void;
  retake: () => void;
}) {
  const { uri, width, height, capture } = shot;
  const framing = capture.framing!;
  const saved = capture.faceArea;
  const [points, setPoints] = useState<Point[] | null>(saved?.outline ?? null);
  const [status, setStatus] = useState<'searching' | 'missed' | null>(saved ? null : 'searching');
  const [drawing, setDrawing] = useState<{ mode?: 'points' | 'free'; before: Point[] | null } | null>(null);
  const [stamp, setStamp] = useState(() => saved?.stamp ?? faceStamp(framing, width, height));
  const base = useRef<RecognitionResult | null>(null);
  // Chỉ nhận kết quả của lần tìm mới nhất.
  const turn = useRef(0);
  const hasSaved = !!saved;
  useEffect(() => {
    const counter = turn;
    const mine = ++counter.current;
    if (!hasSaved)
      void recognizePhoto(shot, framing)
        .catch(() => null)
        .then((r) => {
          base.current = r?.base ?? null;
          if (turn.current !== mine) return;
          setPoints(hullOf(r?.found ?? null));
          setStatus(null);
        });
    return () => {
      counter.current++;
    };
    // Mỗi ảnh có key riêng nên chỉ nhận diện một lần khi mở.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const findAt = async (point: Point) => {
    const mine = ++turn.current;
    setStatus('searching');
    const found = hullOf(await recognizeAt(base.current, shot, point, framing.stamps).catch(() => null));
    if (turn.current !== mine) return;
    if (found) setPoints(found);
    setStatus(found ? null : 'missed');
  };
  const area = points && faceAreaOf(capture, points, stamp);
  if (drawing)
    return (
      <View testID="man-khoanh-mat" style={{ flex: 1, gap: space.s }}>
        <OutlineEditor
          fill
          image={{ photoSource: { uri }, capture: { width, height } }}
          value={points ?? []}
          mode={drawing.mode}
          onMode={(mode) => setDrawing({ ...drawing, mode })}
          onReplace={(next) => {
            setPoints(next);
            setDrawing({ ...drawing, mode: undefined });
          }}
          onChange={setPoints}
        />
        <BottomActionBar>
          <Button
            label="Hủy"
            variant="secondary"
            onPress={() => {
              setPoints(drawing.before);
              setDrawing(null);
            }}
          />
          <Button
            label="Xong"
            disabled={!!drawing.mode || !points || points.length < 3}
            onPress={() => setDrawing(null)}
          />
        </BottomActionBar>
      </View>
    );
  const edit = () => {
    turn.current++;
    setStatus(null);
    setDrawing({ mode: points ? undefined : 'free', before: points });
  };
  const quads = framing.stamps;
  return (
    <View testID={`do-mat-${face}`} style={{ flex: 1, gap: space.s }}>
      <LockableScrollView contentContainerStyle={{ gap: space.m, paddingBottom: space.m }}>
        <MarkedPhoto
          compact
          uri={uri}
          width={width}
          height={height}
          testID="anh-do-mat"
          label={`Mặt ${face}. Chạm vào vết để tìm viền`}
          marks={{ outline: points }}
          onTap={(point) => void findAt(point)}
        >
          {(size) => <StampLabels size={size} quads={quads} main={stamp} />}
        </MarkedPhoto>
        <Card style={{ gap: space.xs }}>
          <SectionTitle>{points ? `Viền mặt ${face} đã đúng chưa?` : `Chạm vào vết ở mặt ${face}`}</SectionTitle>
          {area ? (
            <View accessibilityLiveRegion="polite">
              <Text
                testID="dien-tich-mat"
                style={[{ color: stage.text, fontSize: T.stat, fontWeight: '700' }, numeric]}
              >{`Diện tích ${formatAreaDisplay(area)}`}</Text>
              <Text style={{ color: stage.amber, fontWeight: '600' }}>{STAMP_AREA_LABEL}</Text>
            </View>
          ) : null}
          {status && (
            <Text
              accessibilityLiveRegion="polite"
              style={{ color: status === 'missed' ? stage.amber : stage.textSoft }}
            >
              {status === 'searching' ? 'Đang tìm viền…' : 'Chưa thấy bờ rõ ở điểm này. Chạm chỗ khác hoặc khoanh tay.'}
            </Text>
          )}
          <Muted>Chỉ lấy phần vết trên mặt này, dừng ở cạnh giữa hai mặt.</Muted>
        </Card>
        {quads.length > 1 && (
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={`Tem nằm trên mặt ${face}`}
            style={{ gap: space.xs }}
          >
            <Muted>{`Tem nào nằm trên mặt ${face}?`}</Muted>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {quads.map((_, i) => (
                <Button
                  key={i}
                  label={`Tem ${i + 1}`}
                  variant={i === stamp ? 'primary' : 'secondary'}
                  onPress={() => setStamp(i)}
                />
              ))}
            </View>
          </View>
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          <Button label="Chụp lại" icon="camera-outline" variant="ghost" disabled={busy} onPress={retake} />
          <Button label="Không đo mặt này" variant="ghost" disabled={busy} onPress={() => keep(null)} />
        </View>
      </LockableScrollView>
      <BottomActionBar>
        <Button
          label={points ? 'Sửa' : 'Khoanh tay'}
          icon={points ? 'capture-edit-outline' : 'capture-draw-outline'}
          variant={points ? 'secondary' : 'primary'}
          disabled={busy}
          onPress={edit}
        />
        {points && (
          <Button
            label="Đúng"
            disabled={busy || !area || status === 'searching'}
            onPress={() => keep({ outline: points, stamp, areaCm2: area! })}
          />
        )}
      </BottomActionBar>
    </View>
  );
}
