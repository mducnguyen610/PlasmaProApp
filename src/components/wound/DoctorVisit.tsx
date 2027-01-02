/**
 * Một lần khám của một vết, phía bác sĩ: ảnh lớn, dải góc chụp, số đo, phiếu, nguồn đo.
 * Thay phần "bộ ảnh" của tab Ảnh cũ. Thao tác với bộ ảnh nằm trong menu ba chấm; nút chính theo việc còn thiếu (visitFooter).
 */
import { AreaMethod } from '@/components/wound/AreaMethod';
import { AppIcon } from '@/components/base/AppIcon';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { AssessmentReport } from '@/components/assessment/AssessmentReport';
import { ColorReview } from '@/components/capture/ColorReview';
import { MoreMenu, type MenuItem } from '@/components/base/MoreMenu';
import { PhotoGallery } from '@/components/images/PhotoGallery';
import { ChangeSummary } from '@/components/images/PhotoPair';
import { SetThumbnail } from '@/components/images/SetThumbnail';
import { Sheet } from '@/components/base/Sheet';
import { Text } from '@/components/base/Text';
import { Card, Chip, Header, Muted, Notice, Screen, SectionTitle, TextLink } from '@/components/base/ui';
import { useVisitWork, visitFooter } from '@/components/wound/WoundSets';
import { openVisitSource } from '@/components/wound/WoundVisits';
import { recordMoment, visitMoment } from '@/lib/roles/activityGroups';
import { missingMeasure } from '@/lib/assessment/assessmentMeasurement';
import { reconfirmReasons, setImages, woundSets } from '@/lib/capture/captureSet';
import { localDay } from '@/lib/plan/course';
import { confirmDanger, notify, success } from '@/lib/dialog';
import { scaleName } from '@/lib/assessment/evaluationView';
import { formatAreaDisplay } from '@/lib/naming';
import { originalUri } from '@/lib/images/photoFiles';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { useLookups, useStore } from '@/lib/store';
import type { Evaluation, Patient, Wound, WoundImage } from '@/lib/types';
import { compareVisits, photoVisits, woundVisits, type Visit } from '@/lib/wound/visits';
import { changeLine, pairDay } from '@/lib/wound/woundPage';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { C, numeric, size, space, T } from '@/theme';

