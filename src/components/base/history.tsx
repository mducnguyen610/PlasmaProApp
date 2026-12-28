import Ionicons from '@expo/vector-icons/Ionicons';
import { EvaluationFrame } from '@/components/assessment/EvaluationMark';
import type { EvaluationTodo } from '@/theme.status';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/base/Text';

import { Chip, WoundPhoto } from '@/components/base/ui';
import { activityTime, recordTime } from '@/lib/roles/activityGroups';
import { localDay } from '@/lib/plan/course';
import { fmtDate, imageCode } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import type { WoundImage } from '@/lib/types';
import type { RecordKind, SaveState } from '@/lib/wound/woundHistory';
import { C, T, radius, space, type Tone } from '@/theme';
import { photoKindText, photoMeasureText } from '@/lib/capture/captureSteps';
import { shortAreaStatus } from '@/lib/wound/areaLabel';
import { withStampArea } from '@/lib/measure/stampArea';
import { angleName } from '@/lib/images/photoShape';

type IconName = keyof typeof Ionicons.glyphMap;

// Giai đoạn 4 giao diện theo tác vụ: thành phần dùng chung cho Lịch sử vết thương (wound-history), chi tiết bản ghi, so sánh ảnh.

export const KIND_META: Record<RecordKind, { label: string; icon: IconName; tone: Tone }> = {
  'danh-gia': { label: 'Đánh giá', icon: 'clipboard-outline', tone: 'teal' },
  anh: { label: 'Ảnh chụp', icon: 'image-outline', tone: 'teal' },
  dot: { label: 'Phác đồ', icon: 'flash-outline', tone: 'teal' },
  buoi: { label: 'Phiên điều trị', icon: 'time-outline', tone: 'teal' },
};

/** Nhãn trạng thái lưu theo loại bản ghi. Chỉ đặt tên cho trạng thái có sẵn trong dữ liệu, không thêm trạng thái mới. */
export function saveStateLabel(kind: RecordKind, state: SaveState): { label: string; tone: Tone; icon: IconName } {
  if (state === 'nhap') return { label: 'Nháp, chưa áp dụng', tone: 'gray', icon: 'create-outline' };
  if (state === 'da-loai') return { label: 'Không sử dụng', tone: 'gray', icon: 'remove-circle-outline' };
  if (kind === 'anh')
    return state === 'xac-nhan'
      ? { label: 'Đã lưu, có số đo bác sĩ', tone: 'green', icon: 'checkmark-circle-outline' }
      : { label: 'Đã lưu, chưa đo', tone: 'amber', icon: 'ellipse-outline' };
  if (kind === 'dot')
    return state === 'xac-nhan'
      ? { label: 'Bác sĩ đã xác nhận', tone: 'green', icon: 'checkmark-circle-outline' }
      : { label: 'Đã lưu, chưa xác nhận', tone: 'amber', icon: 'ellipse-outline' };
  if (kind === 'buoi') return { label: 'Đã ghi', tone: 'blue', icon: 'checkmark-outline' };
  return { label: 'Đã lưu', tone: 'blue', icon: 'checkmark-outline' };
}

export function SaveStateChip({ kind, state }: { kind: RecordKind; state: SaveState }) {
  const s = saveStateLabel(kind, state);
  return <Chip label={s.label} tone={s.tone} icon={s.icon} />;
}

/** Ngày chụp của ảnh, ghi rõ khi chưa xác định (không lấy ngày tải lên thay). */
export const photoDay = (im: Pick<WoundImage, 'captureDate' | 'capture'>) =>
  im.capture?.sourceDateKnown === false ? 'Ngày chụp chưa rõ' : fmtDate(im.captureDate);

/**
 * Ô ảnh trong Lịch sử vết thương. Chạm mở ảnh ở chế độ xem riêng; ở chế độ chọn thì chọn hoặc bỏ chọn để so sánh.
 * `pick` là nhãn vai trò khi đang được chọn ("Trước"/"Sau"). Ảnh gốc hiển thị, không cắt sửa.
 */
