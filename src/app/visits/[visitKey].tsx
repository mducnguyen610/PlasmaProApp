import { PhotoGallery } from '@/components/images/PhotoGallery';
/** Chi tiết bộ ảnh và phiếu tương ứng. Hồ sơ cũ có thể có nhiều vết trong một lượt. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { DoctorVisit } from '@/components/wound/DoctorVisit';
import { NoAccess, useCanView } from '@/components/roles/Guard';
import { Text } from '@/components/base/Text';
import { useActivityDay } from '@/components/base/ActivityHeading';
import { withAreaStatus } from '@/lib/wound/areaLabel';
import { visitMoment } from '@/lib/roles/activityGroups';
import {
  Button,
  Card,
  Disclosure,
  Chip,
  Divider,
  Header,
  Muted,
  Notice,
  Screen,
  TextLink,
  WoundPhoto,
} from '@/components/base/ui';
import { isHistoricalSource } from '@/lib/capture/captureSet';
import { draftsOf } from '@/lib/assessment/evaluationDraft';
import { evaluationHeadline, scaleName } from '@/lib/assessment/evaluationView';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import type { Evaluation, Patient, Wound, WoundImage } from '@/lib/types';
import {
  visitPhoto,
  confirmedArea,
  methodOfArea,
  patientVisits,
  visitTime,
  woundVisits,
  type PatientVisit,
  type Visit,
} from '@/lib/wound/visits';
import { woundShortName } from '@/lib/wound/woundLocation';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { C, numeric, radius, space, T } from '@/theme';

export default function VisitScreen() {
  const { visitKey, patientId, woundId, anh } = useLocalSearchParams<{
    visitKey: string;
    patientId: string;
    woundId?: string;
    anh?: string;
  }>();
  const { data, me } = useStore();
  const today = useActivityDay();
  const { patient, woundsOf, imagesOf } = useLookups();
  const p = patient(patientId);
  const canView = useCanView(p);
  if (!p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;
  const wounds = woundsOf(p.id);
  const images = wounds.flatMap((w) => imagesOf(w.id).filter((i) => i.patientId === p.id));
  const visit = patientVisits(
    wounds.map((w) => w.id),
    images,
    data.evaluations,
    data.visits ?? [],
    p.id,
  ).find((v) => v.key === visitKey);
  if (!visit) return <NoAccess notFound />;
  const imgById = new Map(images.map((i) => [i.id, i]));
  const evById = new Map(data.evaluations.map((e) => [e.id, e]));
  const dateTime =
    me?.role === 'doctor'
      ? visitMoment(visit, today)
      : `${fmtDate(visit.date)}${visit.at && !visit.inferred ? ` · ${visitTime(visit.at)}` : ''}`;
  const only = woundId ? wounds.find((w) => w.id === woundId) : undefined;
  const group = only ? visit.wounds.find((g) => g.woundId === only.id) : undefined;
  const imagesOf2 = (g: Visit) =>
    g.imageIds.map((id) => imgById.get(id)).filter((x): x is WoundImage => !!x && x.woundId === g.woundId);
  const evalsOf = (g: Visit) =>
    g.evaluationIds
      .map((id) => evById.get(id))
      .filter(
        (x): x is Evaluation =>
          !!x && !isHistoricalSource(data, { imageId: x.imageId, captureSetId: x.criteria?.captureSetId }),
      );

  const beside =
    only && visit.wounds.length > 1 ? (
      <Pressable
        testID="xem-ca-luot"
        accessibilityRole="link"
        onPress={() =>
          router.push({ pathname: '/visits/[visitKey]', params: { visitKey: visit.key, patientId: p.id } })
        }
        style={({ pressed }) => ({
          minHeight: 44,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Ionicons name="calendar-outline" size={18} color={C.primary} />
        <Text
          style={{ flex: 1, color: C.primary, fontWeight: '600' }}
        >{`Xem cùng thời điểm (${visit.wounds.length} vết)`}</Text>
        <Ionicons name="chevron-forward" size={16} color={C.primary} />
      </Pressable>
    ) : null;
  if (only && group && me?.role === 'doctor')
    return (
      <DoctorVisit
        key={group.key}
        patient={p}
        wound={only}
        visit={group}
        initial={anh}
        evaluations={evalsOf(group)}
        canEdit={p.doctorId === me.id && !p.archivedAt}
        replaced={<OldPhotos group={group} />}
        others={beside}
      />
    );
  if (only) {
    return (
      <Screen
        header={
          <Header
            help="visitDetail"
            back
            title={me?.role === 'doctor' ? dateTime : woundShortName(only)}
            identity={{
              patient: p,
              wound: only.code,
              location: me?.role === 'doctor' ? doctorWoundName(only, data) : dateTime,
            }}
          />
        }
      >
        {visit.inferred ? <InferredNotice /> : null}
        {group ? (
          <WoundFocus
            patient={p}
            wound={only}
            visit={visit}
            group={group}
            images={imagesOf2(group)}
            evaluations={evalsOf(group)}
            initial={anh}
          />
        ) : (
          <Card flat>
            <Muted>{`${me?.role === 'doctor' ? doctorWoundName(only, data) : only.code} không có ảnh hoặc phiếu trong bộ này.`}</Muted>
          </Card>
        )}
        {beside}
      </Screen>
    );
  }

  return (
    <Screen
      header={
        <Header
          help="visitDetail"
          back
          title="Lần khám"
          identity={me?.role === 'doctor' ? { patient: p } : undefined}
          subtitle={me?.role === 'doctor' ? dateTime : `${p.code} · ${dateTime}`}
        />
      }
    >
      {visit.inferred ? <InferredNotice /> : null}
      {visit.wounds.length === 0 ? (
        <Card flat>
          <Muted>Chưa có ảnh hoặc phiếu.</Muted>
        </Card>
      ) : null}
      {visit.wounds.map((g) => {
        const w = wounds.find((x) => x.id === g.woundId);
        if (!w) return null;
        return (
          <WoundGroup
            key={g.woundId}
            patient={p}
            wound={w}
            visit={visit}
            group={g}
            images={imagesOf2(g)}
            evaluations={evalsOf(g)}
            flat={visit.wounds.length > 2}
          />
        );
      })}
    </Screen>
  );
}

function InferredNotice() {
  return (
    <Notice tone="gray" icon="information-circle-outline">
      Dữ liệu cũ chỉ có ngày khám, không có giờ.
    </Notice>
  );
}

/** Ảnh đã được thay thế chỉ nằm trong lịch sử của nhóm ảnh. */
function OldPhotos({ group }: { group: Visit }) {
  const { data, me } = useStore();
  if (me?.role !== 'doctor') return null;
  const old = data.images.filter((im) => im.woundId === group.woundId && im.visitId === group.key && im.replacedBy);
  if (!old.length) return null;
  return (
    <Disclosure title={`Ảnh đã được thay thế (${old.length})`}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {old.map((im) => (
          <Pressable
            key={im.id}
            testID={`anh-cu-${im.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Xem ảnh đã được thay thế ${im.id}`}
            onPress={() => router.push({ pathname: '/images/[id]', params: { id: im.id } })}
          >
            <WoundPhoto image={im} fit="cover" style={{ width: 80, height: 80, borderRadius: radius.m }} />
          </Pressable>
        ))}
      </View>
    </Disclosure>
  );
}

