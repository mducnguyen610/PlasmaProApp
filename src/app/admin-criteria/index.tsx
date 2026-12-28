import { notify, success } from '@/lib/dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { NoAccess } from '@/components/roles/Guard';
import { MoreMenu } from '@/components/base/MoreMenu';
import { FlatRows } from '@/components/base/Lead';
import { Text } from '@/components/base/Text';
import { Button, Card, Chip, Disclosure, Header, Muted, Notice, Screen, Segmented } from '@/components/base/ui';
import {
  canConfigureCatalog,
  catalogList,
  catalogName,
  CRITERIA_GROUPS,
  currentCatalog,
  preparedCatalog,
  groupCriteria,
  KIND_LABEL,
  LINK_LABEL,
  type CatalogCriterion,
} from '@/lib/assessment/criteriaCatalog';
import { fmtDateTime } from '@/lib/format';
import { lockedVersions } from '@/lib/research/criteriaSurvey';
import { useLookups, useStore } from '@/lib/store';
import { C, numeric, radius, space, T } from '@/theme';

/**
 * Quản trị "Tiêu chí đánh giá". Xem 6 nhóm và tiêu chí của danh mục chung, thêm, sửa, sắp xếp, ngừng hoặc dùng lại,
 * xem trước phiếu, xem các phiên bản. Mỗi lần đổi là một phiên bản mới; phiếu đã lưu và nháp giữ phiên bản cũ.
 * Chỉ quản trị viên (kiểm lại ở tầng dữ liệu, applyCatalogEdit). Danh mục lưu trên máy này, chưa đồng bộ giữa các máy.
 */
