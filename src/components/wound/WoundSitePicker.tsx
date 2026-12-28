/**
 * Chọn vị trí trước khi chụp: bộ chọn vị trí vết thương hai bước, thay sơ đồ cơ thể.
 * Bước 1 "Chọn vùng cơ thể": lưới 2 cột, thẻ trắng bo 16, viền mảnh, chữ lớn, không mô tả phụ; chọn xong tự sang Bước 2.
 * Bước 2 "Chọn vị trí cụ thể": thẻ Vị trí cụ thể, thẻ Bên cơ thể (chỉ khi vị trí cần), dòng tổng hợp tên vị trí, nút Xác nhận cố định ở chân màn.
 * Danh sách lấy từ woundSites.BODY_AREAS (không giữ danh sách riêng trong màn).
 * Bảng "Đã có vết thương tại vị trí này": ảnh thu nhỏ, vị trí, ngày ghi nhận gần nhất; Tiếp tục theo dõi, Tạo vết thương mới, Quay lại.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { useStore } from '@/lib/store';
import { frequentSites, otherSiteNames } from '@/lib/wound/woundSuggestions';
import { useMemo, useState, type ReactNode } from 'react';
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
  draftSummary,
  isOtherSite,
  OTHER_TEXT_MAX,
  SIDE_BUTTON,
  SIDE_CHOICES,
  sideRuleOf,
  siteButtonLabel,
  type SiteDraft,
} from '@/lib/wound/woundSites';
import { C, doctorOption, T, radius, space } from '@/theme';

const R = 16;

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

/** Một thẻ lựa chọn: trắng, bo 16, viền mảnh; đang chọn thì nền xanh nhạt, viền xanh, dấu tích. */
function OptionCard({
  label,
  on,
  onPress,
  testID,
  wide,
  minHeight = 64,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  testID?: string;
  wide?: boolean;
  minHeight?: number;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: on, selected: on }}
      aria-checked={on}
      accessibilityLabel={on ? `${label}, đang chọn` : label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: wide ? '100%' : '48.5%',
        minHeight,
        borderRadius: R,
        paddingHorizontal: space.m,
        paddingVertical: space.m,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        backgroundColor: on ? C.primarySoft : C.card,
        ...(on ? { borderWidth: 2, borderColor: C.primary } : doctorOption),
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text
        style={{
          flex: 1,
          color: on ? C.primary : C.text,
          fontWeight: '700',
          fontSize: T.cardTitle,
          textAlign: wide ? 'center' : 'left',
        }}
      >
        {label}
      </Text>
      {on ? <Ionicons name="checkmark-circle" size={22} color={C.primary} /> : null}
    </Pressable>
  );
}
const Grid = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.m }}>
    {children}
  </View>
);

/** Bước 1: chọn vùng cơ thể. */
export function AreaGrid({ value, onPick }: { value?: string; onPick: (code: string) => void }) {
  return (
    <View testID="chon-vung-co-the" accessibilityRole="radiogroup" style={{ gap: space.m }}>
      <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '500', fontSize: T.titleM }}>
        Chọn vùng cơ thể
      </Text>
      <Grid>
        {BODY_AREAS.map((a) => (
          <OptionCard
            key={a.code}
            testID={`vung-${a.code}`}
            label={a.label}
            on={value === a.code}
            wide={a.code === 'khac'}
            minHeight={72}
            onPress={() => onPick(a.code)}
          />
        ))}
      </Grid>
    </View>
  );
}

