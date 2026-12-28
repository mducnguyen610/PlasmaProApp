/**
 * "Chụp lần khám mới" có một tên và một cách chạy ở mọi nơi. Một vết thì vào thẳng buồng chụp, từ hai vết thì hỏi
 * "Chụp vết nào?" bằng bảng chọn từ đáy: ảnh, vị trí, lần khám gần nhất; chạm một vết là bắt đầu chụp vết đó. Không chọn sẵn, để tránh chụp nhầm.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { Sheet } from '@/components/base/Sheet';
import { Text } from '@/components/base/Text';
import { Button, Muted, WoundPhoto } from '@/components/base/ui';
import { visitMoment } from '@/lib/roles/activityGroups';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound } from '@/lib/types';
import { woundVisits } from '@/lib/wound/visits';
import { hasWoundLocation, startText, woundIdentity } from '@/lib/wound/woundIdentity';
import { coverImage } from '@/lib/images/woundImages';
import { C, numeric, radius, size, space, T } from '@/theme';

/** Nút chụp cố định ở đáy hồ sơ và bảng chọn vết đi kèm. */
export function CaptureVisitButton({
  patient: p,
  initiallyOpen = false,
}: {
  patient: Patient;
  initiallyOpen?: boolean;
}) {
  const { data, me } = useStore();
  const wounds = data.wounds.filter((w) => w.patientId === p.id && w.status !== 'closed');
  const [open, setOpen] = useState(initiallyOpen && wounds.length > 0);
  const draftOf = (w: Wound) =>
    data.captureDrafts
      ?.filter((d) => d.by === me?.id && d.woundId === w.id && d.shots.length)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const single = wounds.length === 1 ? wounds[0] : undefined;
  const addNew = () => router.push({ pathname: '/wound-new/[patientId]', params: { patientId: p.id, chup: '1' } });
  const start = (w: Wound) => {
    const draft = draftOf(w);
    if (!hasWoundLocation(w)) router.push({ pathname: '/wound-edit/[id]', params: { id: w.id } });
    else router.push({ pathname: '/guided-capture', params: draft ? draft.params : { woundId: w.id } });
  };
  const label =
    single && !hasWoundLocation(single)
      ? 'Bổ sung vị trí'
      : single && draftOf(single)
        ? 'Làm tiếp lần khám'
        : 'Chụp lần khám mới';
  return (
    <>
      <Button
        testID="chup-lan-kham"
        label={label}
        icon={label === 'Bổ sung vị trí' ? 'create-outline' : 'camera-outline'}
        onPress={() => (single ? start(single) : wounds.length ? setOpen(true) : addNew())}
      />
      <Sheet visible={open} title="Chụp vết nào?" testID="chon-vet-chup" onClose={() => setOpen(false)}>
        <View>
          {wounds.map((w, i) => (
            <WoundOption
              key={w.id}
              wound={w}
              first={!i}
              shots={draftOf(w)?.shots.length}
              onPress={() => {
                setOpen(false);
                start(w);
              }}
            />
          ))}
          <Pressable
            testID="them-vet-moi"
            accessibilityRole="button"
            accessibilityLabel="Vết thương mới"
            onPress={() => {
              setOpen(false);
              addNew();
            }}
            style={({ pressed }) => ({
              minHeight: size.button,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.m,
              borderTopWidth: 1,
              borderTopColor: C.divider,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View style={{ width: 64, alignItems: 'center' }}>
              <Ionicons name="add" size={size.icon.l} color={C.primary} />
            </View>
            <Text style={{ flex: 1, color: C.primary, fontWeight: '700' }}>Vết thương mới</Text>
          </Pressable>
        </View>
      </Sheet>
    </>
  );
}

function WoundOption({
  wound: w,
  first,
  shots,
  onPress,
}: {
  wound: Wound;
  first: boolean;
  shots?: number;
  onPress: () => void;
}) {
  const { data } = useStore();
  const { imagesOf } = useLookups();
  const today = useActivityDay();
  const images = imagesOf(w.id);
  const cover = coverImage(images, w.id, data.visits);
  const latest = woundVisits(w.id, images, data.evaluations, data.visits).at(-1);
  const ready = hasWoundLocation(w);
  const { name, mark } = woundIdentity(w, data);
  const title = ready ? name : 'Chưa ghi vị trí';
  const start = mark ? startText(w) : '';
  const last = latest
    ? `Khám gần nhất ${visitMoment({ ...latest, at: undefined }, today).toLowerCase()}`
    : 'Chưa có lần khám';
  const note = !ready ? 'Bổ sung vị trí trước khi chụp' : shots ? `Chưa hoàn tất, đã có ${shots}/5 ảnh` : '';
  return (
    <Pressable
      testID={`vet-${w.code}`}
      accessibilityRole="button"
      accessibilityLabel={[title, start, last, note].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.m,
        paddingVertical: space.m,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: C.divider,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {cover ? (
        <WoundPhoto image={cover} style={{ width: 64, height: 64, borderRadius: radius.m }} />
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
          <Ionicons name="image-outline" size={size.icon.l} color={C.textSoft} />
        </View>
      )}
      <View style={{ flex: 1, gap: space.xxs }}>
        <Text style={{ color: C.text, fontWeight: '700' }}>{title}</Text>
        {start ? <Muted>{start}</Muted> : null}
        <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{last}</Text>
        {note ? <Text style={[{ color: C.amber, fontSize: T.small, fontWeight: '600' }, numeric]}>{note}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={size.icon.s} color={C.textSoft} />
    </Pressable>
  );
}