export function HistoryPhotoTile({
  grouped,
  albumCount,
  image,
  width,
  onPress,
  selecting,
  pick,
  disabledNote,
  role = 'button',
  title,
  sub,
  status,
  label,
  testID,
}: {
  grouped?: boolean;
  albumCount?: number;
  image: WoundImage;
  width: number;
  onPress: () => void;
  selecting?: boolean;
  pick?: string | null;
  disabledNote?: string;
  role?: 'button' | 'checkbox' | 'radio';
  /** Album ảnh: dòng chữ dưới ảnh do màn gọi đặt (album bác sĩ: ngày chụp, rồi "BN · VT"); bỏ trống thì giữ "IMG · ngày". */
  title?: string;
  sub?: string;
  label?: string;
  testID?: string;
  /** Album bác sĩ: việc đánh giá còn phải làm, hiện bằng ký hiệu và viền. Nhãn chữ nằm trong `label`. */
  status?: EvaluationTodo;
}) {
  const day = photoDay(image);
  const note =
    albumCount === undefined
      ? undefined
      : image.status === 'excluded'
        ? 'Không sử dụng'
        : image.frameFit === 'beyond'
          ? 'Ảnh một phần'
          : undefined;
  const measured = withStampArea(image);
  const areaText =
    measured.areaCm2 !== null ? shortAreaStatus(formatAreaDisplay(measured.areaCm2), measured.measureMethod) : null;
  // Ảnh góc bổ sung không dùng để đo: ghi tên góc thay cho "Chưa đo".
  const extra = areaText === null && image.setRole === 'supporting' ? (angleName(image) ?? 'Ảnh bổ sung') : null;
  const area = extra
    ? extra.toLowerCase()
    : areaText === null
      ? photoMeasureText(image.frameFit)
        ? `${photoKindText(image.frameFit, image.capture?.framing?.mode)}, ${photoMeasureText(image.frameFit)!.toLowerCase()}`
        : 'chưa đo'
      : areaText;
  const checked = !!pick;
  // Không lấy giờ tải lên hoặc giờ lượt khám thay cho giờ chụp.
  const time =
    grouped && image.capture?.sourceDateKnown !== false
      ? [image.capture?.capturedAt, image.capturedAt, image.captureDate].find(
          (at) => recordTime(at) && localDay(activityTime(at)) === localDay(activityTime(image.captureDate)),
        )
      : undefined;
  const caption = grouped
    ? [angleName(image), recordTime(time)].filter(Boolean).join(' · ') || day
    : [day, angleName(image)].filter(Boolean).join(' · ');
  const when = [day, recordTime(time)].filter(Boolean).join(', ');
  const a11y =
    label ??
    (role === 'button'
      ? `Xem ảnh ${imageCode(image.id)}, ${when}, ${area}`
      : `Ảnh ${imageCode(image.id)}, ${when}, ${area}${pick ? `, đang chọn làm ảnh ${pick.toLowerCase()}` : ''}${disabledNote ? `, ${disabledNote}` : ''}`);
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={role === 'button' ? undefined : { checked }}
      accessibilityLabel={note ? a11y + `, ${note}` : a11y}
      style={({ pressed }) => ({ width, opacity: pressed ? 0.8 : 1 })}
    >
      {albumCount !== undefined ? (
        <EvaluationFrame state={status}>
          <WoundPhoto
            image={image}
            style={{ width: width - 8, height: ((width - 8) * 4) / 3, borderRadius: radius.m - 2 }}
          />
        </EvaluationFrame>
      ) : (
        <View style={{ borderRadius: radius.m, borderWidth: 3, borderColor: checked ? C.primary : 'transparent' }}>
          <WoundPhoto
            image={image}
            fit="contain"
            style={{ width: width - 6, height: ((width - 6) * 4) / 3, borderRadius: radius.m - 2 }}
          />
          {selecting && (
            <View
              style={{
                position: 'absolute',
                top: 6,
                right: 6,
                backgroundColor: checked ? C.primary : C.card,
                borderRadius: 14,
                minWidth: 28,
                minHeight: 28,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: space.s,
                borderWidth: 1,
                borderColor: checked ? C.primary : C.border,
              }}
            >
              {checked ? (
                <Text style={{ color: C.onPrimary, fontWeight: '700', fontSize: T.caption }}>{pick}</Text>
              ) : (
                <Ionicons name="ellipse-outline" size={16} color={C.textSoft} />
              )}
            </View>
          )}
        </View>
      )}
      {albumCount === undefined && (
        <View style={{ marginTop: space.xs }}>
          <Chip
            label={areaText ?? photoKindText(image.frameFit, image.capture?.framing?.mode) ?? extra ?? 'Chưa đo'}
            tone={
              image.status === 'excluded' || image.frameFit === 'beyond' || extra
                ? 'gray'
                : areaText !== null
                  ? 'green'
                  : 'amber'
            }
          />
        </View>
      )}
      <Text style={{ fontSize: title ? T.small : T.caption, color: C.text, fontWeight: '600', marginTop: space.xs }}>
        {title ?? caption}
      </Text>
      {sub ? (
        <Text
          style={{ fontSize: T.caption, color: C.textSoft }}
          numberOfLines={albumCount === undefined ? 1 : undefined}
        >
          {sub}
        </Text>
      ) : null}
      {note && <Text style={{ fontSize: T.caption, fontWeight: '500', color: C.amber }}>{note}</Text>}
      {disabledNote ? <Text style={{ fontSize: T.caption, color: C.textSoft }}>{disabledNote}</Text> : null}
    </Pressable>
  );
}

// Cùng nhãn với màn thiết bị (DeviceView); chuyển từ B05 qua giai đoạn 1.
export const SESSION_STATUS = {
  completed: 'Hoàn tất',
  interrupted: 'Bị ngắt',
  over_limit: 'Ngắt do vượt ngưỡng',
  unknown: 'Chưa đủ dữ liệu',
} as const;
export const SESSION_SOURCE = { device: 'Máy gửi', manual: 'Nhập tay', simulated: 'Mô phỏng' } as const;