export function DoctorVisit({
  patient: p,
  wound: w,
  visit,
  initial,
  canEdit,
  evaluations,
  replaced,
  others,
}: {
  patient: Patient;
  wound: Wound;
  visit: Visit;
  initial?: string;
  canEdit: boolean;
  /** Phiếu còn hiệu lực của lần khám này. */
  evaluations: Evaluation[];
  /** Ảnh đã được thay thế; lối sang các vết khác chụp cùng lúc. */
  replaced?: ReactNode;
  others?: ReactNode;
}) {
  const { data, changeCover, changeRepresentative } = useStore();
  const { imagesOf } = useLookups();
  const today = useActivityDay();
  const work = useVisitWork(w, visit, true);
  const { rep, set, draft } = work;
  const images = imagesOf(w.id);
  const list: WoundImage[] = set
    ? setImages(data, set)
        .map((x) => x.image)
        .filter(
          (i) =>
            i.patientId === p.id &&
            i.woundId === w.id &&
            i.captureSetId === set.id &&
            i.visitId === set.visitId &&
            i.status !== 'excluded',
        )
    : images.filter(
        (i) => i.patientId === p.id && visit.imageIds.includes(i.id) && i.status !== 'excluded' && !i.replacedBy,
      );
  const [selId, setSelId] = useState<string | undefined>(initial);
  // Ảnh vừa lưu hoặc mở bằng đường dẫn khác tới cùng lần khám.
  const [lastInit, setLastInit] = useState(initial);
  if (initial !== lastInit) {
    setLastInit(initial);
    if (initial && list.some((i) => i.id === initial)) setSelId(initial);
  }
  const [coverOpen, setCoverOpen] = useState(false);
  const [swap, setSwap] = useState(false);
  const cover = list.find((i) => i.displayCover) ?? rep;
  const im = list.find((i) => i.id === selId) ?? cover ?? list[0];
  // Giữ mã ảnh đang xem trên đường dẫn: quay lại từ luồng gán nhãn vẫn đúng ảnh đó.
  const select = (id: string) => {
    setSelId(id);
    router.setParams({ anh: id });
  };
  const canCapture = canEdit && w.status !== 'closed';

  const visits = woundVisits(w.id, images, data.evaluations, data.visits ?? []);
  const at = visits.findIndex((v) => v.key === visit.key);
  const previous = visits[at - 1];
  const shots = photoVisits(visits, images);
  const mine = shots.findIndex((c) => c.visit.key === visit.key);
  const before = mine >= 0 ? shots[mine + 1] : undefined;
  const areaStatus = work.evaluation?.criteria?.results.find((r) => r.criterionId === 'size-area')?.status;
  const noArea =
    areaStatus === 'not_measured'
      ? 'Chưa có số đo'
      : areaStatus === 'unable' && !rep?.unavailableAreaReason
        ? 'Không thể đo'
        : rep || im
          ? missingMeasure(rep ?? im!)
          : 'Chưa có số đo';
  const change =
    previous &&
    visit.areaCm2 != null &&
    previous.areaCm2 != null &&
    ['down', 'up', 'same'].includes(compareVisits(visit, previous).kind)
      ? changeLine(visit, previous)
      : null;

  const menu: MenuItem[] = [];
  if (im)
    menu.push({
      label: 'Chi tiết ảnh',
      icon: 'image-outline',
      onPress: () => router.push({ pathname: '/images/[id]', params: { id: im.id } }),
    });
  if (list.length > 1)
    menu.push({
      label: 'So sánh hai ảnh trong bộ',
      icon: 'images-outline',
      onPress: () =>
        router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id, kieu: 'anh', lanKham: visit.key } }),
    });
  if (canCapture) {
    if (rep && !work.blocked)
      menu.push({ label: 'Chỉnh đánh dấu ảnh đại diện', icon: 'create-outline', onPress: work.mark });
    if (set && list.length > 1)
      menu.push({ label: 'Đổi ảnh bìa', icon: 'image-outline', onPress: () => setCoverOpen(true) });
    if (set)
      menu.push({
        label: 'Đổi ảnh đại diện',
        icon: 'swap-horizontal',
        testID: 'doi-dai-dien',
        onPress: () => setSwap(true),
      });
    if (im && (!work.evaluation || work.capture || work.draft))
      menu.push({ label: 'Chụp lần khám mới', icon: 'add', onPress: work.start });
  }
  // Phiếu hiện hành nằm ngay dưới ảnh. Ảnh đại diện vừa đổi thì phiếu cũ chỉ là một dòng, không trình bày như kết quả của ảnh mới.
  const inline = work.evaluation?.criteria && !set?.needsReconfirm ? work.evaluation : undefined;
  const rows = evaluations.filter((e) => e.id !== inline?.id);
  return (
    <Screen
      footer={visitFooter(work, canCapture)}
      header={
        <Header
          back
          help="visitDetail"
          title={pairDay(visitMoment(visit, today), today)}
          identity={{ patient: p, location: doctorWoundName(w, data) }}
          rightInline
          right={
            menu.length ? (
              <MoreMenu testID="menu-bo-anh" label="Thao tác với bộ ảnh" title="Bộ ảnh" items={menu} />
            ) : null
          }
        />
      }
    >
      <View testID={`nhom-vet-${w.code}`} style={{ gap: space.l }}>
        {visit.inferred ? (
          <Notice tone="gray" icon="information-circle-outline">
            Dữ liệu cũ chỉ có ngày chụp, không có giờ.
          </Notice>
        ) : null}
        {set?.coverageReview?.status === 'partial' && (
          <Notice>{`Ảnh chưa phủ đủ vết thương. ${set.coverageReview.reason ?? ''}`.trim()}</Notice>
        )}
        {set && !set.coverageReview && rep?.capture?.framing?.whole === false && (
          <Notice tone="gray">Chưa xác nhận 5 ảnh phủ đủ vết thương.</Notice>
        )}
        {im?.retakeRequested ? (
          <Notice icon="camera-outline">{`Cần chụp lại ảnh này. ${im.retakeRequested}`}</Notice>
        ) : null}
        {work.blocked ? (
          <Notice tone="gray" icon="lock-closed-outline">
            {work.blocked}
          </Notice>
        ) : null}
        {set ? <PendingAssessment wound={w} canEdit={canEdit} setId={set.id} /> : null}
        {im ? (
          <View>
            <PhotoGallery
              context="wound"
              coverId={cover?.id}
              images={list}
              selected={im}
              select={select}
              representative={rep?.id}
              title={patientTitle(p) + ' · ' + doctorWoundName(w, data)}
              withLabels
              initialOverlay
            />
            {originalUri(im) ? (
              <ColorReview key={im.id} uri={originalUri(im)!} color={im.capture?.framing?.color} />
            ) : null}
          </View>
        ) : (
          <Muted>Lần khám này chỉ có phiếu, chưa có ảnh.</Muted>
        )}
        <Card testID="dien-tich-anh" style={{ gap: space.xs }}>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              columnGap: space.l,
              rowGap: space.xs,
            }}
          >
            <Text
              style={[
                {
                  color: visit.areaCm2 == null ? C.textBody : C.text,
                  fontWeight: '700',
                  fontSize: visit.areaCm2 == null ? T.body : T.stat,
                },
                numeric,
              ]}
            >
              {visit.areaCm2 == null ? noArea : formatAreaDisplay(visit.areaCm2)}
            </Text>
            {change ? (
              <View style={{ flexGrow: 1 }}>
                <ChangeSummary
                  line={{
                    ...change,
                    sub: 'so với ' + visitMoment({ ...previous, at: undefined }, today).toLowerCase(),
                  }}
                  testID="so-voi-lan-truoc"
                />
              </View>
            ) : null}
          </View>
          <AreaMethod method={visit.areaMethod} />
        </Card>
        {inline?.criteria ? (
          <View testID="phieu-trong-lan-kham" style={{ gap: space.s }}>
            <SectionTitle>Phiếu đánh giá</SectionTitle>
            <AssessmentReport key={inline.id} data={data} a={inline.criteria} />
          </View>
        ) : null}
        <Card flat testID={`the-phieu-${w.code}`} style={{ paddingVertical: space.xs }}>
          {inline ? (
            <Row
              first
              testID={`xem-phieu-${w.code}`}
              label="Sửa phiếu và lịch sử sửa"
              onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: inline.id } })}
            />
          ) : null}
          {rows.map((e, i) => (
            <Row
              key={e.id}
              first={!i && !inline}
              testID={evaluations.length > 1 ? `xem-phieu-${w.code}-${e.id}` : `xem-phieu-${w.code}`}
              label={evaluations.length > 1 ? `Phiếu đánh giá ${i + 1}` : 'Phiếu đánh giá'}
              value={set?.needsReconfirm ? 'Trước khi đổi ảnh' : e.criteria ? 'Đã lưu' : scaleName(e, data)}
              onPress={() => router.push({ pathname: '/evaluations/[id]', params: { id: e.id } })}
            />
          ))}
          {draft && canCapture ? (
            <Row
              first={!evaluations.length}
              testID={`phieu-nhap-${w.code}`}
              label="Phiếu đánh giá"
              chip={<Chip label="Chưa hoàn tất" tone="amber" />}
              onPress={work.assess}
            />
          ) : !evaluations.length ? (
            <Row first label="Phiếu đánh giá" value="Chưa có" />
          ) : null}
          {visit.areaFrom ? (
            <Row testID="nguon-do" label="Nguồn và cách đo" onPress={() => openVisitSource(visit, p.id)} />
          ) : null}
          {before && rep ? (
            <Row
              testID="so-sanh-hai-lan"
              label="So sánh với lần trước"
              onPress={() =>
                router.push({
                  pathname: '/compare/[woundId]',
                  params: { woundId: w.id, kieu: 'lan-kham', truoc: before.primary.id, sau: rep.id },
                })
              }
            />
          ) : null}
        </Card>
        {replaced}
        {others}
      </View>
      <Sheet visible={coverOpen} title="Đổi ảnh bìa" onClose={() => setCoverOpen(false)}>
        <Muted>Chỉ đổi ảnh hiện đầu bộ. Ảnh đại diện, số đo, nhãn và phiếu đánh giá giữ nguyên.</Muted>
        {set &&
          canCapture &&
          list.map((x, i) => (
            <Pressable
              key={x.id}
              accessibilityRole="button"
              disabled={x.id === cover?.id}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}
              onPress={async () => {
                try {
                  await changeCover(set.id, x.id);
                  select(x.id);
                  setCoverOpen(false);
                  success('Đã đổi ảnh bìa');
                } catch (e) {
                  notify('Chưa đổi được ảnh bìa', e instanceof Error ? e.message : 'Hãy thử lại.');
                }
              }}
            >
              <View style={{ width: 72 }}>
                <SetThumbnail image={x} representative={x.id === rep?.id} />
              </View>
              <Text style={{ flex: 1, color: C.text }}>
                {x.id === cover?.id ? 'Ảnh bìa hiện tại' : `Dùng ảnh ${x.setSeq ?? i + 1} làm bìa`}
              </Text>
            </Pressable>
          ))}
      </Sheet>
      <Sheet visible={swap} title="Đổi ảnh đại diện" onClose={() => setSwap(false)}>
        {set && canCapture
          ? list.map((x, i) => (
              <Pressable
                key={x.id}
                testID={`dat-dai-dien-${x.setSeq ?? i + 1}`}
                accessibilityRole="button"
                disabled={x.id === rep?.id}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}
                onPress={() => {
                  setSwap(false);
                  confirmDanger(
                    'Đổi ảnh đại diện?',
                    'Số đo và nhãn cũ vẫn được giữ trong lịch sử. Hãy kiểm tra lại số đo và phiếu đánh giá trên ảnh mới.',
                    async () => {
                      try {
                        await changeRepresentative(set.id, x.id);
                        select(x.id);
                        success('Đã đổi ảnh đại diện');
                      } catch (e) {
                        notify('Chưa đổi được ảnh', e instanceof Error ? e.message : 'Hãy thử lại.');
                      }
                    },
                    'Đổi ảnh đại diện',
                    'Giữ nguyên',
                  );
                }}
              >
                <View style={{ width: 72 }}>
                  <SetThumbnail image={x} representative={rep?.id === x.id} />
                </View>
                <Text style={{ color: C.text, flex: 1 }}>
                  {x.id === rep?.id ? 'Ảnh đại diện hiện tại' : `Dùng ảnh ${x.setSeq ?? i + 1}`}
                </Text>
              </Pressable>
            ))
          : null}
      </Sheet>
    </Screen>
  );
}