function WoundGroup({
  patient: p,
  wound: w,
  visit,
  group: g,
  images,
  evaluations,
  flat,
}: {
  flat: boolean;
  patient: Patient;
  wound: Wound;
  visit: PatientVisit;
  group: Visit;
  images: WoundImage[];
  evaluations: Evaluation[];
}) {
  const openImage = (im: WoundImage) =>
    router.push({
      pathname: '/visits/[visitKey]',
      params: { visitKey: visit.key, patientId: p.id, woundId: w.id, anh: im.id },
    });
  const { data, me } = useStore();
  const doctor = me?.role === 'doctor';
  const name = doctor ? doctorWoundName(w, data) : woundShortName(w);
  const single = images.length === 1;
  const [gridWidth, setGridWidth] = useState(0);
  return (
    <Card flat={flat} testID={`nhom-vet-${w.code}`} style={{ gap: space.m }}>
      <Pressable
        testID={`ten-vet-${w.code}`}
        accessibilityRole="link"
        accessibilityLabel={
          doctor
            ? `${name}, ${images.length} ảnh. Mở hồ sơ vết thương`
            : `${name}, ${w.code}, ${images.length} ảnh. Mở hồ sơ ${w.code}`
        }
        onPress={() => router.push({ pathname: '/wounds/[id]', params: { id: w.id } })}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s,
          minHeight: 48,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: C.primary }} />
        <View style={{ flex: 1, gap: space.xxs }}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{name}</Text>
          <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>
            {doctor ? `${images.length} ảnh` : `${w.code} · ${images.length} ảnh`}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.textSoft} />
      </Pressable>
      {images.length ? (
        <View
          onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}
        >
          {images.map((im) => (
            <Pressable
              key={im.id}
              testID={`anh-${im.id}`}
              accessibilityRole="button"
              accessibilityLabel={`Ảnh ${im.id} của ${doctor ? name : w.code}. Mở lớn`}
              onPress={() => openImage(im)}
              style={({ pressed }) => ({
                width: single ? '100%' : gridWidth ? Math.floor((gridWidth - space.s) / 2) : '45%',
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <WoundPhoto
                full={single}
                image={im}
                fit={single ? 'contain' : 'cover'}
                style={{ width: '100%', aspectRatio: single ? 4 / 3 : 1, borderRadius: radius.m }}
              />
            </Pressable>
          ))}
        </View>
      ) : (
        <Muted>Chỉ có phiếu đánh giá, chưa có ảnh.</Muted>
      )}
      <OldPhotos group={g} />
      <FormLinks patient={p} wound={w} visit={visit} evaluations={evaluations} imageId={visitPhoto(g, images)?.id} />
    </Card>
  );
}

