/**
 * Chọn vị trí vết thương trong một màn: ô tìm ở trên; "Chọn nhanh" và vùng cơ thể ở dưới. Chọn vùng rồi thì hiện
 * vị trí cụ thể, bên, số ngón hoặc mặt ngay tại đó. Danh sách lấy từ woundSites (không giữ danh sách riêng trong màn).
 * Bảng "Đã có vết thương tại vị trí này": ảnh thu nhỏ, vị trí, ngày ghi nhận gần nhất; Tiếp tục theo dõi, Tạo vết thương mới, Quay lại.
 */
import { AppIcon } from '@/components/base/AppIcon';
import { useStore } from '@/lib/store';
import { frequentSites, otherSiteNames } from '@/lib/wound/woundSuggestions';
import { Children, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Sheet } from '@/components/base/Sheet';
import { doctorWoundName, startText } from '@/lib/wound/woundIdentity';
import { Text } from '@/components/base/Text';
import { boxText, Button, Field, Muted, WoundPhoto } from '@/components/base/ui';
import { fmtDate } from '@/lib/format';
import type { Wound, WoundImage } from '@/lib/types';
import { woundShortName } from '@/lib/wound/woundLocation';
import {
  searchSites,
  searchText,
  areaByCode,
  BODY_AREAS,
  hasDigit,
  isOtherSite,
  naturalLocation,
  QUICK_SITES,
  SURFACE_SITES,
  OTHER_TEXT_MAX,
  SIDE_BUTTON,
  SIDE_CHOICES,
  sideRuleOf,
  siteButtonLabel,
  type SiteDraft,
} from '@/lib/wound/woundSites';
import { DIGITS, SURFACES } from '@/lib/assessment/clinicalCatalog';
import { C, doctorOption, T, radius, size, space } from '@/theme';

