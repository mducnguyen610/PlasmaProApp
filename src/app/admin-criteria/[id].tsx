import { confirmDanger, notify, success } from '@/lib/dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { NoAccess } from '@/components/roles/Guard';
import { MoreMenu, type MenuItem } from '@/components/base/MoreMenu';
import { useDiscardGuard } from '@/components/base/useDiscardGuard';
import { Text } from '@/components/base/Text';
import {
  Button,
  Card,
  Choices,
  Disclosure,
  Field,
  Header,
  Muted,
  Notice,
  Screen,
  SwitchRow,
} from '@/components/base/ui';
import {
  canConfigureCatalog,
  criterionProblems,
  CRITERIA_GROUPS,
  currentCatalog,
  preparedCatalog,
  GROUP_TITLE,
  KIND_LABEL,
  LINK_LABEL,
  usedCriteria,
  type CatalogCriterion,
  type CriterionKind,
  type CriterionOption,
  type GroupCode,
} from '@/lib/assessment/criteriaCatalog';
import { useStore } from '@/lib/store';
import { C, radius, space, T } from '@/theme';

/**
 * Thêm hoặc sửa một tiêu chí của danh mục chung (chỉ quản trị viên). Tên, mô tả, kiểu dữ liệu, đơn vị, lựa chọn, bắt buộc,
 * "Không áp dụng", điều kiện áp dụng, đang dùng hay ngừng. Tiêu chí liên kết chụp ảnh và gán nhãn khóa kiểu, đơn vị, nhóm, nguồn liên kết.
 * Tiêu chí đã có dữ liệu không đổi được kiểu, đơn vị; lựa chọn đã có dữ liệu chỉ ngừng, không xóa. Lưu là một phiên bản mới.
 */
const KINDS: CriterionKind[] = ['single', 'multi', 'yes_no', 'number', 'percent', 'scale'];