export default function AdminCriteria() {
  const { data, me, editCriteriaCatalog, publishPreparedCatalog } = useStore();
  const { account } = useLookups();
  const [view, setView] = useState<'list' | 'preview' | 'versions'>('list');
  if (!canConfigureCatalog(me)) return <NoAccess />;
  const live = currentCatalog(data);
  // Phiên bản hiện hành đang được khảo sát: danh sách hiện bản chuẩn bị (nơi các thay đổi được lưu), chưa áp dụng cho phiếu mới.
  const prep = preparedCatalog(data);
  const cat = prep ?? live;
  const locked = lockedVersions(data).includes(live.version);
  const versions = [...catalogList(data)].sort((a, b) => b.version - a.version);
  const run = async (f: () => Promise<number>, ok: string) => {
    try {
      const v = await f();
      success(ok, `Danh mục hiện hành là phiên bản ${v}.`);
    } catch (e) {
      notify('Chưa lưu được', e instanceof Error ? e.message : String(e));
    }
  };
  const openCriterion = (id: string) => router.push({ pathname: '/admin-criteria/[id]', params: { id } });
  const row = (c: CatalogCriterion, i: number, n: number) => (
    <View
      key={c.id}
      testID={`dong-${c.id}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        minHeight: 60,
        borderTopWidth: i ? 1 : 0,
        borderTopColor: C.divider,
      }}
    >
      <Pressable
        testID={`sua-${c.id}`}
        accessibilityRole="button"
        accessibilityLabel={`Sửa ${c.name}${c.active ? '' : ', đã ngừng'}`}
        onPress={() => openCriterion(c.id)}
        style={({ pressed }) => ({ flex: 1, gap: space.xxs, paddingVertical: space.s, opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' }}>
          {c.link ? (
            <Ionicons name="lock-closed" size={14} color={C.textSoft} accessibilityLabel="Lấy từ ảnh, có mục bị khóa" />
          ) : null}
          <Text style={{ color: C.text, fontWeight: '700' }}>{c.name}</Text>
          {!c.active ? <Chip label="Ngừng sử dụng" tone="gray" /> : null}
        </View>
        <Text
          style={{ color: C.textBody, fontSize: T.small }}
        >{`${c.link ? `Lấy từ ảnh: ${LINK_LABEL[c.link]}` : KIND_LABEL[c.kind]}${c.unit ? ` · ${c.unit}` : ''} · ${c.required ? 'Bắt buộc' : 'Tùy chọn'}${c.applyIf ? ' · có điều kiện' : ''}`}</Text>
      </Pressable>
      <MoreMenu
        title={c.name}
        label={`Thao tác với ${c.name}`}
        testID={`menu-${c.id}`}
        items={[
          { label: 'Sửa tiêu chí', icon: 'create-outline', onPress: () => openCriterion(c.id) },
          {
            label: 'Đưa lên',
            icon: 'arrow-up',
            testID: `len-${c.id}`,
            disabledReason: i === 0 ? 'Đang ở đầu nhóm' : undefined,
            onPress: () => void run(() => editCriteriaCatalog({ type: 'move', id: c.id, dir: -1 }), 'Đã đổi thứ tự'),
          },
          {
            label: 'Đưa xuống',
            icon: 'arrow-down',
            testID: `xuong-${c.id}`,
            disabledReason: i === n - 1 ? 'Đang ở cuối nhóm' : undefined,
            onPress: () => void run(() => editCriteriaCatalog({ type: 'move', id: c.id, dir: 1 }), 'Đã đổi thứ tự'),
          },
        ]}
      />
    </View>
  );
  return (
    <Screen
      header={
        <Header
          back
          help="criteria"
          title="Tiêu chí đánh giá"
          subtitle={`Danh mục chung · ${catalogName(live)}${prep ? ` · đang chuẩn bị phiên bản ${prep.version}` : ''}`}
        />
      }
    >
      {locked || prep ? (
        <View testID="ban-chuan-bi">
          <Notice tone="gray" icon="lock-closed-outline">
            {prep
              ? `Đang sửa bản chuẩn bị (phiên bản ${prep.version}). Phiếu mới vẫn dùng ${catalogName(live)}${locked ? ' vì phiên bản này đang được khảo sát. Đóng đợt khảo sát rồi phát hành.' : '. Phát hành để áp dụng cho phiếu mới.'}`
              : `${catalogName(live)} đang được khảo sát. Mọi thay đổi chỉ áp dụng cho bản chuẩn bị.`}
          </Notice>
          {prep && !locked ? (
            <Button
              label="Phát hành bản chuẩn bị"
              icon="checkmark-done-outline"
              onPress={() => void run(() => publishPreparedCatalog(), 'Đã phát hành')}
            />
          ) : null}
        </View>
      ) : null}
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'list', label: 'Tiêu chí' },
          { value: 'preview', label: 'Xem trước' },
          { value: 'versions', label: 'Phiên bản' },
        ]}
      />
      {view === 'list' ? (
        <>
          <FlatRows>
            {CRITERIA_GROUPS.map((g, gi) => {
              const items = groupCriteria(cat, g.code, true);
              return (
                <View key={g.code} testID={`nhom-qt-${gi + 1}`}>
                  <Disclosure
                    title={`${gi + 1}. ${g.title}`}
                    summary={`${items.filter((c) => c.active).length}/${items.length} tiêu chí đang dùng`}
                  >
                    {items.map((c, i) => row(c, i, items.length))}
                    <Pressable
                      testID={`them-${g.code}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Thêm tiêu chí vào nhóm ${g.title}`}
                      onPress={() =>
                        router.push({ pathname: '/admin-criteria/[id]', params: { id: 'moi', nhom: g.code } })
                      }
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: space.s,
                        minHeight: 48,
                        borderTopWidth: 1,
                        borderTopColor: C.divider,
                      }}
                    >
                      <Ionicons name="add-circle-outline" size={20} color={C.primary} />
                      <Text style={{ color: C.primary, fontWeight: '700' }}>Thêm tiêu chí</Text>
                    </Pressable>
                  </Disclosure>
                </View>
              );
            })}
            <Disclosure title="Quy tắc chỉnh sửa">
              <Muted>Mỗi lần lưu tạo một phiên bản mới. Phiếu mới dùng phiên bản hiện hành.</Muted>
              <Muted>
                Biểu tượng khóa là tiêu chí lấy số đo hoặc vùng mô từ ảnh. Bạn sửa được tên, mô tả, thứ tự và yêu cầu
                bắt buộc.
              </Muted>
              <Muted>Tiêu chí này không xóa được và không đổi được kiểu dữ liệu, đơn vị, nguồn lấy.</Muted>
              <Muted>Danh mục chỉ lưu trên điện thoại này. Phiếu và bản nháp cũ giữ nguyên phiên bản.</Muted>
            </Disclosure>
          </FlatRows>
        </>
      ) : view === 'preview' ? (
        <>
          <Muted>Bác sĩ sẽ thấy các tiêu chí sau trên phiếu đánh giá.</Muted>
          <FlatRows>
            {CRITERIA_GROUPS.map((g, gi) => (
              <View key={g.code} testID={`xem-truoc-${gi + 1}`}>
                <Disclosure title={`${gi + 1}. ${g.title}`} summary={`${groupCriteria(cat, g.code).length} tiêu chí`}>
                  {groupCriteria(cat, g.code).map((c) => (
                    <View
                      key={c.id}
                      style={{ gap: space.xs, paddingVertical: space.s, borderTopWidth: 1, borderTopColor: C.divider }}
                    >
                      <Text
                        style={{ color: C.text, fontWeight: '700' }}
                      >{`${c.name}${c.required ? '' : ' (không bắt buộc)'}`}</Text>
                      {c.link ? (
                        <Text
                          style={{ color: C.textBody, fontSize: T.small }}
                        >{`Lấy từ ảnh: ${LINK_LABEL[c.link]}`}</Text>
                      ) : c.options ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                          {c.options
                            .filter((o) => !o.inactive)
                            .map((o) => (
                              <View
                                key={o.code}
                                style={{
                                  paddingHorizontal: space.s,
                                  paddingVertical: space.s,
                                  borderRadius: radius.s,
                                  borderWidth: 1,
                                  borderColor: C.cardBorder,
                                }}
                              >
                                <Text style={{ color: C.text, fontSize: T.small }}>{o.label}</Text>
                              </View>
                            ))}
                        </View>
                      ) : (
                        <Text style={{ color: C.textBody, fontSize: T.small }}>
                          {c.kind === 'scale'
                            ? `Thang ${c.min ?? 0} đến ${c.max ?? 10}`
                            : c.kind === 'yes_no'
                              ? 'Có / Không'
                              : `${KIND_LABEL[c.kind]}${c.unit ? ` (${c.unit})` : ''}`}
                        </Text>
                      )}
                      {c.applyIf ? (
                        <Text
                          style={{ color: C.textBody, fontSize: T.small }}
                        >{`Chỉ áp dụng khi ${cat.criteria.find((x) => x.id === c.applyIf!.criterionId)?.name.toLowerCase()} có giá trị phù hợp`}</Text>
                      ) : null}
                    </View>
                  ))}
                </Disclosure>
              </View>
            ))}
          </FlatRows>
        </>
      ) : (
        <>
          {versions.map((v) => (
            <Card key={v.version} testID={`phien-ban-${v.version}`} style={{ gap: space.xxs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                <Text style={[{ flex: 1, color: C.text, fontWeight: '700' }, numeric]}>
                  {v.label ? `${v.label} (phiên bản ${v.version})` : `Phiên bản ${v.version}`}
                </Text>
                {v.version === live.version ? (
                  <Chip label="Hiện hành" tone="green" />
                ) : v.prepared ? (
                  <Chip label="Đang chuẩn bị" tone="amber" />
                ) : null}
              </View>
              <Text style={{ color: C.textBody }}>{v.note}</Text>
              <Text
                style={[{ color: C.textBody, fontSize: T.small }, numeric]}
              >{`${fmtDateTime(v.publishedAt)} · ${v.publishedBy === 'he-thong' ? 'Mặc định' : (account(v.publishedBy)?.name ?? v.publishedBy)} · ${v.criteria.filter((c) => c.active).length} tiêu chí đang dùng`}</Text>
            </Card>
          ))}
          <Card style={{ gap: 0, paddingVertical: space.xs }}>
            <Disclosure icon="document-text-outline" title="Phiếu dùng từng phiên bản">
              {versions.map((v) => (
                <Muted
                  key={v.version}
                >{`Phiên bản ${v.version}: ${data.evaluations.filter((e) => e.criteria?.catalogVersion === v.version).length} phiếu đã lưu, ${(data.evaluationDrafts ?? []).filter((x) => x.criteria?.version === v.version).length} phiếu nháp`}</Muted>
              ))}
            </Disclosure>
          </Card>
        </>
      )}
    </Screen>
  );
}