/** Lối vào phiếu của vết trong lượt: phiếu đã hoàn tất (xem), phiếu nháp của chính bác sĩ phụ trách (tiếp tục). */
function FormLinks({
  patient: p,
  wound: w,
  visit,
  evaluations,
  imageId,
}: {
  patient: Patient;
  wound: Wound;
  visit: PatientVisit;
  evaluations: Evaluation[];
  imageId?: string;
}) {
  const { data, me } = useStore();
  const woundName = me?.role === 'doctor' ? doctorWoundName(w, data) : w.code;
  const isOwner = me?.role === 'doctor' && p.doctorId === me.id;
  const canEdit = isOwner && !p.archivedAt && w.status !== 'closed';
  const draftHere = canEdit
    ? draftsOf(data, w.id, me?.id).find(
        (d) =>
          d.patientId === p.id &&
          !isHistoricalSource(data, d) &&
          (d.visitId ??
            d.captureSetId ??
            data.images.find((im) => im.id === d.imageId && im.woundId === w.id)?.captureSetId ??
            data.images.find((im) => im.id === d.imageId && im.woundId === w.id)?.visitId) === visit.key,
      )
    : undefined;
  const canFill = canEdit && !draftHere && (!!imageId || !!visit.code);
  const completed = evaluations.length > 0;
  const summary = (e: Evaluation) => (me?.role === 'doctor' ? scaleName(e, data) : evaluationHeadline(e, data));
  return (
    <View
      testID={`the-phieu-${w.code}`}
      style={{ gap: space.s, padding: space.m, borderRadius: radius.m, backgroundColor: C.surfaceMuted }}
    >
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: space.s,
        }}
      >
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>Phiếu đánh giá</Text>
        {completed ? <Chip label="Đã hoàn tất" tone="green" icon="checkmark-circle" /> : null}
        {draftHere ? <Chip label="Chưa hoàn tất" tone="amber" icon="create-outline" /> : null}
        {!completed && !draftHere ? <Chip label="Chưa có phiếu" tone="gray" icon="time-outline" /> : null}
      </View>
      {evaluations.length === 1 ? <Muted>{summary(evaluations[0])}</Muted> : null}
      {evaluations.map((e, i) => (
        <OutlineLink
          woundName={woundName}
          key={e.id}
          testID={evaluations.length > 1 ? `xem-phieu-${w.code}-${e.id}` : `xem-phieu-${w.code}`}
          icon="document-text-outline"
          label={evaluations.length > 1 ? `Xem phiếu ${i + 1} · ${summary(e)}` : 'Xem phiếu'}
          onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })}
        />
      ))}
      {draftHere ? (
        <OutlineLink
          woundName={woundName}
          testID={`phieu-nhap-${w.code}`}
          icon="create-outline"
          tone="amber"
          label="Điền tiếp phiếu"
          onPress={() =>
            router.push({ pathname: '/evaluate/[woundId]', params: { woundId: w.id, nhap: draftHere.id } })
          }
        />
      ) : null}
      {!completed && canFill ? (
        <OutlineLink
          woundName={woundName}
          testID={`dien-phieu-${w.code}`}
          icon="add-circle-outline"
          label="Điền phiếu"
          onPress={() =>
            router.push({
              pathname: '/new-evaluation/[woundId]',
              params: { woundId: w.id, ...(imageId ? { imageId } : { visitId: visit.key }) },
            })
          }
        />
      ) : null}
    </View>
  );
}

function OutlineLink({
  label,
  woundName,
  onPress,
  icon,
  testID,
  tone,
}: {
  label: string;
  woundName: string;
  onPress: () => void;
  icon: 'document-text-outline' | 'create-outline' | 'add-circle-outline';
  testID?: string;
  tone?: 'amber';
}) {
  const color = tone === 'amber' ? C.amber : C.primary;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={`${label} · ${woundName}`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        paddingHorizontal: space.m,
        borderRadius: radius.m,
        borderWidth: 1,
        borderColor: C.border,
        backgroundColor: pressed ? C.surfaceMuted : C.card,
      })}
    >
      <Ionicons name={icon} size={20} color={color} />
      <Text style={{ flex: 1, color: C.text, fontWeight: '600' }}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
    </Pressable>
  );
}