export default function AdminCriterion() {
  const { id, nhom } = useLocalSearchParams<{ id: string; nhom?: string }>();
  const { data, me, editCriteriaCatalog } = useStore();
  // Có bản chuẩn bị (phiên bản hiện hành đang khảo sát) thì sửa trên bản chuẩn bị.
  const cat = preparedCatalog(data) ?? currentCatalog(data);
  const isNew = id === 'moi';
  const orig = isNew ? undefined : cat.criteria.find((c) => c.id === id);
  const used = usedCriteria(data);
  const [f, setF] = useState<CatalogCriterion>(() =>
    orig
      ? JSON.parse(JSON.stringify(orig))
      : {
          id: '',
          group: (CRITERIA_GROUPS.some((g) => g.code === nhom) ? nhom : 'size') as GroupCode,
          name: '',
          kind: 'single',
          required: false,
          allowNA: false,
          active: true,
          options: [
            { code: 'o1', label: '' },
            { code: 'o2', label: '' },
          ],
        },
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [first] = useState(() => JSON.stringify(f));
  const allowLeave = useDiscardGuard(JSON.stringify(f) !== first && !busy);
  if (!canConfigureCatalog(me)) return <NoAccess />;
  if (!isNew && !orig) return <NoAccess notFound />;
  const linked = !!f.link;
  const hasData = !!orig && used.has(orig.id);
  const kindLocked = linked || hasData;
  const set = (p: Partial<CatalogCriterion>) => setF({ ...f, ...p });
  const others = cat.criteria.filter((c) => c.id !== f.id && c.kind === 'single' && c.active);
  const src = f.applyIf ? cat.criteria.find((c) => c.id === f.applyIf!.criterionId) : undefined;
  const problems = criterionProblems(
    { ...f, id: f.id || '__moi__' },
    isNew ? [...cat.criteria, { ...f, id: '__moi__' }] : cat.criteria.map((c) => (c.id === f.id ? f : c)),
  );
  const optionUsed = (o: CriterionOption) =>
    (!!orig && !!used.get(orig.id)?.has(o.code)) || (!!orig?.options?.some((x) => x.code === o.code) && hasData);
  const setOpt = (i: number, p: Partial<CriterionOption>) =>
    set({ options: (f.options ?? []).map((o, k) => (k === i ? { ...o, ...p } : o)) });
  const newCode = () => {
    const codes = new Set((f.options ?? []).map((o) => o.code));
    let n = (f.options?.length ?? 0) + 1;
    while (codes.has(`o${n}`)) n++;
    return `o${n}`;
  };

  const save = async () => {
    if (lock.current) return;
    if (problems.length) {
      setError(problems[0]);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    const clean: CatalogCriterion = {
      ...f,
      name: f.name.trim(),
      ...(f.options ? { options: f.options.map((o) => ({ ...o, label: o.label.trim() })) } : {}),
    };
    if (clean.kind !== 'single' && clean.kind !== 'multi') delete clean.options;
    if (clean.kind !== 'scale' && clean.kind !== 'number') {
      delete clean.min;
      delete clean.max;
    }
    if (clean.kind !== 'number' && !clean.link) delete clean.unit;
    try {
      const v = isNew
        ? await editCriteriaCatalog({ type: 'add', criterion: (({ id: _id, active: _a, ...rest }) => rest)(clean) })
        : await editCriteriaCatalog({ type: 'update', id: clean.id, patch: (({ id: _id, ...rest }) => rest)(clean) });
      success('Đã lưu tiêu chí', `Danh mục hiện hành là phiên bản ${v}.`);
      allowLeave();
      router.back();
    } catch (e) {
      notify('Chưa cập nhật được tiêu chí', e instanceof Error ? e.message : String(e));
      lock.current = false;
    } finally {
      setBusy(false);
    }
  };
  const remove = () =>
    confirmDanger(
      `Xóa “${f.name}”?`,
      'Tiêu chí sẽ bị bỏ khỏi danh mục và danh mục có phiên bản mới.\nKhông xóa được tiêu chí đã có trong phiên bản phát hành trước.',
      async () => {
        try {
          await editCriteriaCatalog({ type: 'delete', id: f.id });
          success('Đã xóa tiêu chí');
          allowLeave();
          router.back();
        } catch (e) {
          notify('Chưa cập nhật được tiêu chí', e instanceof Error ? e.message : String(e));
        }
      },
      'Xóa',
    );
  const toggleActive = async () => {
    try {
      await editCriteriaCatalog({ type: 'setActive', id: f.id, active: !orig!.active });
      success(orig!.active ? 'Đã ngừng sử dụng tiêu chí' : 'Đã dùng lại tiêu chí');
      allowLeave();
      router.back();
    } catch (e) {
      notify('Chưa cập nhật được tiêu chí', e instanceof Error ? e.message : String(e));
    }
  };

  // Ngừng và xóa là thao tác ít dùng, tác động tới danh mục nên nằm trong menu ba chấm, tách khỏi nút lưu.
  const actions: MenuItem[] = isNew
    ? []
    : [
        {
          label: orig!.active ? 'Ngừng sử dụng tiêu chí' : 'Dùng lại tiêu chí',
          icon: orig!.active ? 'pause-circle-outline' : 'play-circle-outline',
          testID: 'ngung-tieu-chi',
          onPress: () => void toggleActive(),
        },
        {
          label: 'Xóa tiêu chí',
          icon: 'trash-outline',
          danger: true,
          testID: 'xoa-tieu-chi',
          onPress: remove,
          disabledReason: linked
            ? 'Tiêu chí lấy giá trị từ ảnh, không xóa được'
            : hasData
              ? 'Tiêu chí đã có dữ liệu, chỉ ngừng sử dụng được'
              : undefined,
        },
      ];
  return (
    <Screen
      header={
        <Header
          back
          help="criteria"
          rightInline
          right={
            <MoreMenu
              title={isNew ? 'Thêm tiêu chí' : 'Tiêu chí'}
              label="Thao tác khác với tiêu chí"
              testID="menu-tieu-chi"
              items={actions}
            />
          }
          title={isNew ? 'Thêm tiêu chí' : 'Sửa tiêu chí'}
          subtitle={`${GROUP_TITLE[f.group]} · danh mục phiên bản ${cat.version}`}
        />
      }
      footer={
        <View style={{ gap: space.s }}>
          {error ? (
            <Text accessibilityRole="alert" testID="loi-tieu-chi" style={{ color: C.red, fontWeight: '600' }}>
              {error}
            </Text>
          ) : null}
          <Button
            label={isNew ? 'Thêm vào danh mục' : 'Lưu thay đổi'}
            icon="save-outline"
            loading={busy}
            onPress={() => void save()}
          />
        </View>
      }
    >
      {linked ? (
        <View testID="lien-ket-khoa">
          <Notice
            icon="lock-closed-outline"
            tone="gray"
          >{`Giá trị lấy từ ảnh: ${LINK_LABEL[f.link!]}. Kiểu dữ liệu, đơn vị, nhóm và nguồn lấy không đổi được.`}</Notice>
        </View>
      ) : null}
      {hasData && !linked ? (
        <View testID="da-co-du-lieu">
          <Notice icon="information-circle-outline" tone="gray">
            Tiêu chí đã có dữ liệu nên không đổi được kiểu dữ liệu và đơn vị. Lựa chọn đã dùng chỉ ngừng được, không xóa
            được.
          </Notice>
        </View>
      ) : null}
      <Card flat style={{ gap: space.m }}>
        <Field label="Tên tiêu chí" value={f.name} onChangeText={(t) => set({ name: t })} testID="o-ten" />
        <Field
          label="Mô tả, hướng dẫn"
          optional
          multiline
          value={f.description ?? ''}
          onChangeText={(t) => set({ description: t })}
          testID="o-mo-ta"
        />
        {isNew ? (
          <View style={{ gap: space.s }}>
            <Text style={{ color: C.text, fontWeight: '700' }}>Nhóm</Text>
            <Choices
              value={f.group}
              options={CRITERIA_GROUPS.map((g) => ({ value: g.code, label: g.title }))}
              onChange={(v) => set({ group: v })}
            />
          </View>
        ) : null}
        <View style={{ gap: space.s }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>Kiểu dữ liệu</Text>
          {kindLocked ? (
            <Text
              testID="kieu-khoa"
              style={{ color: C.textBody }}
            >{`${KIND_LABEL[f.kind]}${linked ? '' : ' (đã có dữ liệu)'}`}</Text>
          ) : (
            <Choices
              value={f.kind}
              options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))}
              onChange={(k) =>
                set({
                  kind: k,
                  ...(k === 'single' || k === 'multi'
                    ? {
                        options: f.options?.length
                          ? f.options
                          : [
                              { code: 'o1', label: '' },
                              { code: 'o2', label: '' },
                            ],
                      }
                    : {}),
                  ...(k === 'scale' ? { min: f.min ?? 0, max: f.max ?? 10 } : {}),
                })
              }
            />
          )}
        </View>
        {f.kind === 'number' && !linked ? (
          <Field
            label="Đơn vị"
            optional
            value={f.unit ?? ''}
            editable={!hasData}
            onChangeText={(t) => set({ unit: t || null })}
            testID="o-don-vi"
          />
        ) : null}
        {f.kind === 'scale' ? (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Nhỏ nhất"
                keyboardType="number-pad"
                value={String(f.min ?? 0)}
                onChangeText={(t) => set({ min: Number(t.replace(/\D/g, '')) || 0 })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Lớn nhất"
                keyboardType="number-pad"
                value={String(f.max ?? 10)}
                onChangeText={(t) => set({ max: Number(t.replace(/\D/g, '')) || 0 })}
              />
            </View>
          </View>
        ) : null}
      </Card>
      {f.kind === 'single' || f.kind === 'multi' ? (
        <Card flat testID="danh-sach-lua-chon" style={{ gap: space.s }}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: T.label }}>Lựa chọn</Text>
          {(f.options ?? []).map((o, i) => {
            const usedOpt = optionUsed(o);
            return (
              <View
                key={o.code}
                testID={`lua-chon-${i + 1}`}
                style={{
                  gap: space.xs,
                  paddingVertical: space.s,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: C.divider,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <TextInput
                    accessibilityLabel={`Lựa chọn ${i + 1}`}
                    value={o.label}
                    onChangeText={(t) => setOpt(i, { label: t })}
                    placeholder={`Lựa chọn ${i + 1}`}
                    placeholderTextColor={C.textFaint}
                    style={{
                      flex: 1,
                      minHeight: 48,
                      borderWidth: 1,
                      borderColor: C.cardBorder,
                      borderRadius: radius.s,
                      paddingHorizontal: space.m,
                      fontSize: T.body,
                      color: C.text,
                    }}
                  />
                  {usedOpt ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={o.inactive ? `Dùng lại ${o.label}` : `Ngừng ${o.label}`}
                      onPress={() => setOpt(i, { inactive: !o.inactive || undefined })}
                      style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.s }}
                    >
                      <Text style={{ color: C.primary, fontWeight: '600', fontSize: T.small }}>
                        {o.inactive ? 'Dùng lại' : 'Ngừng'}
                      </Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Bỏ lựa chọn ${o.label || i + 1}`}
                      onPress={() => set({ options: (f.options ?? []).filter((_, k) => k !== i) })}
                      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Ionicons name="trash-outline" size={20} color={C.red} />
                    </Pressable>
                  )}
                </View>
                <SwitchRow
                  label="Nghĩa là “Không ghi nhận dấu hiệu”"
                  value={!!o.noSign}
                  onChange={(v) => setOpt(i, { noSign: v || undefined })}
                  disabled={usedOpt}
                />
                {o.inactive ? <Muted>Lựa chọn này đã ngừng sử dụng. Các phiếu cũ vẫn giữ kết quả đã ghi.</Muted> : null}
              </View>
            );
          })}
          <Button
            label="Thêm lựa chọn"
            variant="secondary"
            icon="add"
            onPress={() => set({ options: [...(f.options ?? []), { code: newCode(), label: '' }] })}
          />
        </Card>
      ) : null}
      <Card flat style={{ gap: space.xs }}>
        <SwitchRow
          label="Bắt buộc"
          detail="Bác sĩ phải ghi kết quả trước khi xác nhận phiếu."
          value={f.required}
          onChange={(v) => set({ required: v })}
        />
        {!linked ? (
          <SwitchRow label="Cho phép “Không áp dụng”" value={f.allowNA} onChange={(v) => set({ allowNA: v })} />
        ) : null}
      </Card>
      {!linked ? (
        <Card testID="dieu-kien" style={{ gap: 0, paddingVertical: space.xs }}>
          <Disclosure
            title="Điều kiện áp dụng"
            summary={src ? `Khi “${src.name}” có giá trị phù hợp` : 'Luôn áp dụng'}
            initiallyOpen={!!f.applyIf}
          >
            <Muted>Nếu không đúng điều kiện, phiếu tự ghi “Không áp dụng”.</Muted>
            <Choices
              value={f.applyIf?.criterionId ?? ''}
              options={[{ value: '', label: 'Luôn áp dụng' }, ...others.map((c) => ({ value: c.id, label: c.name }))]}
              onChange={(v) => set({ applyIf: v ? { criterionId: v, values: [] } : undefined })}
            />
            {src ? (
              <View style={{ gap: space.s }}>
                <Text style={{ color: C.textBody }}>{`Áp dụng khi "${src.name}" là:`}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                  {(src.options ?? []).map((o) => {
                    const on = f.applyIf!.values.includes(o.code);
                    return (
                      <Pressable
                        key={o.code}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={`${o.label}${on ? ', đang chọn' : ''}`}
                        onPress={() =>
                          set({
                            applyIf: {
                              criterionId: src.id,
                              values: on
                                ? f.applyIf!.values.filter((x) => x !== o.code)
                                : [...f.applyIf!.values, o.code],
                            },
                          })
                        }
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: space.s,
                          minHeight: 44,
                          paddingHorizontal: space.s,
                          borderRadius: radius.s,
                          borderWidth: on ? 2 : 1,
                          borderColor: on ? C.primary : C.cardBorder,
                        }}
                      >
                        <Ionicons
                          name={on ? 'checkbox' : 'square-outline'}
                          size={18}
                          color={on ? C.primary : C.textSoft}
                        />
                        <Text style={{ color: C.text, fontWeight: on ? '700' : '500' }}>{o.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
            <View style={{ height: space.s }} />
          </Disclosure>
        </Card>
      ) : null}
    </Screen>
  );
}
