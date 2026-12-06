import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, useWindowDimensions, View } from 'react-native';

import { HistoryPhotoTile, photoDay } from '@/components/history';
import { Text } from '@/components/Text';
import { Card, Choices, Disclosure, Empty, Header, Muted, Screen, SearchField, useLayoutTier } from '@/components/ui';
import { imageRow, inRange, type RangeKey } from '@/lib/imageRows';
import { formatAreaDisplay } from '@/lib/naming';
import { matchesCode } from '@/lib/patientIdentity';
import { todayIso, useStore } from '@/lib/store';
import { C, layout, size, T } from '@/theme';

/**
 * 01/12/2026 (demo ĐH Y Hà Nội, mục 12.2): Hình ảnh của bác sĩ. Lọc theo hồ sơ (mã), vết thương và thời gian.
 * 02/12/2026 (album ảnh ba tầng): tầng 1 là lưới ảnh (hai cột trên điện thoại). Mỗi ô: ảnh tỉ lệ 4:3 cắt vừa khung (không kéo giãn),
 * chip trạng thái đo (số đo bác sĩ hoặc "Chưa đo"), ngày chụp, một dòng "BN · VT" để phân biệt khi album có nhiều bệnh nhân.
 * Nhận diện, AI/AR, tham chiếu, kiểm chứng không mất: chuyển sang màn Chi tiết ảnh (tầng 3). Chạm ô mở màn Xem ảnh (tầng 2).
 * Danh sách dùng FlatList (chỉ dựng ô đang thấy). Màn này ở lại dưới màn Xem ảnh trong ngăn xếp nên ô tìm, bộ lọc và vị trí cuộn giữ nguyên khi quay lại.
 */