function Row({
  label,
  value,
  chip,
  onPress,
  first,
  testID,
}: {
  label: string;
  value?: string;
  chip?: ReactNode;
  onPress?: () => void;
  first?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={[label, value].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: C.divider,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ flex: 1, color: C.text }}>{label}</Text>
      {value ? (
        <Text style={{ flexShrink: 1, color: C.textBody, fontSize: T.small, textAlign: 'right' }}>{value}</Text>
      ) : null}
      {chip}
      {onPress ? <AppIcon name="chevron-forward" size={size.icon.s} color={C.textSoft} /> : null}
    </Pressable>
  );
}

/** Bộ ảnh vừa đổi ảnh nguồn: cần đo lại hoặc xác nhận lại phiếu. */
export function PendingAssessment({ wound, canEdit, setId }: { wound: Wound; canEdit: boolean; setId?: string }) {
  const { data } = useStore();
  const pending = woundSets(data, wound.id)
    .filter((s) => s.needsReconfirm && (!setId || s.id === setId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!pending.length) return null;
  return (
    <View style={{ gap: space.s }}>
      {pending.map((s) => {
        const measure = reconfirmReasons(data, s).includes('measure');
        return (
          <Card flat key={s.id} testID={`pending-${s.id}`} style={{ gap: space.s }}>
            <Text
              style={{ color: C.text, fontWeight: '600' }}
            >{`Đã đổi ảnh đại diện · ${recordMoment(s.capturedAt ?? s.createdAt, localDay())}`}</Text>
            {canEdit && wound.status !== 'closed' ? (
              measure ? (
                <TextLink
                  label="Đo lại ảnh đại diện"
                  onPress={() =>
                    router.push({
                      pathname: '/guided-capture',
                      params: { woundId: wound.id, anh: s.representativeImageId },
                    })
                  }
                />
              ) : (
                <TextLink
                  label="Xác nhận lại đánh giá"
                  onPress={() =>
                    router.push({
                      pathname: '/evaluate/[woundId]',
                      params: {
                        woundId: wound.id,
                        imageId: s.representativeImageId,
                        visitId: s.visitId,
                        sua: s.assessmentId,
                      },
                    })
                  }
                />
              )
            ) : null}
          </Card>
        );
      })}
    </View>
  );
}