/** Chế độ một vết: ảnh đang chọn lớn, "Ảnh n/N", ảnh thu nhỏ, diện tích, phiếu tương ứng. */
function WoundFocus({
  patient: p,
  wound: w,
  visit,
  group: g,
  images,
  evaluations,
  initial,
}: {
  patient: Patient;
  wound: Wound;
  visit: PatientVisit;
  group: Visit;
  images: WoundImage[];
  evaluations: Evaluation[];
  initial?: string;
}) {
  const { data, me } = useStore();
  const { imagesOf } = useLookups();
  const src = g.areaFrom;
  const primary = visitPhoto(g, images);
  const first =
    images.find((i) => i.id === initial)?.id ?? primary?.id ?? (src?.kind === 'image' ? src.id : images[0]?.id);
  const [sel, setSel] = useState<string | undefined>(first);
  const cur = images.find((i) => i.id === sel) ?? images[0];
  const curArea = cur ? confirmedArea(cur) : null;
  const areaText =
    curArea !== null
      ? withAreaStatus(formatAreaDisplay(curArea), me?.role === 'doctor' && cur ? methodOfArea(cur) : undefined)
      : cur?.frameFit === 'beyond'
        ? 'Ảnh chỉ hiển thị một phần vết thương, không thể đo toàn bộ diện tích'
        : g.areaCm2 !== null
          ? `Chưa đo trên ảnh này. Số đo của bộ ảnh: ${withAreaStatus(formatAreaDisplay(g.areaCm2), me?.role === 'doctor' ? g.areaMethod : undefined)}`
          : 'Chưa đo';
  const evOfCur = cur ? evaluations.find((e) => e.imageId === cur.id) : undefined;
  const shownEvals = evOfCur ? [evOfCur, ...evaluations.filter((e) => e.id !== evOfCur.id)] : evaluations;
  const visitsWithImages = woundVisits(w.id, imagesOf(w.id), data.evaluations, data.visits ?? []).filter(
    (v) => v.imageIds.length > 0,
  ).length;
  return (
    <>
      <Card testID={`nhom-vet-${w.code}`} style={{ gap: space.s }}>
        {cur ? (
          <>
            <PhotoGallery
              context="visit"
              selected={cur}
              images={images}
              select={setSel}
              title={
                (me?.role === 'doctor' ? patientTitle(p) : p.code) +
                ' · ' +
                (me?.role === 'doctor' ? doctorWoundName(w, data) : w.code)
              }
            />
            <OldPhotos group={g} />
            <Divider />
            <View
              testID="dien-tich-anh"
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 40 }}
            >
              <Text style={{ flex: 1, color: C.textBody }}>Diện tích</Text>
              <Text
                style={[
                  {
                    color: curArea !== null ? C.navy : C.textSoft,
                    fontWeight: curArea !== null ? '700' : '400',
                    fontSize: curArea !== null ? T.titleM : T.small,
                    flexShrink: 1,
                    textAlign: 'right',
                  },
                  numeric,
                ]}
              >
                {areaText}
              </Text>
            </View>
            {src?.kind === 'image' && src.id === cur.id ? (
              <View style={{ alignSelf: 'flex-end' }}>
                <Chip label="Số đo đại diện của bộ ảnh" tone="blue" />
              </View>
            ) : null}
            {src && src.kind !== 'image' ? (
              <TextLink
                label={src.kind === 'measurement' ? 'Xem số đo của bộ ảnh' : 'Xem số đo trên phiếu đánh giá'}
                onPress={() =>
                  router.push(
                    src.kind === 'measurement'
                      ? { pathname: '/images/[id]', params: { id: src.id } }
                      : { pathname: '/evaluations/[id]', params: { id: src.id } },
                  )
                }
              />
            ) : null}
            <Button
              variant="secondary"
              label="Xem chi tiết ảnh"
              onPress={() => router.push({ pathname: '/images/[id]', params: { id: cur.id } })}
            />
            <Divider />
          </>
        ) : (
          <Muted>Chỉ có phiếu đánh giá, chưa có ảnh của vết thương.</Muted>
        )}
        {!cur ? <OldPhotos group={g} /> : null}
        <FormLinks patient={p} wound={w} visit={visit} evaluations={shownEvals} imageId={primary?.id ?? cur?.id} />
      </Card>
      {images.length >= 2 ? (
        <View testID="so-sanh-hai-anh">
          <TextLink
            label="So sánh hai ảnh trong bộ này"
            onPress={() =>
              router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'anh', lanKham: g.key } })
            }
          />
        </View>
      ) : null}
      {visitsWithImages >= 2 ? (
        <View testID="so-sanh-hai-lan">
          <TextLink
            label="So sánh hai bộ ảnh"
            onPress={() =>
              router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'lan-kham', sau: cur?.id } })
            }
          />
        </View>
      ) : null}
    </>
  );
}
