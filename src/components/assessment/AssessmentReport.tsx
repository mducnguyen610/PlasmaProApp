import { AreaMethod } from '@/components/wound/AreaMethod';
import { WoundPhotoPreview } from '@/components/images/PhotoViewer';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/base/Text';
import { TissueDonut } from '@/components/wound/TissueDonut';
import { FoldCard, InfoRow, MainCard, Muted, SectionTitle, TextLink } from '@/components/base/ui';
import { assessmentPages, catalogAt, isV1, type GroupCode } from '@/lib/assessment/criteriaCatalog';
import {
  resultText,
  savedGroups,
  SOURCE_LABEL,
  type CriteriaAssessment,
  type ReportData,
} from '@/lib/assessment/criteriaAssessment';
import { slicesOfSaved } from '@/lib/measure/tissueChart';
import { REGION_CHOICES } from '@/lib/measure/tissueRegions';
import type { AppData, WoundImage } from '@/lib/types';
import { methodOfArea } from '@/lib/wound/visits';
import { C, numeric, space, T, typeScale } from '@/theme';

export function ReportPhoto({ image, compact = false }: { image: WoundImage; compact?: boolean }) {
  return (
    <WoundPhotoPreview
      compact={compact}
      testID="anh-phieu"
      label="Phóng to ảnh đại diện"
      title="Ảnh đại diện"
      image={image}
    />
  );
}

type Group = ReturnType<typeof savedGroups>[number];

type EditGroup = (group: GroupCode) => { onPress: () => void; warning?: string };
function ResultGroup({
  group,
  rows,
  index,
  edit,
  open,
  onToggle,
}: Group & { index: number; edit?: EditGroup; open: boolean; onToggle: (next: boolean) => void }) {
  const [sources, setSources] = useState(false);
  const action = edit?.(group.code);
  const shown = rows.filter(({ r }) => r.status !== 'empty');
  const hasSource = shown.some(({ r }) => r.source);
  return (
    <FoldCard
      testID={'nhom-ket-qua-' + index}
      title={index + '. ' + group.title}
      note={action ? undefined : shown.length + ' mục'}
      action={
        action ? (
          <View testID={'sua-nhom-' + index}>
            <TextLink end label="Sửa" accessibilityLabel={'Sửa ' + group.title} onPress={action.onPress} />
          </View>
        ) : undefined
      }
      open={open}
      onToggle={onToggle}
      alwaysVisible={
        action?.warning ? <Text style={{ color: C.amber, fontSize: T.small }}>{action.warning}</Text> : null
      }
    >
      {shown.length === 0 && <Muted>Chưa có kết quả trong nhóm này.</Muted>}
      {shown.map(({ r, c }) => (
        <View key={r.criterionId} style={{ paddingTop: space.s, borderTopWidth: 1, borderColor: C.divider }}>
          <InfoRow label={r.name || c?.name || r.criterionId} value={resultText(r, c)} />
          {sources && r.source && <Muted>{SOURCE_LABEL[r.source]}</Muted>}
        </View>
      ))}
      {hasSource && (
        <TextLink label={sources ? 'Ẩn nguồn dữ liệu' : 'Xem nguồn dữ liệu'} onPress={() => setSources(!sources)} />
      )}
    </FoldCard>
  );
}