/** Bước 2: vị trí cụ thể, bên cơ thể, tên tổng hợp. Danh sách theo vùng đã chọn. */
export function SitePanel({ draft, onChange }: { draft: SiteDraft; onChange: (d: SiteDraft) => void }) {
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
  const summary = draftSummary(draft);
  const card = { gap: space.m };
  return (
    <View testID="chon-vi-tri-cu-the" style={{ gap: space.l }}>
      <Text
        testID="vung-da-chon"
        accessibilityRole="header"
        style={{ color: C.text, fontWeight: '500', fontSize: T.titleM }}
      >
        {area.label}
      </Text>
      <View style={card}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.cardTitle }}>Vị trí cụ thể</Text>
        <View accessibilityRole="radiogroup">
          <Grid>
            {area.sites.map((s) => (
              <OptionCard
                key={s.site}
                testID={`vi-tri-${s.site}`}
                label={siteButtonLabel(area, s)}
                on={draft.site === s.site}
                minHeight={56}
                onPress={() =>
                  onChange({
                    ...draft,
                    site: s.site,
                    side:
                      s.sides === 'midline' || (draft.side && !SIDE_CHOICES[s.sides].includes(draft.side))
                        ? undefined
                        : draft.side,
                  })
                }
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
      </View>
      {draft.site && rule && rule !== 'midline' ? (
        <View style={card} testID="chon-ben">
          <Text style={{ color: C.text, fontWeight: '700', fontSize: T.cardTitle }}>Bên cơ thể</Text>
          <View accessibilityRole="radiogroup">
            <Grid>
              {SIDE_CHOICES[rule].map((sd) => (
                <OptionCard
                  key={sd}
                  testID={`ben-${sd}`}
                  label={SIDE_BUTTON[sd]}
                  on={draft.side === sd}
                  minHeight={56}
                  onPress={() => onChange({ ...draft, side: sd })}
                />
              ))}
            </Grid>
          </View>
        </View>
      ) : null}
      {draft.site && rule === 'midline' ? (
        <Text testID="khong-phan-ben" style={{ color: C.textSoft, fontSize: T.small }}>
          Vị trí nằm trên đường giữa, không cần chọn bên.
        </Text>
      ) : null}
      <View
        testID="ten-vi-tri"
        accessible
        accessibilityLabel={summary ? `Vị trí: ${summary}` : 'Chưa đủ thông tin vị trí'}
        style={{ alignItems: 'center', paddingVertical: space.s }}
      >
        <Text
          style={{
            color: summary ? C.text : C.textSoft,
            fontWeight: '700',
            fontSize: summary ? T.titleL : T.body,
            textAlign: 'center',
          }}
        >
          {summary ?? 'Chọn vị trí cụ thể và bên cơ thể'}
        </Text>
      </View>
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
                  <Ionicons name="image-outline" size={24} color={C.textSoft} />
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

export function SiteChooser({ draft, onChange }: { draft: SiteDraft; onChange: (v: SiteDraft) => void }) {
  const { data, me } = useStore();
  const frequent = useMemo(() => frequentSites(data, me?.role === 'doctor' ? me.id : undefined), [data, me]);
  const [q, setQ] = useState('');
  const found = searchSites(q);
  return (
    <View style={{ gap: space.m }}>
      <Field
        label="Tìm vị trí vết thương"
        placeholder="Ví dụ gót trái, vùng cùng cụt"
        value={q}
        onChangeText={(v) => {
          setQ(v);
          if (v.trim() && draft.area) onChange({});
        }}
      />
      {!q.trim() && !draft.area && frequent.length > 0 && (
        <>
          <Muted>Vị trí thường dùng</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {frequent.map((hit) => (
              <Button
                key={draftSummary(hit)}
                label={draftSummary(hit)!}
                variant="secondary"
                onPress={() => onChange(hit)}
              />
            ))}
          </View>
        </>
      )}
      {q.trim() ? (
        <>
          {found.map(({ draft: hit, label }) => {
            const sides = sideRuleOf(areaByCode(hit.area), hit.site);
            const choose = (value: SiteDraft) => {
              setQ('');
              onChange(value);
            };
            if (!hit.side && (sides === 'lr' || sides === 'lrm'))
              return (
                <View key={label} style={{ gap: space.s }}>
                  <Text style={{ color: C.text, fontWeight: '600' }}>{label}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                    {SIDE_CHOICES[sides].map((side) => (
                      <Button
                        key={side}
                        label={SIDE_BUTTON[side]}
                        variant="secondary"
                        onPress={() => choose({ ...hit, side })}
                      />
                    ))}
                  </View>
                </View>
              );
            return <Button key={hit.area + label} label={label} variant="secondary" onPress={() => choose(hit)} />;
          })}
          {!found.length && <Muted>Không tìm thấy vị trí. Thử từ khác hoặc chọn theo vùng.</Muted>}
          <Button label="Chọn theo vùng" variant="ghost" onPress={() => setQ('')} />
        </>
      ) : draft.area ? (
        <>
          <SitePanel draft={draft} onChange={onChange} />
          <Button label="Đổi vùng cơ thể" variant="ghost" onPress={() => onChange({})} />
        </>
      ) : (
        <AreaGrid onPick={(area) => onChange({ area })} />
      )}
    </View>
  );
}
