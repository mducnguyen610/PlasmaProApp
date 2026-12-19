import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Modal, PanResponder, Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Card, Chip, Disclosure, InfoRow, Muted, SectionTitle, TextLink, WoundPhoto } from '@/components/ui';
import { catalogAt, catalogName, type GroupCode } from '@/lib/criteriaCatalog';
import { resultText, savedGroups, SOURCE_LABEL, type CriteriaAssessment, type ReportData } from '@/lib/criteriaAssessment';
import { FOLLOW_UP_PLANS } from '@/lib/clinicalCatalog';
import { fmtDate } from '@/lib/format';
import type { AppData, WoundImage } from '@/lib/types';
import { C, numeric, radius, T } from '@/theme';

function limit(n: number, size: number, zoom: number) {
  const bound = size * (zoom - 1) / 2;
  return Math.min(bound, Math.max(-bound, n));
}

export function ReportPhoto({ image, compact = false }: { image: WoundImage; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0, startX: 0, startY: 0 });
  const resize = (scale: number) => { setZoom(scale); setOffset({ x: 0, y: 0, startX: 0, startY: 0 }); };
  const close = () => { setOpen(false); resize(1); };
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: () => zoom > 1,
    onPanResponderGrant: () => setOffset(prev => ({ ...prev, startX: prev.x, startY: prev.y })),
    onPanResponderMove: (_, { dx, dy }) => setOffset(prev => ({
      ...prev, x: limit(prev.startX + dx, width, zoom), y: limit(prev.startY + dy, height, zoom),
    })),
  }), [width, height, zoom]);
  return <>
    <Pressable style={compact ? { width: 72, height: 72, alignSelf: 'center', marginVertical: 6 } : undefined} testID="anh-phieu" accessibilityRole="imagebutton" accessibilityLabel="Phóng to ảnh đại diện" onPress={() => setOpen(true)}>
      <WoundPhoto image={image} fit="contain" style={{ width: '100%', aspectRatio: compact ? 1 : 16 / 9, borderRadius: compact ? radius.s : 16 }} />
      <View style={{ position: 'absolute', bottom: compact ? 2 : 8, right: compact ? 2 : 8, backgroundColor: '#0008', padding: compact ? 4 : 8, borderRadius: compact ? radius.s : 12 }}>
        <Ionicons name="expand-outline" size={compact ? 16 : 22} color="#fff" />
      </View>
    </Pressable>
    {open && <Modal visible animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <View {...pan.panHandlers} style={{ flex: 1, overflow: 'hidden' }}>
          <View style={{ transform: [{ translateX: limit(offset.x, width, zoom) }, { translateY: limit(offset.y, height, zoom) }, { scale: zoom }] }}>
            <WoundPhoto image={image} fit="contain" style={{ width, height, backgroundColor: '#000' }} />
          </View>
        </View>
        <View style={{ position: 'absolute', bottom: insets.bottom + 16, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', backgroundColor: '#000b', borderRadius: 24 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Thu nhỏ" disabled={zoom === 1} onPress={() => resize(zoom - 1)} style={{ padding: 12 }}>
            <Ionicons name="remove" size={24} color={zoom === 1 ? '#888' : '#fff'} />
          </Pressable>
          <Text style={{ color: '#fff', fontWeight: '700' }}>{zoom}×</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Phóng to" disabled={zoom === 5} onPress={() => resize(zoom + 1)} style={{ padding: 12 }}>
            <Ionicons name="add" size={24} color={zoom === 5 ? '#888' : '#fff'} />
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng ảnh" onPress={close}
          style={{ position: 'absolute', top: insets.top + 10, right: 12, padding: 12, borderRadius: 24, backgroundColor: '#0009' }}>
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>
      </View>
    </Modal>}
  </>;
}

type Group = ReturnType<typeof savedGroups>[number];

type EditGroup = (group: GroupCode) => { onPress: () => void; warning?: string };
function ResultGroup({ group, rows, index, badge, edit }: Group & { index: number; badge?: React.ReactNode; edit?: EditGroup }) {
  const [expanded, setExpanded] = useState(false);
  const [sources, setSources] = useState(false);
  const action = edit?.(group.code);
  const shown = rows.filter(({ r }) => r.status !== 'empty');
  const hasSource = shown.some(({ r }) => r.source);
  return <Card testID={'nhom-ket-qua-' + index} style={{ paddingVertical: 5 }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
      <View style={{ flex: 1 }}>
        <Disclosure open={expanded} onToggle={setExpanded} title={index + '. ' + group.title} right={action ? undefined : badge}
          below={action ? badge : undefined} summary={action?.warning} summaryTone={C.amber}>{null}</Disclosure>
      </View>
      {action && <Pressable testID={'sua-nhom-' + index} accessibilityRole="button" accessibilityLabel={'Sửa ' + group.title}
        onPress={action.onPress} style={{ minHeight: 48, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: C.primary, fontWeight: '700' }}>Sửa</Text>
      </Pressable>}
    </View>
    {expanded && <View style={{ gap: 10 }}>
      {shown.length === 0 && <Muted>Chưa có kết quả trong nhóm này.</Muted>}
      {shown.map(({ r, c }) => <View key={r.criterionId} style={{ paddingTop: 6, borderTopWidth: 1, borderColor: C.divider }}>
        <InfoRow label={r.name || c?.name || r.criterionId} value={resultText(r, c)} />
        {sources && r.source && <Muted>{SOURCE_LABEL[r.source]}</Muted>}
      </View>)}
      {hasSource && <TextLink label={sources ? 'Ẩn nguồn dữ liệu' : 'Xem nguồn dữ liệu'} onPress={() => setSources(!sources)} />}
    </View>}
  </Card>;
}

export function ReportResults({ data, a, edit, preview }: { data: AppData; a: ReportData; edit?: EditGroup; preview?: WoundImage }) {
  const cat = catalogAt(data, a.catalogVersion);
  const { width, fontScale } = useWindowDimensions();
  const stack = width / fontScale < 310;
  // Chỉ đọc các giá trị của phiếu đang hiển thị.
  const find = (id: string) => a.results.find(r => r.criterionId === id && r.status === 'assessed' && r.value != null);
  const value = (id: string) => {
    const r = a.results.find(item => item.criterionId === id);
    if (!r || r.status === 'empty') return 'Chưa ghi nhận';
    if (r.status === 'unable' && id === 'size-area') return 'Không thể đo';
    return resultText(r, cat?.criteria.find(c => c.id === id));
  };
  const length = find('size-length'), breadth = find('size-width');
  // Phiếu hiện hành không thu dài/rộng. Chỉ hiển thị mục này nếu phiếu cũ có lưu.
  const dimensions = length && breadth && length.unit === breadth.unit
    ? resultText({ ...length, unit: null }, undefined) + ' × ' + value('size-width')
    : length ? 'Dài ' + value('size-length') : breadth ? 'Rộng ' + value('size-width')
    : a.results.some(r => (r.criterionId === 'size-width' || r.criterionId === 'size-length') && r.status === 'unable') ? 'Không thể đo' : null;
  const progress = find('course-progress');
  const badge = progress ? <Chip label={value('course-progress')} tone={progress.value === 'improving' ? 'green' : progress.value === 'deteriorating' ? 'amber' : 'gray'} /> : null;
  // Khi có ảnh thu nhỏ, dành riêng hàng đầu cho diện tích và ảnh.
  const metrics = [[['Diện tích', value('size-area')]]];
  if (dimensions) {
    const size = ['Kích thước', dimensions];
    if (preview) metrics.push([size]);
    else metrics[0].push(size);
  }
  metrics.push([['Mô hạt', value('bed-gran-pct')], ['Mô hoại tử', value('bed-necrotic-pct')]]);
  return <>
    <Card testID="ket-qua-chinh" style={{ gap: 0 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingBottom: 6 }}>
        <Text style={{ fontSize: T.titleM, fontWeight: '700', color: C.text }}>Kết quả chính</Text>
        {badge}
      </View>
      {metrics.map((pair, i) => {
        const photo = i === 0 ? preview : undefined;
        const vertical = stack && !photo;
        return <View key={i} style={{ flexDirection: vertical ? 'column' : 'row', borderTopWidth: i ? 1 : 0, borderColor: C.divider }}>
          {pair.map(([label, text], j) => <View key={label} style={{ flex: vertical ? undefined : 1, paddingVertical: 10, gap: 4,
            borderColor: C.divider, borderLeftWidth: j && !vertical ? 1 : 0, paddingLeft: j && !vertical ? 12 : 0 }}>
            <Muted>{label}</Muted>
            <Text style={[numeric, { fontSize: T.titleM, fontWeight: '700', color: C.text }]}>{text}</Text>
          </View>)}
          {photo ? <ReportPhoto image={photo} compact /> : null}
        </View>;
      })}
    </Card>
    <View testID="ket-qua-danh-muc" style={{ gap: 10 }}>
      <SectionTitle right={<Muted>{cat ? catalogName(cat) : 'Phiên bản ' + a.catalogVersion}</Muted>}>Chi tiết đánh giá</SectionTitle>
      {savedGroups(data, a).map((g, i) => <ResultGroup key={g.group.code} {...g} index={i+1} edit={edit}
        badge={g.group.code === 'course' ? badge : null} />)}
    </View>
  </>;
}

export function AssessmentReport({ data, a }: { data: AppData; a: CriteriaAssessment }) {
  return <>
    <ReportResults data={data} a={a} />
    <Card>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Ionicons name="calendar-outline" color={C.primary} size={22} />
        <Text style={{ color: C.text, fontSize: T.titleM, fontWeight: '700' }}>Hướng theo dõi</Text>
      </View>
      <Text style={{ color: C.textBody }}>{FOLLOW_UP_PLANS.find(x => x.code === a.followUp)?.label ?? a.followUp}</Text>
      <InfoRow label="Tái đánh giá" value={a.reviewDate === 'undetermined' ? 'Chưa xác định' : fmtDate(a.reviewDate)} />
    </Card>
  </>;
}
