import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppIcon } from '@/components/base/AppIcon';
import { Text } from '@/components/base/Text';
import { Button, Header, Screen } from '@/components/base/ui';
import { captureUI, radius, space, stage, T } from '@/theme';
import { MODE_NAME, SHOT_ORDER, shotInstruction, stampRule } from '@/lib/capture/protocol';
import type { Edge } from '@/lib/capture/ghostFrame';
import type { Lesson } from '@/lib/capture/lessons';
import type { Framing } from '@/lib/capture/types';
import { Grip, Motion, Placement } from './ShotGuide';

const moves = ['Sang phải', 'Xuống dưới', 'Sang trái', 'Lên trên'];
const arrows = ['arrow-forward', 'arrow-down', 'arrow-back', 'arrow-up'] as const;

export function DirectionPicker({ select }: { select: (edge: Edge) => void }) {
  return (
    <View style={{ gap: space.m }}>
      <Text style={{ color: stage.text, fontSize: T.titleM, fontWeight: '700' }}>Bạn sẽ đưa máy theo hướng nào?</Text>
      <Text style={{ color: stage.textSoft }}>
        Bắt đầu ở một đầu vết thương. Chọn hướng đi tới đầu còn lại theo màn hình điện thoại.
      </Text>
      {arrows.map((icon, i) => (
        <Pressable
          key={icon}
          accessibilityRole="button"
          accessibilityLabel={moves[i]}
          testID={'huong-quet-' + i}
          onPress={() => select(i as Edge)}
          style={[
            captureUI.card,
            { flexDirection: 'row', alignItems: 'center', minHeight: captureUI.touch, gap: space.m },
          ]}
        >
          <AppIcon name={icon} color={stage.accent} size={28} />
          <Text style={{ color: stage.text, fontWeight: '600' }}>{moves[i]}</Text>
        </Pressable>
      ))}
      <Text style={{ color: stage.textSoft }}>Từ phần 2, căn vùng chung theo dải ảnh mờ. Tạm dừng để đổi hướng.</Text>
    </View>
  );
}

const titles = [
  'Dán tem ngoài bờ',
  'Cầm điện thoại',
  'Tập chụp toàn vết',
  'Tập chụp từng phần',
  'Xử lý cảnh báo',
  'Tập chụp hai mặt',
];
const MODES = ['standard', 'large', 'sections', 'planes'] as const;
const RULE_ID = {
  standard: 'quy-tac-toan-vet',
  large: 'quy-tac-vet-lon',
  sections: 'quy-tac-tung-phan',
  planes: 'quy-tac-hai-mat',
} as const;
const placeRule = {
  standard: 'Giữ nguyên vị trí tem khi đổi góc chụp.',
  large: 'Giữ nguyên vị trí tem khi đổi góc chụp.',
  sections: 'Dán tem dọc theo vết thương, tránh che bờ.',
  planes: 'Tem của mặt nào chỉ đo được mặt đó.',
} as const;
const signals = [
  ['Đỏ', 'Chưa nên chụp, ảnh có thể không dùng được. Hãy làm theo câu nhắc.', stage.red, 'close-circle'],
  ['Cam', 'Chụp được nhưng nên chỉnh thêm theo câu nhắc.', stage.amber, 'alert-circle'],
  ['Xanh', 'Bấm để chụp. Nếu đã bật tự chụp, giữ yên 1 giây để máy tự chụp.', stage.green, 'checkmark-circle'],
  ['Xám', 'Đang mở camera, đang chụp hoặc kiểm tra ảnh. Chờ một chút.', stage.textSoft, 'ellipsis-horizontal-circle'],
] as const;

/**
 * Học hoặc ôn cách chụp. lessons: các bài cần qua, theo thứ tự. onLesson báo ngay khi xong từng bài để lưu tiến độ;
 * mở bài hoặc thoát giữa bài không tính là đã học.
 */
