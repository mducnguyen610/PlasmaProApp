import { areaMethodText, isStampMethod } from '@/lib/wound/areaLabel';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { WoundContextLine, usePairHeading } from '@/components/assessment/WoundContextLine';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { FullWoundPhoto } from '@/components/images/PhotoGallery';
import { ExpandBadge } from '@/components/images/PhotoViewer';
import { Text } from '@/components/base/Text';

import { woundShortName } from '@/lib/wound/woundLocation';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { NoAccess, useCanView } from '@/components/roles/Guard';
import { HistoryPhotoTile } from '@/components/base/history';
import {
  BottomActionBar,
  Button,
  Disclosure,
  Chip,
  Empty,
  Header,
  Muted,
  Notice,
  Screen,
  Segmented,
  StatusChip,
  SwitchRow,
  WoundPhoto,
} from '@/components/base/ui';
import { InfoTip } from '@/components/base/InfoTip';
import { hasOverlay, OverlayPhoto } from '@/components/images/OverlayPhoto';
import { headReference, towards } from '@/lib/images/bodyDirection';
import { alignRotation } from '@/lib/images/photoMarks';
import { fmtDate, fmtDateTime, imageCode } from '@/lib/format';
import { daysBetween, measurementSource } from '@/lib/measure/measurementSource';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import {
  compareArea,
  compareText,
  visitPhoto,
  confirmedArea,
  indepArea,
  methodOfArea,
  methodWarning,
  visitTime,
  woundVisits,
} from '@/lib/wound/visits';
import { groupImagesByDay, resolvePair } from '@/lib/wound/woundHistory';
import { C, inkFor, numeric, radius, space, T } from '@/theme';

import { SOURCE } from '@/theme.status';
import { SurfaceContext } from '@/components/base/surface';
import { recordDay } from '@/lib/roles/activityGroups';
import { localDay } from '@/lib/plan/course';
import { angleName, photoName } from '@/lib/images/photoShape';

/** Màn so sánh nền tối như trình xem ảnh. */
const K = inkFor('stage');

