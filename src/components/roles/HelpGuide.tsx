import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { Children, useRef, useState, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { GestureGuide, hasGestureGuide } from '../capture/GestureGuide';
import { GuideSteps, reading } from '../capture/GuideSteps';
import { CaptureLessons } from '../capture/CaptureLessons';
import { LockableScrollView } from '@/components/base/scrollLock';
import { CaptureDocument } from '../capture/CaptureDocument';
import { NavCircle } from '../base/NavCircle';
import { FontScaleContext, Text, TextInput } from '../base/Text';
import { DEVICE_THRESHOLDS } from '@/lib/equipment/deviceCheck';
import { captureTopics, type Topic } from '@/lib/roles/doctorHelp';
import { hasHelp, helpBook, type HelpTopic } from '@/lib/roles/help';
import { searchBook, type HelpBook } from '@/lib/roles/helpBook';
import { useStore } from '@/lib/store';
import {
  C,
  APP_SCALE,
  FONT_SCALE,
  inkFor,
  primaryActionWeight,
  radius,
  size,
  T,
  space,
  radiusExtra,
  raised,
} from '@/theme';

type Props = { topic?: HelpTopic; color: string; dark?: boolean };
const center = { alignItems: 'center', justifyContent: 'center' } as const;
const row = { flexDirection: 'row', alignItems: 'center', gap: space.s } as const;
const touch = { ...center, height: 48, width: 48 } as const;
/** Hộp hướng dẫn dùng hệ số chữ 1 nên đặt sẵn cỡ 20/28 như tiêu đề các hộp thông báo khác. */
const boxTitle = { fontSize: T.titleL, lineHeight: 28, fontWeight: '600', paddingVertical: space.s } as const;
const title = { fontSize: T.titleL, fontWeight: '700' } as const;
const button = { ...center, borderRadius: radius.m, padding: space.m, minHeight: 50 } as const;
const symbols = [
  ['capture-tap', 'Chạm một lần'],
  ['capture-done', 'Đã ghi nhận'],
  ['capture-skip', 'Bỏ qua'],
  ['capture-draw-outline', 'Khoanh thủ công'],
  ['capture-edit-outline', 'Chỉnh đường viền'],
  ['capture-undo', 'Hoàn tác'],
  ['capture-redo', 'Làm lại'],
] as const;
const groupOf = (book: HelpBook, id: string) => book.groups.findIndex((g) => g[2].includes(id));
const CAPTURE: readonly string[] = [...captureTopics, 'draft', 'tools', 'region'];

/** Hình minh họa riêng chỉ có ở bài của bác sĩ. Các bài khác dùng biểu tượng của nhóm. */
function Illustration({ id, icon, clinical }: { id: string; icon: AppIconName; clinical: boolean }) {
  if (!clinical) return <AppIcon name={icon} size={44} color={C.primary} />;
  if (id === 'records' || id === 'barcode')
    return (
      <View style={row}>
        <View style={[row, { backgroundColor: C.card, borderRadius: radius.m, padding: space.m }]}>
          <AppIcon name="person-outline" color={C.textSoft} size={24} />
          <Text style={{ fontSize: T.titleM, color: C.text }}>BN-003</Text>
        </View>
        <View style={{ backgroundColor: C.primary, padding: space.s, borderRadius: radius.m }}>
          <AppIcon name="barcode-outline" color={C.onPrimary} size={24} />
        </View>
      </View>
    );
  if (!['capture', 'fit', 'calib', 'head', 'target', 'outline', 'tissue', 'verify'].includes(id))
    return <AppIcon name={icon} size={44} color={C.primary} />;
  const points =
    id === 'calib'
      ? []
      : id === 'outline'
        ? [
            [30, 47],
            [69, 21],
            [108, 47],
            [69, 73],
          ]
        : [[69, 47]];
  return (
    <Svg width={158} height={92} viewBox="0 0 158 92">
      <Rect x={5} y={3} width={148} height={86} rx={12} fill={C.card} />
      <Ellipse
        cx={69}
        cy={47}
        rx={39}
        ry={26}
        fill={C.redBorder}
        stroke={id === 'outline' ? C.primary : C.red}
        strokeWidth={2}
      />
      {id === 'calib' ? (
        <Rect x={112} y={10} width={28} height={28} fill={C.card} stroke={C.onNavyWarn} strokeWidth={3} />
      ) : (
        <>
          <Rect x={112} y={10} width={28} height={28} fill={C.navy} />
          <Circle cx={126} cy={24} r={8} fill={C.card} />
        </>
      )}
      {id === 'tissue' && <Ellipse cx={84} cy={45} rx={15} ry={12} fill={C.onNavyWarn} stroke={C.navy} />}
      {id === 'head' && <Path d="M69 47 L42 10 L43 23 M42 10 L55 14" stroke={C.primary} strokeWidth={3} fill="none" />}
      {points.map(([x, y]) => (
        <Circle key={x + '-' + y} cx={x} cy={y} r={5} fill={C.primary} stroke={C.card} strokeWidth={2} />
      ))}
    </Svg>
  );
}

export function HelpButton({ compact, ...props }: Props & { compact?: boolean }) {
  const role = useStore().me?.role;
  const topic = props.topic && hasHelp(role, props.topic) ? props.topic : undefined;
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={topic && role ? 'Hướng dẫn: ' + helpBook(role).lessons[topic].title : 'Hướng dẫn'}
        testID="mo-huong-dan"
        style={[touch, compact && { width: size.touch }]}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
      >
        <AppIcon line name="help-circle-outline" size={24} color={props.color} />
      </Pressable>
      {open && <Guide {...props} topic={topic} close={() => setOpen(false)} />}
    </>
  );
}