/** Thanh tiến trình 2 đoạn và "Bước n/2". */
export function SiteProgress({ step, total = 2 }: { step: number; total?: number }) {
  return (
    <View
      testID="tien-trinh-vi-tri"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Bước ${step} trên ${total}`}
      accessibilityValue={{ min: 1, max: total, now: step }}
      style={{ gap: space.s }}
    >
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {Array.from({ length: total }, (_, k) => k + 1).map((i) => (
          <View
            key={i}
            style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= step ? C.primary : C.border }}
          />
        ))}
      </View>
      <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>{`Bước ${step}/${total}`}</Text>
    </View>
  );
}

/** Một thẻ lựa chọn: trắng, viền mảnh; đang chọn thì nền xanh nhạt, viền xanh đậm. */
function OptionCard({
  label,
  on,
  onPress,
  testID,
  role = 'radio',
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  testID?: string;
  role?: 'radio' | 'button';
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      {...(role === 'radio' ? { accessibilityState: { checked: on, selected: on }, 'aria-checked': on } : {})}
      accessibilityLabel={on ? `${label}, đang chọn` : label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: size.touch + 4,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: space.xs,
        paddingVertical: space.s,
        backgroundColor: on ? C.primarySoft : C.card,
        ...doctorOption,
        ...(on ? { borderWidth: 2, borderColor: C.primary } : {}),
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ color: on ? C.primary : C.text, fontWeight: '600', fontSize: T.small, textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}
/** Lưới số cột cố định; hàng cuối thiếu ô thì chừa trống để các ô bằng nhau. */
function Grid({ cols, children }: { cols: number; children: ReactNode }) {
  const cells = Children.toArray(children);
  return (
    <View style={{ gap: space.s }}>
      {Array.from({ length: Math.ceil(cells.length / cols) }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: space.s }}>
          {Array.from(
            { length: cols },
            (_, c) => cells[r * cols + c] ?? <View key={`trong-${c}`} style={{ flex: 1 }} />,
          )}
        </View>
      ))}
    </View>
  );
}
const Title = ({ children }: { children: string }) => (
  <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700', fontSize: T.cardTitle }}>
    {children}
  </Text>
);

/** Chọn vùng cơ thể. */
export function AreaGrid({ value, onPick }: { value?: string; onPick: (code: string) => void }) {
  return (
    <View testID="chon-vung-co-the" accessibilityRole="radiogroup" style={{ gap: space.s }}>
      <Title>Theo vùng cơ thể</Title>
      <Grid cols={3}>
        {BODY_AREAS.map((a) => (
          <OptionCard
            key={a.code}
            testID={`vung-${a.code}`}
            label={a.label}
            on={value === a.code}
            onPress={() => onPick(a.code)}
          />
        ))}
      </Grid>
    </View>
  );
}

/** Vị trí cụ thể, bên, số ngón, mặt. Danh sách theo vùng đã chọn. */
export function SitePanel({
  draft,
  onChange,
  onClear,
}: {
  draft: SiteDraft;
  onChange: (d: SiteDraft) => void;
  onClear: () => void;
}) {
  const { data, me } = useStore();
  const area = areaByCode(draft.area);
  if (!area) return null;
  const typed = searchText(draft.other ?? '');
  const earlier = isOtherSite(draft.site)
    ? otherSiteNames(data, me?.role === 'doctor' ? me.id : undefined, area.code).filter(
        (n) => searchText(n) !== typed && searchText(n).includes(typed),
      )
    : [];
  const rule = sideRuleOf(area, draft.site);
  const surfaces = draft.site ? SURFACE_SITES[draft.site] : undefined;
  const group = (title: string, cols: number, testID: string, cards: ReactNode) => (
    <View style={{ gap: space.s }} testID={testID} accessibilityRole="radiogroup">
      <Title>{title}</Title>
      <Grid cols={cols}>{cards}</Grid>
    </View>
  );
  return (
    <View testID="chon-vi-tri-cu-the" style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text
          testID="vung-da-chon"
          accessibilityRole="header"
          style={{ color: C.text, fontWeight: '500', fontSize: T.titleM }}
        >
          {area.label}
        </Text>
        <Button label="Đổi vùng" variant="ghost" onPress={onClear} />
      </View>
      <View accessibilityRole="radiogroup">
        <Grid cols={3}>
          {area.sites.map((s) => (
            <OptionCard
              key={s.site}
              testID={`vi-tri-${s.site}`}
              label={siteButtonLabel(area, s)}
              on={draft.site === s.site}
              onPress={() => {
                if (s.site === draft.site) return;
                const keep = draft.side && SIDE_CHOICES[s.sides].includes(draft.side);
                onChange({ area: draft.area, site: s.site, side: keep ? draft.side : undefined, other: draft.other });
              }}
            />
          ))}
        </Grid>
      </View>
      {isOtherSite(draft.site) ? (
        <View testID="nhap-vi-tri-khac">
          <Field
            testID="o-vi-tri-khac"
            label="Tên vị trí"
            value={draft.other ?? ''}
            onChangeText={(t) => onChange({ ...draft, other: t })}
            placeholder="Ví dụ: mỏm khuỷu, vành tai"
            maxLength={OTHER_TEXT_MAX}
          />
          {earlier.length ? (
            <View testID="goi-y-vi-tri-khac" style={{ gap: space.s, paddingTop: space.s }}>
              <Muted>Đã nhập trước đây</Muted>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                {earlier.map((n) => (
                  <Button key={n} label={n} variant="secondary" onPress={() => onChange({ ...draft, other: n })} />
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
      {draft.site && rule && rule !== 'midline'
        ? group(
            'Bên cơ thể',
            SIDE_CHOICES[rule].length > 3 ? 2 : SIDE_CHOICES[rule].length,
            'chon-ben',
            SIDE_CHOICES[rule].map((sd) => (
              <OptionCard
                key={sd}
                testID={`ben-${sd}`}
                label={SIDE_BUTTON[sd]}
                on={draft.side === sd}
                onPress={() => onChange({ ...draft, side: sd })}
              />
            )),
          )
        : null}
      {draft.site && rule === 'midline' ? (
        <Text testID="khong-phan-ben" style={{ color: C.textSoft, fontSize: T.small }}>
          Vị trí nằm trên đường giữa, không cần chọn bên.
        </Text>
      ) : null}
      {hasDigit(draft.site)
        ? group(
            'Ngón số (1 là cái, 5 là út)',
            5,
            'chon-ngon',
            DIGITS.map((d) => (
              <OptionCard
                key={d.code}
                testID={`ngon-${d.code}`}
                label={d.label}
                on={draft.digit === d.code}
                onPress={() => onChange({ ...draft, digit: d.code })}
              />
            )),
          )
        : null}
      {surfaces
        ? group(
            'Mặt',
            surfaces.length,
            'chon-mat',
            SURFACES.filter((f) => surfaces.includes(f.code)).map((f) => (
              <OptionCard
                key={f.code}
                testID={`mat-${f.code}`}
                label={f.label}
                on={draft.surface === f.code}
                onPress={() => onChange({ ...draft, surface: f.code })}
              />
            )),
          )
        : null}
    </View>
  );
}

/** Bảng cảnh báo trùng vị trí. Không tự gộp, không chặn tạo vết mới. */
export function DuplicateSheet({
  visible,
  wounds,
  lastImage,
  onContinue,
  onCreate,
  onClose,
  busy,
}: {
  visible: boolean;
  wounds: Wound[];
  lastImage: (woundId: string) => WoundImage | undefined;
  onContinue: (w: Wound) => void;
  onCreate: () => void;
  onClose: () => void;
  busy?: boolean;
}) {
  return (
    <Sheet
      centered
      visible={visible}
      title="Đã có vết thương tại vị trí này"
      onClose={onClose}
      testID="bang-trung-vi-tri"
      footer={
        <View style={{ gap: space.s }}>
          <Button label="Tạo vết thương mới" icon="add" variant="secondary" loading={busy} onPress={onCreate} />
          <Button label="Quay lại" variant="ghost" onPress={onClose} />
        </View>
      }
    >
      <Muted>Đối chiếu ảnh và mô tả trước khi chọn. Nếu là vết khác, hãy thêm mô tả phân biệt khi tạo mới.</Muted>
      {wounds.map((w) => {
        const im = lastImage(w.id);
        return (
          <View
            key={w.id}
            testID={`trung-${w.code}`}
            style={{ gap: space.s, padding: space.m, backgroundColor: C.card, ...doctorOption }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              {im ? (
                <WoundPhoto image={im} style={{ width: 64, height: 64, borderRadius: radius.m }} />
              ) : (
                <View
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: radius.m,
                    backgroundColor: C.surfaceMuted,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon name="image-outline" size={24} color={C.textSoft} />
                </View>
              )}
              <View style={{ flex: 1, gap: space.xxs }}>
                <Text style={{ ...boxText.body, color: C.text, fontWeight: '600' }}>{woundShortName(w)}</Text>
                <Text
                  style={{ color: C.textSoft, fontSize: T.small }}
                >{`${startText(w)} · ${im ? `Khám gần nhất ${fmtDate(im.captureDate)}` : 'Chưa có ảnh'}`}</Text>
              </View>
            </View>
            <Button
              label={
                wounds.length > 1
                  ? `Tiếp tục theo dõi ${doctorWoundName(w, { wounds })}`
                  : 'Tiếp tục theo dõi vết thương hiện có'
              }
              icon="camera-outline"
              onPress={() => onContinue(w)}
            />
          </View>
        );
      })}
    </Sheet>
  );
}

/** Ô tìm ở trên, phần chọn ở dưới. Chữ trong ô tìm chỉ để gợi ý, không được lưu làm vị trí. */
export function SiteChooser({ draft, onChange }: { draft: SiteDraft; onChange: (v: SiteDraft) => void }) {
  const { data, me } = useStore();
  const frequent = useMemo(() => frequentSites(data, me?.role === 'doctor' ? me.id : undefined), [data, me]);
  // Vị trí bác sĩ đã dùng đứng trước, còn chỗ thì thêm lối tắt hay gặp; tối đa 6 ô.
  const quick = [
    ...frequent.map((hit) => {
      const area = areaByCode(hit.area)!;
      const loc = { region: area.region, area: area.code, site: hit.site!, side: hit.side ?? 'midline' };
      return { label: naturalLocation({ ...loc, surface: hit.surface, digit: hit.digit }), draft: hit };
    }),
    ...QUICK_SITES.filter((x) => !frequent.some((hit) => hit.site === x.draft.site)),
  ].slice(0, 6);
  const [q, setQ] = useState('');
  const found = searchSites(q);
  const pickArea = (area: string) => {
    setQ('');
    onChange({ area });
  };
  return (
    <View style={{ gap: space.m }}>
      <Field
        testID="o-tim-vi-tri"
        label="Tìm vị trí"
        hideLabel
        placeholder="Ví dụ hông trái, ngón cái"
        value={q}
        onChangeText={(v) => {
          setQ(v);
          if (v.trim() && draft.area) onChange({});
        }}
      />
      {q.trim() ? (
        found.length ? (
          <View testID="goi-y-vi-tri">
            {found.map((hit) => (
              <Pressable
                key={hit.draft.area + hit.label}
                accessibilityRole="button"
                accessibilityLabel={`${hit.label}, ${hit.area}`}
                onPress={() => {
                  setQ('');
                  onChange(hit.draft);
                }}
                style={({ pressed }) => ({
                  minHeight: size.touch + 4,
                  justifyContent: 'center',
                  paddingVertical: space.s,
                  borderBottomWidth: 1,
                  borderBottomColor: C.divider,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Text style={{ color: C.text, fontWeight: '600', fontSize: T.body }}>{hit.label}</Text>
                <Text style={{ color: C.textSoft, fontSize: T.small }}>{hit.area}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <>
            <Muted>Chưa có tên chuẩn này. Chọn vùng gần nhất, rồi ghi thêm vào mô tả.</Muted>
            <AreaGrid onPick={pickArea} />
          </>
        )
      ) : draft.area ? (
        <SitePanel draft={draft} onChange={onChange} onClear={() => onChange({})} />
      ) : (
        <>
          <View style={{ gap: space.s }} testID="chon-nhanh">
            <Title>Chọn nhanh</Title>
            <Grid cols={3}>
              {quick.map((x) => (
                <OptionCard key={x.label} role="button" label={x.label} on={false} onPress={() => onChange(x.draft)} />
              ))}
            </Grid>
          </View>
          <AreaGrid onPick={pickArea} />
        </>
      )}
    </View>
  );
}