// B08 So sánh ảnh trước và sau của cùng một vết thương (đặc tả mục 8). Giai đoạn 4 giao diện theo tác vụ: tác vụ toàn màn.
// - Cặp ảnh nằm trong đường dẫn (truoc, sau); "sau" giữ tương thích lối vào từ B11 (P1-06b). Đổi ảnh dùng setParams nên
//   quay lại từ trình xem ảnh hoặc B11 vẫn giữ cặp, và Back hệ thống rời B08 về màn trước (không đi lùi qua từng lần đổi).
// - Chọn ảnh: nội dung màn đổi thành danh sách ảnh của vết, nhóm theo ngày (không modal, không lớp chồng).
// - Chỉ nhận ảnh của đúng woundId; id lạ hoặc của vết khác bị bỏ và báo rõ.
// - Chỉ xoay khi hiển thị theo hướng đầu bác sĩ xác nhận (alignRotation); không biến đổi ảnh gốc, không suy luận tiến triển từ ảnh. Chênh lệch chỉ là phép trừ hai số bác sĩ đã nhập (như trước).
export default function Compare() {
  const { woundId, truoc, sau, chon, kieu, lanKham } = useLocalSearchParams<{
    woundId: string;
    truoc?: string;
    sau?: string;
    chon?: string;
    kieu?: string;
    lanKham?: string;
  }>();
  const { wound, patient, imagesOf, account } = useLookups();
  const { data, me } = useStore();
  const { width, fontScale } = useWindowDimensions();
  const [expanded, setExpanded] = useState<number | null>(null);
  const [align, setAlign] = useState(true);
  const [overlay, setOverlay] = useState(true);
  const [side, setSide] = useState<0 | 1>(0);
  const [angle, setAngle] = useState<string | null>(null);
  const stacked = width < 360 || fontScale > 1.15;
  const headings = usePairHeading(stacked);
  const [photoWidth, setPhotoWidth] = useState(0);
  const colW = photoWidth || (stacked ? Math.min(width, 640) - 32 : Math.floor((Math.min(width, 640) - 32 - 10) / 2));
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canView = useCanView(p);
  if (!w || !p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;

  // Hai kiểu so sánh. "lan-kham": hai lượt khác nhau của cùng vết (chọn theo mã lượt, ngày, giờ, rồi ảnh);
  // "anh" kèm lanKham: hai ảnh (hai góc chụp) của cùng một lượt. Không có kiểu: như trước (mọi ảnh của vết).
  const allImages = imagesOf(w.id).filter((i) => i.patientId === p.id);
  const visits = woundVisits(w.id, allImages, data.evaluations, data.visits ?? []);
  const visitOf = (id: string) => visits.find((v) => v.imageIds.includes(id));
  const byVisit = kieu === 'lan-kham';
  const oneVisit = kieu === 'anh' && lanKham ? visits.find((v) => v.key === lanKham) : undefined;
  const representatives = visits.flatMap((v) => visitPhoto(v, allImages) ?? []);
  const images = oneVisit
    ? allImages.filter((i) => oneVisit.imageIds.includes(i.id))
    : byVisit
      ? representatives
      : allImages;
  const vLabel = (id: string) => {
    const v = visitOf(id);
    return v ? (v.at ? `${fmtDate(v.date)} · ${visitTime(v.at)}` : `${fmtDate(v.date)} · theo ngày chụp`) : null;
  };
  const woundName = me?.role === 'doctor' ? doctorWoundName(w, data) : woundShortName(w);
  const title = byVisit ? 'So sánh hai bộ ảnh' : oneVisit ? 'So sánh hai ảnh' : 'So sánh ảnh';
  const withVisit = visits.filter((v) => representatives.some((i) => v.imageIds.includes(i.id)));
  const repId = (id?: string) => id && representatives.find((i) => visitOf(id)?.imageIds.includes(i.id))?.id;
  const right = repId(sau);
  const left = repId(truoc);
  const defSau = byVisit
    ? (right ?? [...representatives].reverse().find((i) => i.id !== left)?.id)
    : (sau ?? oneVisit?.imageIds[1]);
  const defTruoc = byVisit
    ? (left ?? [...representatives].reverse().find((i) => i.id !== defSau)?.id)
    : (truoc ?? oneVisit?.imageIds[0]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (images.length < 2) {
    return (
      <Screen
        header={
          <Header
            back
            help={me?.role === 'patient' ? 'wound' : undefined}
            title={title}
            identity={{
              patient: p,
              wound: w.code,
              location: me?.role === 'doctor' ? doctorWoundName(w, data) : woundShortName(w),
            }}
          />
        }
      >
        <Empty
          icon="images-outline"
          text={
            byVisit
              ? 'Cần hai bộ ảnh hợp lệ để so sánh.'
              : images.length === 0
                ? `${woundName} chưa có ảnh nào để so sánh.`
                : `${woundName} mới có 1 ảnh. Cần ít nhất 2 ảnh để so sánh.`
          }
        />
        <Button label="Quay lại" variant="secondary" onPress={back} />
      </Screen>
    );
  }

  const { A, B, issues } = resolvePair(images, w.id, defTruoc, defSau);
  if (!A || !B) return <NoAccess notFound />;
  const picking: 0 | 1 | null = chon === 'truoc' ? 0 : chon === 'sau' ? 1 : null;
  const pick = (side: 0 | 1, id: string) =>
    router.setParams(
      side === 0 ? { truoc: id, sau: B.id, chon: undefined } : { truoc: A.id, sau: id, chon: undefined },
    );
  const dayText = (i: typeof A) => (i.capture?.sourceDateKnown === false ? 'Chưa rõ ngày' : fmtDate(i.captureDate));
  const changeLabel = (side: 0 | 1, im: typeof A) =>
    `Đổi ảnh ${side === 0 ? 'trước' : 'sau'}, đang chọn ${imageCode(im.id)}, ${dayText(im)}`;

  if (picking !== null) {
    const current = picking === 0 ? A : B;
    const other = picking === 0 ? B : A;
    const content = Math.min(width, 720) - 40;
    const cols = content >= 600 ? 4 : content >= 420 ? 3 : 2;
    const tileW = Math.floor((content - 12 * (cols - 1)) / cols);
    return (
      <Screen
        header={
          <Header
            back
            title={
              byVisit
                ? picking === 0
                  ? 'Chọn bộ ảnh trước'
                  : 'Chọn bộ ảnh sau'
                : picking === 0
                  ? 'Chọn ảnh trước'
                  : 'Chọn ảnh sau'
            }
            identity={{
              patient: p,
              wound: w.code,
              location: me?.role === 'doctor' ? doctorWoundName(w, data) : woundShortName(w),
            }}
          />
        }
        footer={<Button label="Hủy chọn" variant="secondary" onPress={() => router.setParams({ chon: undefined })} />}
      >
        <Muted>
          {me?.role === 'doctor'
            ? `Đang so ảnh ${photoName(A)} với ảnh ${photoName(B)}.`
            : `Đang so ảnh ${dayText(A)} với ảnh ${dayText(B)}.`}
        </Muted>
        {/* P1-07e: mới trước, như album. Nhóm theo ngày chụp; ảnh ngày chưa rõ ở cuối. */}
        {/* So sánh bộ ảnh nhóm ảnh theo lượt (mã lượt, ngày, giờ), mới trước; các kiểu khác nhóm theo ngày chụp. */}
        {(byVisit
          ? [...withVisit].reverse().map((v) => ({
              key: v.key,
              label: vLabel(v.imageIds[0]) ?? '',
              images: images.filter((i) => v.imageIds.includes(i.id)),
            }))
          : groupImagesByDay(images, w.id).map((g) => ({
              key: g.key,
              label: g.date ? `Chụp ${fmtDate(g.date)}` : 'Ngày chụp chưa rõ',
              images: g.images,
            }))
        ).map((g) => (
          <View key={g.key} testID={`nhom-chon-${g.key}`} style={{ gap: space.s }}>
            <Text
              style={{ color: byVisit ? C.text : C.textSoft, fontWeight: '700', fontSize: byVisit ? T.body : T.small }}
            >
              {g.label} · {g.images.length} ảnh
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
              {g.images.map((im) => (
                <HistoryPhotoTile
                  key={im.id}
                  image={im}
                  width={tileW}
                  grouped={!byVisit && me?.role === 'doctor'}
                  selecting
                  role="radio"
                  pick={im.id === current.id ? (picking === 0 ? 'Trước' : 'Sau') : null}
                  disabledNote={im.id === other.id ? `đang là ảnh ${picking === 0 ? '"Sau"' : '"Trước"'}` : undefined}
                  onPress={() => pick(picking, im.id)}
                />
              ))}
            </View>
          </View>
        ))}
      </Screen>
    );
  }

  const same = A.id === B.id;
  // Lớp nhãn, hướng đầu và phương pháp đo là thông tin chuyên môn, chỉ hiện với bác sĩ.
  const doctor = me?.role === 'doctor';
  // Chỉ số đo bác sĩ đã xác nhận (confirmedArea); số AI/AR chưa xác nhận không dùng để so.
  const areaOf = (im: typeof A) =>
    im.unavailableAreaReason || im.status === 'excluded' || im.setRole === 'supporting' || im.replacedBy
      ? null
      : im.frameFit === 'beyond'
        ? indepArea(im)
        : confirmedArea(im);
  const areaA = areaOf(A),
    areaB = areaOf(B);
  const diff = !same && areaA !== null && areaB !== null ? areaB - areaA : null;
  // P0 DS-05: chỉ nêu điều đọc được từ dữ liệu, không đổi cách tính chênh lệch.
  const warning = diff !== null ? methodWarning(methodOfArea(A), methodOfArea(B)) : null;
  const dateKnown = (i: typeof A) => i.capture?.sourceDateKnown !== false;
  const aTime = visitOf(A.id)?.at,
    bTime = visitOf(B.id)?.at;
  const reversed =
    !same &&
    dateKnown(A) &&
    dateKnown(B) &&
    (A.captureDate > B.captureDate ||
      (byVisit && A.captureDate === B.captureDate && !!aTime && !!bTime && Date.parse(aTime) > Date.parse(bTime)));
  const gapDays = !same && dateKnown(A) && dateKnown(B) ? daysBetween(A.captureDate, B.captureDate) : null;
  // P1-04a: người nhập số đo, cùng hàm với B11.
  const sourceText = (i: typeof A) => {
    const src =
      i.frameFit === 'beyond' && i.independentArea
        ? { by: i.independentArea.confirmedBy, at: i.independentArea.confirmedAt }
        : measurementSource(i);
    return src
      ? `Nhập bởi ${account(src.by)?.name ?? 'tài khoản không còn trong danh sách'}${src.at ? ` lúc ${fmtDateTime(src.at)}` : ''}`
      : 'Chưa có thông tin người nhập';
  };
  // Cùng góc: chỉ đổi ảnh đang xem sang ảnh cùng vị trí trong hai bộ. Số đo vẫn là của ảnh đại diện.
  const mates = (im: typeof A) =>
    im.captureSetId
      ? allImages.filter(
          (i) => i.captureSetId === im.captureSetId && i.status !== 'excluded' && !i.replacedBy && angleName(i),
        )
      : [];
  // Ghép theo tên góc, không theo số thứ tự: ảnh chính diện là ảnh 1, riêng bộ từ 26/12/2026 đến 02/01/2027 là ảnh 3.
  const sharedAngles =
    byVisit && !same
      ? mates(B)
          .sort((x, y) => x.setSeq! - y.setSeq!)
          .map((i) => angleName(i)!)
          .filter((name) => mates(A).some((j) => angleName(j) === name))
      : [];
  const picked = angle !== null && sharedAngles.includes(angle) ? angle : null;
  const shown = (im: typeof A) => (picked === null ? im : (mates(im).find((i) => angleName(i) === picked) ?? im));
  const [photoA, photoB] = [shown(A), shown(B)];
  // Hai ảnh có hướng theo cùng một mốc thì xoay ảnh "Sau" cho cùng chiều với ảnh "Trước" (chỉ khi hiển thị, ảnh gốc không đổi).
  const rot = !same ? alignRotation(photoA.head, photoB.head) : null;
  const rotation = align && rot ? rot : 0;
  const angleA = angleName(photoA),
    angleB = angleName(photoB);
  const invalid = issues.includes('truoc-khong-hop-le') || issues.includes('sau-khong-hop-le');

  const outcome =
    doctor &&
    byVisit &&
    !same &&
    !warning &&
    !reversed &&
    gapDays !== null &&
    areaA !== null &&
    areaA > 0 &&
    areaB !== null
      ? compareText(compareArea(areaB, areaA))
      : null;
  const strip = sharedAngles.length > 1 ? sharedAngles.map((name) => mates(B).find((i) => angleName(i) === name)!) : [];
  const choices = byVisit ? [...withVisit].reverse() : [];
  const taken = side === 0 ? B : A;
  return (
    <SurfaceContext.Provider value="stage">
      <Screen
        header={
          <Header
            back
            help={me?.role === 'patient' ? 'wound' : undefined}
            title={outcome ? `${outcome} ${gapDays ? `sau ${gapDays} ngày` : 'trong cùng ngày'}` : title}
          >
            <WoundContextLine
              patient={doctor ? patientTitle(p) : ''}
              location={[
                doctor ? doctorWoundName(w, data) : woundShortName(w),
                oneVisit && vLabel(oneVisit.imageIds[0]),
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          </Header>
        }
        footer={
          byVisit ? undefined : (
            <BottomActionBar>
              {[A, B].map((im, i) => (
                <Button
                  key={i}
                  variant="secondary"
                  accessibilityLabel={changeLabel(i as 0 | 1, im)}
                  label={`Đổi ảnh ${i === 0 ? 'trước' : 'sau'}`}
                  onPress={() => router.setParams({ truoc: A.id, sau: B.id, chon: i === 0 ? 'truoc' : 'sau' })}
                />
              ))}
            </BottomActionBar>
          )
        }
      >
        {/* P0 G1: bệnh nhân và vết thương của hai ảnh. */}
        {invalid && (
          <Notice icon="alert-circle-outline">{`Ảnh cần xem không còn hoặc thuộc vết thương khác. Đang hiện ảnh lần đầu và gần nhất của ${woundName}.`}</Notice>
        )}
        {same && (
          <Notice tone="gray" icon="copy-outline">
            Hai bên đang là cùng một ảnh. Hãy đổi một bên để so sánh.
          </Notice>
        )}
        {reversed && (
          <Notice icon="swap-vertical-outline">{`Ảnh "Trước" (${byVisit ? vLabel(A.id) : dayText(A)}) chụp sau ảnh "Sau" (${byVisit ? vLabel(B.id) : dayText(B)}).${doctor ? ' Chênh lệch bên dưới đang tính ngược thời gian.' : ''}`}</Notice>
        )}
        {warning && <Notice icon="alert-circle-outline">{warning}</Notice>}
        {rot !== null && rot !== 0 ? (
          <View testID="can-huong-dau" style={{ gap: space.xs }}>
            <Segmented
              value={align ? 'on' : 'off'}
              onChange={(v) => setAlign(v === 'on')}
              options={[
                { value: 'on', label: 'Xoay cùng chiều' },
                { value: 'off', label: 'Ảnh gốc' },
              ]}
            />
            <Muted>
              {align
                ? `Ảnh "Sau" đang xoay ${rot}° cho ${towards(headReference(photoA.head!))} cùng chiều với ảnh "Trước".`
                : 'Hai ảnh hiển thị theo chiều gốc.'}
            </Muted>
          </View>
        ) : null}
        {!same && angleA && angleB && angleA !== angleB && (
          <Notice icon="camera-outline">{`Hai ảnh khác góc chụp: ${angleA.toLowerCase()} và ${angleB.toLowerCase()}.`}</Notice>
        )}
        {doctor && (hasOverlay(photoA) || hasOverlay(photoB)) ? (
          <SwitchRow label="Hiện lớp nhãn (đường viền, vùng mô)" value={overlay} onChange={setOverlay} />
        ) : null}
        {/* Hai ảnh cạnh nhau (máy hẹp dưới 360: xếp dọc), nhãn Trước/Sau rõ, ngày chụp, nguồn ảnh, diện tích đã xác nhận;
          ảnh giữ tỉ lệ gốc, chạm ảnh mở trình xem phóng to. Mã ảnh chỉ ở nhãn đọc màn hình và màn chi tiết ảnh. */}
        <View style={{ flexDirection: stacked ? 'column' : 'row', gap: stacked ? 16 : 10 }}>
          {[A, B].map((im, i) => (
            <View
              key={i}
              testID={i === 0 ? 'anh-truoc' : 'anh-sau'}
              style={{ flex: stacked ? undefined : 1, minWidth: 0, gap: space.xs }}
            >
              <View style={{ minHeight: headings.minHeight }}>
                <View
                  onLayout={(e) => headings.measure(i, e.nativeEvent.layout.height)}
                  style={{ alignItems: 'flex-start', gap: space.xs }}
                >
                  <Chip label={i === 0 ? 'Trước' : 'Sau'} tone={i === 0 ? 'gray' : 'blue'} />
                  <Text style={[{ color: K.text, fontWeight: '600', fontSize: T.small }, numeric]}>
                    {[
                      vLabel(im.id) ?? (dateKnown(im) ? fmtDate(im.captureDate) : 'Ngày chụp chưa xác định'),
                      sharedAngles.length > 1 ? '' : angleName(i === 0 ? photoA : photoB),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              </View>
              <Pressable
                onLayout={i === 0 ? (e) => setPhotoWidth(Math.floor(e.nativeEvent.layout.width)) : undefined}
                onPress={() => setExpanded(i)}
                accessibilityRole="button"
                accessibilityLabel={`Phóng to ảnh ${imageCode(im.id)}, ${dayText(im)}`}
              >
                <View
                  style={{
                    overflow: 'hidden',
                    borderRadius: radius.m,
                    backgroundColor: K.photoPlaceholder,
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: stacked ? undefined : Math.round((colW * 4) / 3),
                  }}
                >
                  <OverlayPhoto
                    key={(i === 0 ? photoA : photoB).id}
                    im={i === 0 ? photoA : photoB}
                    testID={i === 0 ? 'khung-anh-truoc' : 'khung-anh-sau'}
                    width={colW}
                    maxHeight={stacked ? 480 : Math.round((colW * 4) / 3)}
                    overlay={doctor && overlay}
                    rotate={i === 1 ? rotation : 0}
                  />
                  <ExpandBadge compact={!stacked} />
                </View>
              </Pressable>
              <View style={{ gap: space.xs, paddingTop: space.xxs }}>
                <Text
                  testID={i === 0 ? 'so-do-truoc' : 'so-do-sau'}
                  style={[
                    { color: areaOf(im) === null ? K.textSoft : K.text, fontWeight: '700', fontSize: T.titleM },
                    numeric,
                  ]}
                >
                  {areaOf(im) === null ? 'Chưa đo' : formatAreaDisplay(areaOf(im)!)}
                </Text>
                {im.source === 'patient' && <Text style={{ color: K.textSoft, fontSize: T.small }}>Bệnh nhân gửi</Text>}
                {doctor && areaOf(im) !== null && !isStampMethod(methodOfArea(im)) && (
                  <View style={{ flexDirection: 'row' }}>
                    <StatusChip
                      status={SOURCE.doctor}
                      label={im.frameFit === 'beyond' ? 'Đo độc lập' : 'Đã xác nhận'}
                    />
                  </View>
                )}
                {doctor && areaOf(im) !== null && (
                  <Muted>
                    {isStampMethod(methodOfArea(im))
                      ? areaMethodText(methodOfArea(im))
                      : `Phương pháp: ${areaMethodText(methodOfArea(im)) || 'chưa ghi'}`}
                  </Muted>
                )}

                {im.status === 'excluded' && (
                  <View style={{ flexDirection: 'row' }}>
                    <Chip label="Không sử dụng" tone="gray" />
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>
        {strip.length > 1 && (
          <View testID="chon-goc-chup" style={{ flexDirection: 'row', gap: space.s }}>
            {strip.map((im) => {
              const on = (picked ?? angleName(B)) === angleName(im);
              return (
                <Pressable
                  key={im.id}
                  accessibilityRole="button"
                  accessibilityLabel={angleName(im) ?? `Ảnh ${im.setSeq}`}
                  accessibilityState={{ selected: on }}
                  onPress={() => setAngle(angleName(im)!)}
                  style={{ flex: 1, maxWidth: 80, gap: space.xs }}
                >
                  <View
                    style={{
                      borderWidth: 2,
                      borderColor: on ? K.primary : 'transparent',
                      borderRadius: radius.m,
                      padding: 1,
                    }}
                  >
                    <WoundPhoto image={im} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.s }} />
                  </View>
                  <Text style={{ color: on ? K.primary : K.textSoft, fontSize: T.caption, textAlign: 'center' }}>
                    {angleName(im) ?? `Ảnh ${im.setSeq}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        {/* Kết quả đọc được từ hai số đo, ngay dưới ảnh. Các cảnh báo đọc số (đảo thứ tự, khác phương pháp) nằm trên ảnh. */}
        <View testID="b08-ket-qua" style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
          <View style={{ flex: 1, gap: space.xxs }}>
            {/* Bệnh nhân thấy hai số đo và số ngày cách nhau, không thấy mức tăng giảm. */}
            {(doctor || same || diff === null) && (
              <Text style={[{ fontWeight: '700', color: K.text }, numeric]}>
                {same
                  ? 'Chọn hai ảnh khác nhau để xem chênh lệch.'
                  : diff === null
                    ? 'Chưa đủ số đo để so sánh diện tích.'
                    : `Chênh lệch: ${diff > 0 ? '+' : ''}${formatAreaDisplay(Math.round(diff * 1000) / 1000)}`}
              </Text>
            )}
            {gapDays !== null && (
              <Text style={{ color: K.textBody, fontSize: T.small }}>
                {gapDays === 0 ? 'Cùng ngày' : `Cách nhau ${gapDays} ngày`}
              </Text>
            )}
            {!same && (!dateKnown(A) || !dateKnown(B)) && (
              <Muted>Một ảnh chưa rõ ngày chụp nên không tính số ngày cách nhau.</Muted>
            )}
          </View>
          <InfoTip
            testID="giai-thich-so-sanh"
            title="Cách so sánh"
            text={
              doctor
                ? 'Chênh lệch là hiệu của hai diện tích bác sĩ đã xác nhận. Hai ảnh có thể hiện ở tỷ lệ khác nhau nên không so kích thước bằng mắt. Ứng dụng không tự đánh giá mức độ hồi phục.'
                : 'Diện tích chỉ là số đo trên ảnh, không cho biết vết thương tốt hay xấu hơn. Hãy hỏi bác sĩ để được giải thích.'
            }
          />
        </View>
        {choices.length > 2 && (
          <View testID="chon-lan-kham" style={{ gap: space.s }}>
            <Segmented
              value={side === 0 ? 'truoc' : 'sau'}
              onChange={(v) => setSide(v === 'truoc' ? 0 : 1)}
              options={[
                { value: 'truoc', label: 'Đổi lần trước' },
                { value: 'sau', label: 'Đổi lần sau' },
              ]}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>
              {choices.map((v) => {
                const photo = representatives.find((i) => v.imageIds.includes(i.id))!;
                const role = photo.id === A.id ? 'Trước' : photo.id === B.id ? 'Sau' : '';
                const off = photo.id === taken.id;
                const area = areaOf(photo);
                return (
                  <Pressable
                    key={v.key}
                    testID={`lan-kham-${photo.id}`}
                    disabled={off}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: photo.id === (side === 0 ? A.id : B.id), disabled: off }}
                    accessibilityLabel={[vLabel(photo.id), area === null ? 'chưa đo' : formatAreaDisplay(area), role]
                      .filter(Boolean)
                      .join(', ')}
                    onPress={() => {
                      setAngle(null);
                      pick(side, photo.id);
                    }}
                    style={{
                      minWidth: 104,
                      minHeight: 72,
                      padding: space.s,
                      gap: space.xxs,
                      borderRadius: radius.m,
                      borderWidth: 1.5,
                      borderColor: role ? K.primary : K.border,
                      backgroundColor: K.card,
                    }}
                  >
                    <Text style={[{ color: K.text, fontWeight: '700' }, numeric]}>{recordDay(v.date, localDay())}</Text>
                    <Text style={[{ color: K.textBody, fontSize: T.caption }, numeric]}>
                      {area === null ? 'Chưa đo' : formatAreaDisplay(area)}
                    </Text>
                    {role ? (
                      <Text style={{ color: K.primary, fontSize: T.caption, fontWeight: '600' }}>{role}</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}
        {doctor && (areaA !== null || areaB !== null) && (
          <Disclosure title="Nguồn số đo">
            {areaA !== null && <Muted>Trước · {sourceText(A)}</Muted>}
            {areaB !== null && <Muted>Sau · {sourceText(B)}</Muted>}
          </Disclosure>
        )}
        {expanded !== null && (
          <Modal
            visible
            animationType="fade"
            supportedOrientations={['portrait', 'landscape']}
            onRequestClose={() => setExpanded(null)}
          >
            <FullWoundPhoto
              image={expanded ? photoB : photoA}
              rotate={expanded ? rotation : 0}
              overlay={doctor && overlay}
              title={`${expanded ? 'Sau' : 'Trước'} · ${woundName} · ${dayText(expanded ? B : A)}`}
              close={() => setExpanded(null)}
              swipe={(step) => setExpanded(Math.min(1, Math.max(0, expanded + step)))}
            />
          </Modal>
        )}
      </Screen>
    </SurfaceContext.Provider>
  );
}