export function CaptureTraining({
  replay,
  mode,
  lessons: planned,
  close,
  done,
  onLesson,
}: {
  replay: boolean;
  mode?: Framing['mode'];
  lessons: readonly Lesson[];
  close: () => void;
  done: () => void;
  onLesson?: (lesson: Lesson) => void;
}) {
  // Giữ danh sách bài của lần mở này, kể cả khi tiến độ đã lưu thay đổi.
  const [lessons] = useState(planned);
  const [at, setAt] = useState(0);
  const [step, setStep] = useState(0);
  const [retry, setRetry] = useState(false);
  const page = lessons[at];
  const last = at === lessons.length - 1;
  const whole = page === 2,
    split = page === 3,
    planes = page === 5,
    practice = whole || split || planes;
  const kind = split ? 'sections' : planes ? 'planes' : mode === 'large' ? 'large' : 'standard';
  const view = whole ? SHOT_ORDER[step] : step;
  const hint = shotInstruction(kind, view);
  const next = () => {
    if (practice && step < 4) return setStep(step + 1);
    onLesson?.(page);
    if (last) return done();
    setStep(0);
    setAt(at + 1);
  };
  const back = () => {
    if (!at || replay) return close();
    setStep(0);
    setRetry(false);
    setAt(at - 1);
  };
  const copy = { color: stage.text, fontSize: T.body };
  return (
    <Screen
      key={page}
      header={
        <Header
          back
          title={replay ? 'Ôn cách chụp' : 'Học cách chụp'}
          onBack={back}
          backLabel={replay ? 'Đóng' : 'Quay lại'}
        />
      }
      footer={
        <View style={{ gap: space.s }}>
          {page === 4 && <Button variant="secondary" label="Bấm chụp ngay" onPress={() => setRetry(true)} />}
          <Button
            label={
              page === 4
                ? 'Đưa tem vào khung'
                : practice && step < 4
                  ? 'Thử ảnh ' + (step + 2)
                  : last
                    ? 'Xong'
                    : 'Tiếp tục'
            }
            onPress={next}
          />
        </View>
      }
    >
      <View key={page} testID={'hoc-chup-' + page} style={{ gap: space.m }}>
        <Text testID="tien-do-hoc" style={{ color: stage.accent, fontWeight: '600' }}>
          Bài {at + 1}/{lessons.length}
          {mode ? ' · ' + MODE_NAME[mode] : ''} · Mô phỏng, không lưu ảnh
        </Text>
        <View style={{ flexDirection: 'row', gap: space.xs }}>
          {lessons.map((x, i) => (
            <View
              key={x}
              style={{
                flex: 1,
                height: space.xs,
                borderRadius: radius.m,
                backgroundColor: i <= at ? stage.accent : stage.border,
              }}
            />
          ))}
        </View>
        <Text accessibilityRole="header" style={{ ...copy, fontSize: T.titleM, fontWeight: '700' }}>
          {titles[page]}
        </Text>
        {page === 0 && (
          <>
            {/* Chỉ nói về kiểu chụp đã chọn. Quy tắc của kiểu khác nằm ở bài riêng của kiểu đó. */}
            {(mode ? [mode] : MODES).map((m) => (
              <View key={m} style={{ gap: space.s }}>
                <Text testID={RULE_ID[m]} style={copy}>
                  <Text style={{ ...copy, fontWeight: '700' }}>{MODE_NAME[m]}. </Text>
                  {stampRule[m]}
                </Text>
                <Text style={copy}>{placeRule[m]}</Text>
                <Placement kind={m} index={m === 'sections' ? 1 : 0} />
              </View>
            ))}
            <Text style={{ color: stage.textSoft }}>
              Mỗi tem phải thấy rõ viền trắng, cả 4 góc của tem và 9 ô màu. Hình chỉ minh họa cách dán.
            </Text>
          </>
        )}
        {page === 1 && (
          <>
            <Grip tilt={false} />
            <Text style={copy}>
              Cầm chắc hai cạnh bằng hai tay, tì khuỷu tay nếu được. Giữ điện thoại song song với vùng chụp. Đặt vết ở
              giữa khung.
            </Text>
            <Grip tilt />
            <Text style={copy}>
              Khi đổi góc, đưa máy sang bên khoảng 5 đến 7 cm và nghiêng về phía vết. Giữ vết ở giữa khung. Tránh để tay
              che sáng.
            </Text>
          </>
        )}
        {practice && (
          <>
            {split || planes ? <Placement kind={kind} index={step} /> : <Motion split={false} index={view} />}
            <Text accessibilityLiveRegion="polite" style={{ ...copy, fontWeight: '700' }}>
              {!split ? 'Ảnh ' + (step + 1) + '/5 · ' : ''}
              {hint.title}
            </Text>
            <Text style={copy}>
              {split
                ? step === 0
                  ? 'Lấy trọn bờ trái và đủ tem.'
                  : step === 4
                    ? 'Giữ vùng chung và lấy trọn bờ phải.'
                    : 'Dịch máy sang phải. Giữ vùng tô sáng trong cả hai ảnh.'
                : planes
                  ? hint.detail +
                    (step === 0
                      ? '. Dùng để đối chiếu, không dùng để đo.'
                      : step < 3
                        ? '. Giữ máy song song với mặt đó. Ảnh này dùng để đo.'
                        : ' để xem bờ. Xác nhận khi máy yêu cầu.')
                  : view === 0
                    ? 'Chụp chính diện, lấy trọn bờ và đủ tem. Ảnh này dùng để đo và gán nhãn. Bốn ảnh sau lấy ảnh này làm mốc, nên hãy hướng thẳng vào vết.'
                    : hint.detail + '. Đưa chấm trên đĩa góc vào vòng, hoặc nhấn “Xác nhận góc”.'}
            </Text>
            {/* Vừa khung và Vết lớn học chung bài này nên nêu cả hai quy tắc tem. */}
            {(whole ? (['standard', 'large'] as const) : ([kind] as const)).map((k) => (
              <Text key={k} style={{ color: stage.textSoft }}>
                {whole ? MODE_NAME[k] + '. ' : ''}
                {stampRule[k]}
              </Text>
            ))}
            <Grip compact split={split} tilt={(whole && view > 0) || (planes && step > 2)} />
            {split && (
              <Text style={{ color: stage.textSoft }}>
                Ví dụ đi từ trái sang phải. Chọn hướng theo vết thương khi chụp thật.
              </Text>
            )}
          </>
        )}
        {page === 4 && (
          <>
            {signals.map(([name, label, color, icon]) => (
              <View key={name} style={{ flexDirection: 'row', gap: space.s }}>
                <AppIcon name={icon} size={24} color={color} />
                <Text style={{ ...copy, flex: 1 }}>
                  <Text style={{ color, fontWeight: '700' }}>{name}. </Text>
                  {label}
                </Text>
              </View>
            ))}
            <Text style={{ ...copy, fontWeight: '700' }}>Máy báo thiếu tem. Bạn làm gì?</Text>
            {retry && (
              <Text accessibilityRole="alert" style={{ color: stage.amber }}>
                Cần thấy đủ tem trước khi chụp. Hãy thử lại.
              </Text>
            )}
          </>
        )}
      </View>
    </Screen>
  );
}