// Một modal duy nhất để không đổi route, mất vị trí cuộn hoặc khởi động lại camera.
export function Guide({ topic, dark, close }: Props & { close: () => void }) {
  const safe = useSafeAreaInsets();
  const { me } = useStore();
  const role = me?.role ?? 'doctor';
  const [training, setTraining] = useState<'standard' | 'sections' | 'planes'>();
  const book = helpBook(role);
  const { lessons } = book;
  const chapters = book.groups;
  const doctor = role === 'doctor';
  // Minh họa động tác chỉ có trong sách của bác sĩ; bài cùng tên của vai trò khác không dùng.
  const gesture = (id: string) => doctor && hasGestureGuide(id as Topic);
  const captureIndex = doctor ? groupOf(book, 'capture') : -1;
  const iconOf = (id: string) => chapters[groupOf(book, id)][1] as AppIconName;
  type Page = { screen: 'sheet' | 'library' | 'chapter'; chapter?: number; articleId?: string; documentOpen?: boolean };
  const [pages, setPages] = useState<Page[]>([{ screen: topic ? 'sheet' : 'library' }]);
  const current = pages[pages.length - 1];
  const { screen, chapter = 0, articleId, documentOpen } = current;
  const [query, setQuery] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const offsets = useRef(new WeakMap<Page, number>());
  const restore = useRef<Page | null>(null);
  const sheet = !documentOpen && screen === 'sheet' && topic;
  const K = inkFor(dark ? 'stage' : 'light');
  const card = dark ? { backgroundColor: K.card, borderRadius: radius.card } : {};
  // Nền sáng: danh sách và bài đọc nằm thẳng trên nền. Nền tối của buồng chụp vẫn cần khối để tách khỏi ảnh.
  const cardPad = dark ? space.m : 0;
  // Mỗi nhóm lối vào là một thẻ bóng; phần học chụp là khối chính, bo lớn hơn (DESIGN_SYSTEM.md 1.10).
  const group = dark
    ? card
    : { ...raised, backgroundColor: K.card, borderRadius: radius.card, paddingHorizontal: space.m };
  const list = (rows: ReactNode) => (
    <View style={group}>
      {Children.toArray(rows).map((row, i) => (
        <View key={i} style={!dark && i > 0 && { borderTopWidth: 1, borderTopColor: K.divider }}>
          {row}
        </View>
      ))}
    </View>
  );
  const back = () => {
    if (pages.length === 1) return close();
    Keyboard.dismiss();
    offsets.current.delete(current);
    restore.current = pages[pages.length - 2];
    setPages(pages.slice(0, -1));
  };
  function push(page: Page) {
    Keyboard.dismiss();
    setPages([...pages, page]);
  }
  function read(index: number, start?: string) {
    push({ screen: 'chapter', chapter: index, articleId: start });
  }
  const heading = documentOpen
    ? 'Tài liệu buồng chụp'
    : sheet
      ? lessons[sheet].title
      : screen === 'chapter'
        ? chapters[chapter][0]
        : 'Hướng dẫn';
  const link = (label: string, icon: AppIconName, onPress: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        row,
        {
          minHeight: dark ? 60 : 52,
          paddingVertical: space.s,
          paddingHorizontal: cardPad,
          backgroundColor: pressed ? K.primarySoft : K.card,
          borderRadius: radius.m,
        },
      ]}
    >
      <AppIcon name={icon} color={K.primary} size={24} />
      <Text style={{ color: K.text, flex: 1, fontSize: T.titleM, fontWeight: '600' }}>{label}</Text>
      <AppIcon name="chevron-forward" color={K.textSoft} size={20} />
    </Pressable>
  );
  const matches = query.trim() ? searchBook(book, query) : [];
  const ids: readonly string[] = chapters[chapter][2];
  const selected = articleId ?? (ids.length === 1 ? ids[0] : undefined);
  const article = selected && lessons[selected];
  const section = (label: string) => (
    <Text accessibilityRole="header" style={{ color: K.text, ...title }}>
      {label}
    </Text>
  );
  const paragraph = (line: string) => <Text style={{ ...reading, color: K.text, flexShrink: 1 }}>{line}</Text>;
  const context = screen === 'sheet' ? topic : screen === 'chapter' ? selected : undefined;
  const showDocument =
    doctor &&
    ((context && (CAPTURE.includes(context) || ['photo', 'select', 'visit'].includes(context))) ||
      (screen === 'chapter' && chapter === captureIndex));
  const documentLink = () =>
    link('Xem tài liệu', 'document-text-outline', () => push({ ...current, documentOpen: true }));
  if (training && doctor && me)
    return (
      <FontScaleContext.Provider value={APP_SCALE}>
        <CaptureLessons doctorId={me.id} mode={training} close={() => setTraining(undefined)} />
      </FontScaleContext.Provider>
    );
  return (
    <FontScaleContext.Provider value={FONT_SCALE}>
      <Modal transparent animationType="fade" visible onRequestClose={back}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{
            flex: 1,
            justifyContent: 'center',
            paddingHorizontal: sheet ? 20 : 0,
            backgroundColor: C.scrimSheet,
          }}
        >
          <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
          <View
            testID={sheet ? 'hop-huong-dan-nhanh' : undefined}
            accessibilityViewIsModal
            style={{
              backgroundColor: K.bg,
              paddingBottom: sheet ? 20 : safe.bottom + 10,
              paddingTop: sheet ? 8 : safe.top + 6,
              ...(sheet ? { maxHeight: '85%', borderRadius: radius.sheet } : { flex: 1 }),
              width: '100%',
              maxWidth: sheet ? 480 : undefined,
              alignSelf: 'center',
            }}
          >
            <View
              style={[
                row,
                {
                  paddingLeft: sheet ? 20 : 8,
                  paddingRight: space.s,
                  paddingVertical: sheet ? 0 : 4,
                  maxWidth: 720,
                  width: '100%',
                  alignSelf: 'center',
                },
                sheet && { alignItems: 'flex-start' },
              ]}
            >
              {pages.length > 1 ? (
                <NavCircle action="back" label="Quay lại hướng dẫn" dark={dark} onPress={back} />
              ) : (
                !sheet && <View style={touch} />
              )}
              <Text
                accessibilityRole="header"
                style={[
                  title,
                  sheet ? boxTitle : { fontSize: T.stat, textAlign: 'center' },
                  { color: K.text, flex: 1 },
                ]}
              >
                {heading}
              </Text>
              <NavCircle action="close" label="Đóng hướng dẫn" dark={dark} onPress={close} />
            </View>
            <LockableScrollView
              key={pages.length}
              ref={scroll}
              testID="noi-dung-huong-dan"
              scrollEventThrottle={16}
              onScroll={(e) => offsets.current.set(current, Math.max(0, e.nativeEvent.contentOffset.y))}
              onContentSizeChange={() => {
                if (restore.current !== current) return;
                restore.current = null;
                scroll.current?.scrollTo({ y: offsets.current.get(current) ?? 0, animated: false });
              }}
              keyboardShouldPersistTaps="handled"
              style={{ flexShrink: 1 }}
              contentContainerStyle={{
                padding: sheet ? 20 : 16,
                paddingTop: sheet ? 4 : 16,
                gap: sheet ? 12 : 18,
                width: '100%',
                maxWidth: 720,
                alignSelf: 'center',
              }}
            >
              {documentOpen ? (
                <CaptureDocument topic={context as Topic | undefined} dark={dark} />
              ) : sheet ? (
                <>
                  {!showDocument && !gesture(sheet) && (
                    <View
                      accessible={false}
                      style={[center, { minHeight: 106, borderRadius: radius.card, backgroundColor: K.primarySoft }]}
                    >
                      <Illustration id={sheet} icon={iconOf(sheet)} clinical={doctor} />
                    </View>
                  )}
                  {gesture(sheet) && <GestureGuide key={sheet} topic={sheet as Topic} dark={dark} />}
                  <GuideSteps box lines={lessons[sheet].quick} dark={dark} />
                  {showDocument && <View style={card}>{documentLink()}</View>}
                  {doctor && ['photo', 'draft', 'region'].includes(sheet) ? paragraph(lessons[sheet].note) : null}
                  <Pressable
                    accessibilityRole="button"
                    style={button}
                    onPress={() => read(groupOf(book, sheet), sheet)}
                  >
                    <Text style={{ color: K.primary, fontWeight: '600', fontSize: T.titleM }}>
                      Xem hướng dẫn đầy đủ
                    </Text>
                  </Pressable>
                  <View style={card}>
                    {link('Tất cả hướng dẫn', 'book-outline', () => push({ screen: 'library' }))}
                  </View>
                </>
              ) : screen === 'chapter' ? (
                <>
                  {article ? (
                    <>
                      {article.title !== heading && (
                        <Text accessibilityRole="header" style={[title, { color: K.text }]}>
                          {article.title}
                        </Text>
                      )}
                      {selected && gesture(selected) && (
                        <GestureGuide key={selected} topic={selected as Topic} dark={dark} />
                      )}
                      {doctor &&
                        selected === 'tools' &&
                        symbols.map(([icon, label]) => (
                          <View key={icon} style={row}>
                            <AppIcon name={icon} size={24} color={K.primary} />
                            {paragraph(label)}
                          </View>
                        ))}
                      <View style={{ ...card, gap: space.s, padding: cardPad }}>
                        {section('Mục đích')}
                        {paragraph(article.purpose)}
                      </View>
                      <View style={{ ...card, gap: space.m, padding: cardPad }}>
                        {section('Cách thực hiện')}
                        <GuideSteps lines={article.steps} dark={dark} />
                      </View>
                      <View style={{ ...card, gap: space.s, padding: cardPad }}>
                        {section('Kết quả')}
                        {paragraph(article.result)}
                      </View>
                      <View
                        style={{
                          gap: space.s,
                          padding: space.m,
                          backgroundColor: K.primarySoft,
                          borderRadius: radius.m,
                        }}
                      >
                        {section('Lưu ý')}
                        {paragraph(article.note)}
                      </View>
                      {selected === 'errors' && (
                        <View testID="bang-su-co" style={{ gap: space.m }}>
                          {section('Tra cứu sự cố')}
                          {book.issues.map((x) => (
                            <View key={x.code} testID={'su-co-tra-cuu-' + x.code} style={{ gap: space.s }}>
                              <Text style={{ color: K.text, fontWeight: '700', fontSize: T.titleM }}>{x.problem}</Text>
                              {paragraph(x.meaning)}
                              {paragraph(x.fix)}
                            </View>
                          ))}
                          {paragraph(
                            `Ứng dụng cảnh báo khi pin còn ${Math.round(DEVICE_THRESHOLDS.batteryLowFraction * 100)}% trở xuống hoặc bộ nhớ trống dưới ${DEVICE_THRESHOLDS.storageLowBytes / (1024 * 1024)} MB.`,
                          )}
                        </View>
                      )}
                    </>
                  ) : (
                    list(ids.map((id) => link(lessons[id].title, iconOf(id), () => read(chapter, id))))
                  )}
                </>
              ) : (
                <>
                  <View
                    style={[
                      row,
                      { borderWidth: 1, borderColor: K.border, borderRadius: radius.m, paddingHorizontal: space.m },
                    ]}
                  >
                    <AppIcon name="search-outline" size={24} color={K.textSoft} />
                    <TextInput
                      value={query}
                      onChangeText={setQuery}
                      placeholder="Tìm hướng dẫn"
                      accessibilityLabel="Tìm hướng dẫn"
                      placeholderTextColor={K.textSoft}
                      style={{ color: K.text, fontSize: T.titleM, flex: 1, minHeight: 48 }}
                    />
                    {!!query && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Xóa từ khóa tìm kiếm"
                        style={touch}
                        onPress={() => setQuery('')}
                      >
                        <AppIcon name="close-circle" size={24} color={K.textSoft} />
                      </Pressable>
                    )}
                  </View>
                  {query.trim() ? (
                    matches.length ? (
                      list(matches.map((id) => link(lessons[id].title, iconOf(id), () => read(groupOf(book, id), id))))
                    ) : (
                      <Text style={{ ...reading, color: K.text }}>
                        Không tìm thấy hướng dẫn phù hợp. Hãy thử từ khóa khác.
                      </Text>
                    )
                  ) : (
                    <>
                      {doctor && (
                        <View
                          style={{
                            ...group,
                            ...(dark ? null : { borderRadius: radiusExtra.main, padding: space.l }),
                            ...(dark ? { padding: cardPad } : null),
                            gap: space.xs,
                          }}
                        >
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Chụp ảnh và gán nhãn"
                            onPress={() => read(captureIndex)}
                            style={[row, { flexWrap: 'wrap' }]}
                          >
                            <Illustration id="capture" icon="scan-outline" clinical />
                            <View style={{ flexGrow: 1, flexBasis: 145, gap: space.xs }}>
                              <Text style={[title, { color: K.text }]}>Chụp ảnh và gán nhãn</Text>
                            </View>
                          </Pressable>
                          {!!me &&
                            link('Học chụp toàn vết', 'camera-outline', () => {
                              Keyboard.dismiss();
                              setTraining('standard');
                            })}
                          {!!me &&
                            link('Học chụp từng phần', 'camera-outline', () => {
                              Keyboard.dismiss();
                              setTraining('sections');
                            })}
                          {!!me &&
                            link('Học chụp hai mặt', 'camera-outline', () => {
                              Keyboard.dismiss();
                              setTraining('planes');
                            })}
                          {documentLink()}
                        </View>
                      )}
                      {'start' in lessons && (
                        <View style={group}>
                          {link('Bắt đầu sử dụng', 'compass-outline', () => read(groupOf(book, 'start'), 'start'))}
                        </View>
                      )}
                      <Text style={[title, { color: K.text }]}>Theo chức năng</Text>
                      {list(
                        chapters.map(([label, icon], i) =>
                          i === captureIndex || label === 'Bắt đầu sử dụng'
                            ? null
                            : link(label, icon as AppIconName, () => read(i)),
                        ),
                      )}
                    </>
                  )}
                </>
              )}
              {!documentOpen && !sheet && showDocument && <View style={group}>{documentLink()}</View>}
              {!!sheet && book.related[sheet] && (
                <View style={{ gap: space.s }}>
                  <Text accessibilityRole="header" style={{ color: K.textSoft, fontSize: T.body }}>
                    Xem thêm
                  </Text>
                  {list(
                    book.related[sheet].map((id) =>
                      link(lessons[id].title, iconOf(id), () => read(groupOf(book, id), id)),
                    ),
                  )}
                </View>
              )}
            </LockableScrollView>
            {!!sheet && (
              <Pressable
                accessibilityRole="button"
                style={[button, { backgroundColor: C.action, marginHorizontal: space.l, marginTop: space.s }]}
                onPress={close}
              >
                <Text style={{ color: C.onPrimary, fontSize: T.titleM, fontWeight: primaryActionWeight.doctor }}>
                  Đã hiểu
                </Text>
              </Pressable>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </FontScaleContext.Provider>
  );
}
