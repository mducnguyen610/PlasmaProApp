import { useEffect, useState } from 'react';
import { Modal, View } from 'react-native';

import { SurfaceContext } from '@/components/base/surface';
import { Text } from '@/components/base/Text';
import { lessonsFor, missingLessons, type Lesson } from '@/lib/capture/lessons';
import type { Framing } from '@/lib/capture/types';
import { notify } from '@/lib/dialog';
import { captureTraining } from '@/lib/store';
import { space, stage } from '@/theme';
import { CaptureTraining } from './CaptureTraining';

/** Học cách chụp trước, mở từ sách hướng dẫn của bác sĩ. Dùng chung tiến độ với buồng chụp; đã học đủ thì mở để ôn. */
export function CaptureLessons({
  doctorId,
  mode,
  close,
}: {
  doctorId: string;
  mode: Framing['mode'];
  close: () => void;
}) {
  const [plan, setPlan] = useState<{ lessons: Lesson[]; replay: boolean }>();
  useEffect(() => {
    let active = true;
    captureTraining
      .read(doctorId)
      .catch(() => [])
      .then((done) => {
        const missing = missingLessons(done, mode);
        if (active)
          setPlan(missing.length ? { lessons: missing, replay: false } : { lessons: lessonsFor(mode), replay: true });
      });
    return () => {
      active = false;
    };
  }, [doctorId, mode]);
  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <SurfaceContext.Provider value="stage">
        <View testID="hoc-truoc" style={{ flex: 1, backgroundColor: stage.bg }}>
          {plan ? (
            <CaptureTraining
              mode={mode}
              lessons={plan.lessons}
              replay={plan.replay}
              close={close}
              done={close}
              onLesson={
                plan.replay
                  ? undefined
                  : (lesson) => {
                      captureTraining
                        .complete(doctorId, [lesson])
                        .catch(() => notify('Chưa lưu được tiến độ học', 'Lần sau bạn cần học lại bài này.'));
                    }
              }
            />
          ) : (
            <Text style={{ color: stage.text, padding: space.l }}>Đang mở bài học…</Text>
          )}
        </View>
      </SurfaceContext.Provider>
    </Modal>
  );
}
