import { notify, success } from '@/lib/dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Chip, Disclosure, Header, Muted, Notice, Screen, Segmented } from '@/components/ui';
import { canConfigureCatalog, catalogList, catalogName, CRITERIA_GROUPS, currentCatalog, preparedCatalog, groupCriteria, KIND_LABEL, LINK_LABEL, type CatalogCriterion } from '@/lib/criteriaCatalog';
import { fmtDateTime } from '@/lib/format';
import { lockedVersions } from '@/lib/criteriaSurvey';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, radius, T } from '@/theme';

/**
 * 14/12/2026: quản trị "Tiêu chí đánh giá". Xem 6 nhóm và tiêu chí của danh mục chung, thêm, sửa, sắp xếp, ngừng hoặc dùng lại,
 * xem trước phiếu, xem các phiên bản. Mỗi lần đổi là một phiên bản mới; phiếu đã lưu và nháp giữ phiên bản cũ.
 * Chỉ quản trị viên (kiểm lại ở tầng dữ liệu, applyCatalogEdit). Danh mục lưu trên máy này, chưa đồng bộ giữa các máy.
 */
export default function AdminCriteria() {
  const { data, me, editCriteriaCatalog, publishPreparedCatalog } = useStore();
  const { account } = useLookups();
  const [view, setView] = useState<'list' | 'preview' | 'versions'>('list');
  if (!canConfigureCatalog(me)) return <NoAccess />;
  const live = currentCatalog(data);
  // 16/12/2026: phiên bản hiện hành đang được khảo sát: danh sách hiện bản chuẩn bị (nơi các thay đổi được lưu), chưa áp dụng cho phiếu mới.
  const prep = preparedCatalog(data);
  const cat = prep ?? live;
  const locked = lockedVersions(data).includes(live.version);
  const versions = [...catalogList(data)].sort((a, b) => b.version - a.version);
  const run = async (f: () => Promise<number>, ok: string) => {
    try { const v = await f(); success(ok, `Danh mục hiện hành: phiên bản ${v}.`); } catch (e) { notify('Chưa lưu được', e instanceof Error ? e.message : String(e)); }
  };
  const row = (c: CatalogCriterion, i: number, n: number) => (
    <View key={c.id} testID={`dong-${c.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 60, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider, opacity: c.active ? 1 : 0.75 }}>
      <Pressable testID={`sua-${c.id}`} accessibilityRole="button" accessibilityLabel={`Sửa ${c.name}${c.active ? '' : ', đã ngừng'}`} onPress={() => router.push({ pathname: '/admin-criteria/[id]', params: { id: c.id } })}
        style={({ pressed }) => ({ flex: 1, gap: 2, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {c.link ? <Ionicons name="lock-closed" size={14} color={C.textSoft} accessibilityLabel="Liên kết khóa" /> : null}
          <Text style={{ color: C.text, fontWeight: '700' }}>{c.name}</Text>
          {!c.active ? <Chip label="Ngừng sử dụng" tone="gray" /> : null}
        </View>
        <Text style={{ color: C.textBody, fontSize: T.small }}>{`${c.link ? `Liên kết: ${LINK_LABEL[c.link]}` : KIND_LABEL[c.kind]}${c.unit ? ` · ${c.unit}` : ''} · ${c.required ? 'Bắt buộc' : 'Tùy chọn'}${c.applyIf ? ' · có điều kiện' : ''}`}</Text>
      </Pressable>
      <Pressable testID={`len-${c.id}`} disabled={i === 0} accessibilityRole="button" accessibilityLabel={`Đưa ${c.name} lên`} onPress={() => void run(() => editCriteriaCatalog({ type: 'move', id: c.id, dir: -1 }), 'Đã đổi thứ tự')}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: i === 0 ? 0.3 : 1 }}>
        <Ionicons name="arrow-up" size={20} color={C.primary} />
      </Pressable>
      <Pressable testID={`xuong-${c.id}`} disabled={i === n - 1} accessibilityRole="button" accessibilityLabel={`Đưa ${c.name} xuống`} onPress={() => void run(() => editCriteriaCatalog({ type: 'move', id: c.id, dir: 1 }), 'Đã đổi thứ tự')}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: i === n - 1 ? 0.3 : 1 }}>
        <Ionicons name="arrow-down" size={20} color={C.primary} />
      </Pressable>
    </View>
  );
  return (
    <Screen header={<Header back title="Tiêu chí đánh giá" subtitle={`Danh mục chung · ${catalogName(live)}${prep ? ` · đang chuẩn bị phiên bản ${prep.version}` : ''}`} />}>
      {locked || prep ? <View testID="ban-chuan-bi"><Notice icon="lock-closed-outline">
        {prep
          ? `Đang sửa bản chuẩn bị (phiên bản ${prep.version}). Phiếu mới vẫn dùng ${catalogName(live)}${locked ? ' vì phiên bản này đang được khảo sát. Đóng đợt khảo sát rồi phát hành.' : '. Phát hành để áp dụng cho phiếu mới.'}`
          : `${catalogName(live)} đang được khảo sát. Thay đổi sẽ lưu vào bản chuẩn bị, không đổi phiên bản đang khảo sát.`}
      </Notice>{prep && !locked ? <Button label="Phát hành bản chuẩn bị" icon="checkmark-done-outline" onPress={() => void run(() => publishPreparedCatalog(), 'Đã phát hành')} /> : null}</View> : null}
      <Segmented value={view} onChange={setView} options={[{ value: 'list', label: 'Tiêu chí' }, { value: 'preview', label: 'Xem trước' }, { value: 'versions', label: 'Phiên bản' }]} />
      {view === 'list' ? <>
        <Notice icon="information-circle-outline" tone="gray">{'Mỗi lần lưu thay đổi tạo một phiên bản mới. Phiếu đã lưu và phiếu nháp giữ phiên bản lúc mở; phiếu mới dùng phiên bản hiện hành. Dữ liệu lưu trên máy này, chưa đồng bộ sang máy khác.'}</Notice>
        {CRITERIA_GROUPS.map((g, gi) => {
          const items = groupCriteria(cat, g.code, true);
          return <Card key={g.code} testID={`nhom-qt-${gi + 1}`} style={{ gap: 0, paddingVertical: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
              <Text accessibilityRole="header" style={{ flex: 1, color: C.text, fontWeight: '700', fontSize: T.titleM }}>{`${gi + 1}. ${g.title}`}</Text>
              <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${items.filter((c) => c.active).length} đang dùng`}</Text>
            </View>
            {items.map((c, i) => row(c, i, items.length))}
            <Pressable testID={`them-${g.code}`} accessibilityRole="button" accessibilityLabel={`Thêm tiêu chí vào nhóm ${g.title}`} onPress={() => router.push({ pathname: '/admin-criteria/[id]', params: { id: 'moi', nhom: g.code } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, borderTopWidth: 1, borderTopColor: C.divider }}>
              <Ionicons name="add-circle-outline" size={20} color={C.primary} />
              <Text style={{ color: C.primary, fontWeight: '700' }}>Thêm tiêu chí</Text>
            </Pressable>
          </Card>;
        })}
        <Muted>Biểu tượng khóa đánh dấu tiêu chí lấy số đo hoặc vùng mô từ ảnh. Bạn có thể sửa tên, mô tả, thứ tự và yêu cầu bắt buộc.</Muted>
        <Muted>Không thể xóa tiêu chí đã liên kết hoặc thay đổi kiểu dữ liệu, đơn vị và nguồn liên kết.</Muted>
      </> : view === 'preview' ? <>
        <Muted>Bản xem trước chỉ hiển thị các tiêu chí đang dùng trên phiếu của bác sĩ.</Muted>
        {CRITERIA_GROUPS.map((g, gi) => <Card key={g.code} testID={`xem-truoc-${gi + 1}`} style={{ gap: 6 }}>
          <Text style={[{ color: C.primary, fontWeight: '700' }, numeric]}>{`${gi + 1}/6`}</Text>
          <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{g.title}</Text>
          {groupCriteria(cat, g.code).map((c) => <View key={c.id} style={{ gap: 4, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.divider }}>
            <Text style={{ color: C.text, fontWeight: '700' }}>{`${c.name}${c.required ? '' : ' (không bắt buộc)'}`}</Text>
            {c.link ? <Text style={{ color: C.textBody, fontSize: T.small }}>{`Tự lấy từ chụp ảnh và gán nhãn: ${LINK_LABEL[c.link]}`}</Text>
              : c.options ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {c.options.filter((o) => !o.inactive).map((o) => <View key={o.code} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.s, borderWidth: 1, borderColor: C.cardBorder }}>
                  <Text style={{ color: C.text, fontSize: T.small }}>{o.label}</Text>
                </View>)}
              </View>
              : <Text style={{ color: C.textBody, fontSize: T.small }}>{c.kind === 'scale' ? `Thang ${c.min ?? 0} đến ${c.max ?? 10}` : c.kind === 'yes_no' ? 'Có / Không' : `${KIND_LABEL[c.kind]}${c.unit ? ` (${c.unit})` : ''}`}</Text>}
            {c.applyIf ? <Text style={{ color: C.textBody, fontSize: T.small }}>{`Chỉ áp dụng khi ${cat.criteria.find((x) => x.id === c.applyIf!.criterionId)?.name.toLowerCase()} có giá trị phù hợp`}</Text> : null}
          </View>)}
        </Card>)}
      </> : <>
        {versions.map((v) => <Card key={v.version} testID={`phien-ban-${v.version}`} style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[{ flex: 1, color: C.text, fontWeight: '700' }, numeric]}>{v.label ? `${v.label} (phiên bản ${v.version})` : `Phiên bản ${v.version}`}</Text>
            {v.version === live.version ? <Chip label="Hiện hành" tone="green" /> : v.prepared ? <Chip label="Đang chuẩn bị" tone="amber" /> : null}
          </View>
          <Text style={{ color: C.textBody }}>{v.note}</Text>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${fmtDateTime(v.publishedAt)} · ${v.publishedBy === 'he-thong' ? 'Mặc định' : account(v.publishedBy)?.name ?? v.publishedBy} · ${v.criteria.filter((c) => c.active).length} tiêu chí đang dùng`}</Text>
        </Card>)}
        <Disclosure title="Phiếu dùng từng phiên bản">
          {versions.map((v) => <Muted key={v.version}>{`Phiên bản ${v.version}: ${data.evaluations.filter((e) => e.criteria?.catalogVersion === v.version).length} phiếu đã lưu, ${(data.evaluationDrafts ?? []).filter((x) => x.criteria?.version === v.version).length} phiếu nháp`}</Muted>)}
        </Disclosure>
      </>}
      <Button label="Về Trang chủ quản trị" variant="secondary" onPress={() => router.replace('/admin')} />
    </Screen>
  );
}