export default function DoctorImages() {
  const { data, me } = useStore();
  const [q, setQ] = useState('');
  const [wf, setWf] = useState('all');
  const [range, setRange] = useState<RangeKey>('all');
  const { width } = useWindowDimensions();
  const tier = useLayoutTier();
  const mine = data.patients.filter((p) => p.doctorId === me?.id && !p.archivedAt);
  const matched = mine.filter((p) => matchesCode(p, q));
  const single = q.trim() && matched.length === 1 ? matched[0] : undefined;
  const woundOpts = single ? data.wounds.filter((w) => w.patientId === single.id) : [];
  const today = todayIso();
  const rows = data.images
    .filter((im) => matched.some((p) => p.id === im.patientId))
    .filter((im) => wf === 'all' || !single || im.woundId === wf)
    .map((im) => ({ im, row: imageRow(im, data.patients, data.wounds, formatAreaDisplay) }))
    .filter(({ row }) => inRange(row, range, today))
    .sort((a, b) => b.row.capturedAt.localeCompare(a.row.capturedAt) || b.im.id.localeCompare(a.im.id));
  // Bề rộng ô: cùng lề và bề rộng tối đa với Screen; hai cột trên điện thoại, ba hoặc bốn cột khi rộng.
  const gutter = layout.gutter[tier];
  const content = Math.min(width, size.maxContent + gutter * 2) - gutter * 2;
  const cols = content >= 600 ? 4 : content >= 420 ? 3 : 2;
  const gap = 12;
  const tileW = Math.floor((content - gap * (cols - 1)) / cols);
  const filtered = !!q.trim() || range !== 'all' || wf !== 'all';
  // Vị trí cuộn: màn album ở lại dưới màn Xem ảnh nên ô tìm và bộ lọc còn nguyên; trên web vùng cuộn bị ẩn có thể mất vị trí,
  // nên lưu vị trí khi cuộn và đặt lại khi màn được mở lại. Chạm hai lần liền vào một ô chỉ mở Xem ảnh một lần.
  const listRef = useRef<FlatList>(null);
  const offset = useRef(0);
  const saved = useRef(0);
  const navAt = useRef(false);
  const focused = useRef(true);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    const y = saved.current;
    saved.current = 0;
    if (y <= 0) return () => { focused.current = false; };
    // Đặt lại vài lần trong lúc màn hiện ra (trên web vùng cuộn chỉ nhận vị trí khi đã hiển thị).
    const go = () => listRef.current?.scrollToOffset({ offset: y, animated: false });
    const timers = [0, 120, 350].map((t) => setTimeout(go, t));
    return () => { focused.current = false; timers.forEach(clearTimeout); };
  }, []));
  const open = (woundId: string, imageId: string) => {
    if (navAt.current) return;
    navAt.current = true;
    // Ghi vị trí ngay lúc mở ảnh; sự kiện cuộn phát sinh khi màn bị ẩn không ghi đè giá trị này.
    saved.current = offset.current;
    setTimeout(() => { navAt.current = false; }, 1000);
    router.push({ pathname: '/wound-history/[woundId]/anh/[imageId]', params: { woundId, imageId } });
  };

  const head = <View style={{ gap: 12, marginBottom: 12 }}>
    <SearchField label="Lọc theo mã bệnh nhân" value={q} onChangeText={(v) => { setQ(v); setWf('all'); }} placeholder="Ví dụ BN001" />
    <Card style={{ paddingVertical: 4 }}>
      <Disclosure title="Bộ lọc" icon="funnel-outline" summary={`${range === 'all' ? 'Mọi thời gian' : `${range} ngày`}${single && wf !== 'all' ? ` · ${woundOpts.find((w) => w.id === wf)?.code}` : ''}`}>
        <View style={{ gap: 10, paddingBottom: 10 }}>
          <Choices<RangeKey> value={range} onChange={setRange} options={[{ value: 'all', label: 'Mọi thời gian' }, { value: '7', label: '7 ngày' }, { value: '30', label: '30 ngày' }, { value: '90', label: '90 ngày' }]} />
          {single ? <Choices value={wf} onChange={setWf} options={[{ value: 'all', label: 'Mọi vết thương' }, ...woundOpts.map((w) => ({ value: w.id, label: w.code }))]} />
            : <Muted>Nhập đúng một mã bệnh nhân để lọc theo vết thương.</Muted>}
        </View>
      </Disclosure>
    </Card>
    <Text style={{ color: C.textSoft, fontWeight: '700', fontSize: T.small }} testID="dem-anh">{filtered ? `${rows.length} ảnh khớp bộ lọc` : 'Tất cả ảnh'}</Text>
  </View>;

  return (
    <Screen header={<Header home="/doctor" title="Hình ảnh" subtitle={`${rows.length} ảnh`} />}
      renderList={(style) => (
        <FlatList
          testID="danh-sach-anh"
          ref={listRef}
          // Chỉ ghi vị trí khi màn đang hiện: lúc màn bị ẩn, trình duyệt có thể đưa vùng cuộn về 0.
          onScroll={(e) => { if (focused.current) offset.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={32}
          data={rows}
          key={cols}
          numColumns={cols}
          keyExtractor={(r) => r.im.id}
          contentContainerStyle={style}
          columnWrapperStyle={cols > 1 ? { gap } : undefined}
          ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
          ListHeaderComponent={head}
          ListEmptyComponent={<Card><Empty icon="images-outline" text="Không có ảnh phù hợp bộ lọc." /></Card>}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          windowSize={7}
          renderItem={({ item: { im, row } }) => (
            <HistoryPhotoTile testID={`anh-${im.id}`} image={im} width={tileW}
              title={photoDay(im)} sub={`${row.patientCode} · ${row.woundCode}`}
              label={`Xem ảnh ${im.id}, ${row.patientCode} ${row.woundCode}, ${photoDay(im)}, ${im.areaCm2 !== null ? formatAreaDisplay(im.areaCm2) : 'chưa đo'}`}
              onPress={() => open(im.woundId, im.id)} />
          )}
        />
      )} />
  );
}