export function ReportResults({
  data,
  a,
  edit,
  preview,
  chart,
  photos,
  between,
  mainOnly,
  onMainLayout,
}: {
  data: AppData;
  a: ReportData;
  edit?: EditGroup;
  /** Khung xem 5 ảnh của phiếu đang điền, thay cho ảnh đại diện để màn chỉ có một ảnh lớn. null: ảnh nằm ngoài thẻ. */
  photos?: ReactNode;
  /** Phần đặt giữa kết quả chính và chi tiết. */
  between?: ReactNode;
  mainOnly?: boolean;
  onMainLayout?: (y: number) => void;
  preview?: WoundImage;
  chart?: ReactNode;
}) {
  const [shut, setShut] = useState<Record<string, boolean>>({});
  const cat = catalogAt(data, a.catalogVersion);
  // Chỉ đọc các giá trị của phiếu đang hiển thị.
  const find = (id: string) =>
    a.results.find((r) => r.criterionId === id && r.status === 'assessed' && r.value != null);
  const value = (id: string) => {
    const r = a.results.find((item) => item.criterionId === id);
    if (!r || r.status === 'empty') return 'Chưa đánh giá';
    if (r.status === 'unable' && id === 'size-area') return 'Không thể đo';
    return resultText(
      r,
      cat?.criteria.find((c) => c.id === id),
    );
  };
  const length = find('size-length'),
    breadth = find('size-width');
  // Phiếu hiện hành không thu dài/rộng. Chỉ hiển thị mục này nếu phiếu cũ có lưu.
  const dimensions =
    length && breadth && length.unit === breadth.unit
      ? resultText({ ...length, unit: null }, undefined) + ' × ' + value('size-width')
      : length
        ? 'Dài ' + value('size-length')
        : breadth
          ? 'Rộng ' + value('size-width')
          : a.results.some(
                (r) => (r.criterionId === 'size-width' || r.criterionId === 'size-length') && r.status === 'unable',
              )
            ? 'Không thể đo'
            : null;
  // Khi sửa, hoặc phiếu V1.0 hiện hành, mỗi thẻ tương ứng đúng một bước nhập phiếu.
  const groups = savedGroups(data, a);
  const sections =
    cat && (edit || isV1(cat))
      ? assessmentPages(cat).map((page) => ({
          group: { code: page.groups[0], title: page.title },
          rows: groups.filter((g) => page.groups.includes(g.group.code)).flatMap((g) => g.rows),
        }))
      : groups;
  const areaMethod = a.areaMethod ?? (preview ? methodOfArea(preview) : undefined);
  // Số mục chính ngoài diện tích: kích thước, tiến triển và dấu hiệu nghi nhiễm trùng luôn hiện, kể cả khi chưa đánh giá.
  const metrics: [string, string][] = [];
  if (dimensions) metrics.push(['Kích thước', dimensions]);
  const asked = (id: string) => a.results.some((r) => r.criterionId === id);
  if (asked('course-progress')) metrics.push(['Tiến triển, bác sĩ chọn', value('course-progress')]);
  if (asked('sym-infection')) metrics.push(['Dấu hiệu nghi nhiễm trùng', value('sym-infection')]);
  // Chưa khoanh vùng thì không có tỷ lệ, nhưng bác sĩ đã ghi thấy hay không thấy loại mô đó.
  const seen = find('bed-tissue')?.value;
  const tissue = (code: string, id: string) =>
    find(id) || !Array.isArray(seen) ? value(id) : seen.includes(code) ? 'Có' : 'Không thấy';
  const slices = slicesOfSaved(a.results, a.tissueCoverage);
  // Loại mô bác sĩ ghi thấy nhưng chưa khoanh, và mô hoại tử không thấy, không nằm trong biểu đồ nên ghi bằng chữ.
  const unseen =
    !slices || !Array.isArray(seen)
      ? []
      : REGION_CHOICES.flatMap((t) =>
          slices.some((x) => x.code === t.code)
            ? []
            : seen.includes(t.code)
              ? [`${t.label}: có, chưa khoanh vùng`]
              : t.code === 'necrotic'
                ? [`${t.label}: không thấy`]
                : [],
        );
  // Có tỷ lệ thì biểu đồ đã nêu đủ từng loại mô.
  if (!slices)
    metrics.push(
      ['Mô hạt', tissue('granulation', 'bed-gran-pct')],
      ['Mô hoại tử', tissue('necrotic', 'bed-necrotic-pct')],
    );
  const allShut = sections.length > 0 && sections.every((g) => shut[g.group.code]);
  return (
    <>
      <View onLayout={(e) => onMainLayout?.(e.nativeEvent.layout.y)}>
        <MainCard
          testID="ket-qua-chinh"
          photo={photos ?? (preview && photos === undefined ? <ReportPhoto image={preview} /> : null)}
        >
          <View
            style={[
              { gap: space.xxs },
              // Tách số đo khỏi hàng nút của ảnh, cùng kiểu vạch với các mục dưới.
              !!photos && { borderTopWidth: 1, borderColor: C.divider, paddingTop: space.s },
            ]}
          >
            {/* Có bộ ảnh ở đầu thẻ thì số đo gọn trong một hàng, nhường chỗ cho ảnh. */}
            <View
              style={
                photos
                  ? {
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      columnGap: space.m,
                    }
                  : { gap: space.xxs }
              }
            >
              <Muted>Diện tích</Muted>
              <Text
                style={[
                  numeric,
                  /\d/.test(value('size-area'))
                    ? { fontSize: typeScale.stat.size, lineHeight: typeScale.stat.line }
                    : { fontSize: T.titleM },
                  { fontWeight: '700', color: C.text },
                ]}
              >
                {value('size-area')}
              </Text>
            </View>
            {find('size-area') ? <AreaMethod method={areaMethod} /> : null}
          </View>
          {metrics.map(([label, text]) =>
            edit ? (
              <View key={label} style={{ borderTopWidth: 1, borderColor: C.divider, paddingTop: space.s }}>
                <InfoRow stack label={label} value={text} />
              </View>
            ) : (
              <View
                key={label}
                style={{ borderTopWidth: 1, borderColor: C.divider, paddingTop: space.s, gap: space.xxs }}
              >
                <Muted>{label}</Muted>
                <Text style={[numeric, { fontSize: T.titleM, fontWeight: '700', color: C.text }]}>{text}</Text>
              </View>
            ),
          )}
        </MainCard>
      </View>
      {between}
      {!mainOnly && (
        <View testID="ket-qua-danh-muc" style={{ gap: space.m }}>
          <SectionTitle
            right={
              <TextLink
                label={allShut ? 'Mở tất cả' : 'Thu gọn tất cả'}
                onPress={() => setShut(Object.fromEntries(sections.map((g) => [g.group.code, !allShut])))}
              />
            }
          >
            Chi tiết
          </SectionTitle>
          {chart}
          {slices ? (
            <FoldCard title="Tỷ lệ mô" testID="the-ty-le-mo">
              <TissueDonut slices={slices} />
              {unseen.map((x) => (
                <Text key={x} style={{ color: C.textBody, fontSize: T.small }}>
                  {x}
                </Text>
              ))}
            </FoldCard>
          ) : null}
          {sections.map((g, i) => (
            <ResultGroup
              key={g.group.code}
              {...g}
              index={i + 1}
              edit={edit}
              open={!shut[g.group.code]}
              onToggle={(next) => setShut((old) => ({ ...old, [g.group.code]: !next }))}
            />
          ))}
        </View>
      )}
    </>
  );
}

export function AssessmentReport({
  data,
  a,
  preview,
  chart,
}: {
  data: AppData;
  a: CriteriaAssessment;
  preview?: WoundImage;
  chart?: ReactNode;
}) {
  return <ReportResults data={data} a={a} preview={preview} chart={chart} />;
}
