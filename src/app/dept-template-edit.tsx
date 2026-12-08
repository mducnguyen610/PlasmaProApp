import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { CheckRow } from '@/components/assessment/DeptTemplate';
import { useDept } from '@/components/assessment/useDept';
import { NoAccess } from '@/components/Guard';
import { Text } from '@/components/Text';
import { Button, Card, Field, Header, Muted, Notice, Screen } from '@/components/ui';
import { useDiscardGuard } from '@/components/useDiscardGuard';
import { templateProblems } from '@/lib/deptTemplate';
import { useStore } from '@/lib/store';
import { C, T } from '@/theme';

/**
 * 08/12/2026: tạo mẫu (không có id) hoặc chỉnh mẫu của khoa. Nhập tên, tích chọn tiêu chí từ danh mục, bấm "Lưu mẫu".
 * Cần tên và ít nhất một tiêu chí. Lưu mẫu thay đổi cấu hình của cả khoa (phiên bản mới); đánh giá đã lưu giữ phiên bản cũ.
 */
export default function DeptTemplateEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { me, saveDeptTemplate } = useStore();
  const dept = useDept();
  const cur = id ? dept.templates.find((t) => t.id === id) : undefined;
  const [name, setName] = useState(cur?.name ?? '');
  const [ids, setIds] = useState<string[]>(cur?.criteriaIds ?? []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const lock = useRef(false);
  const dirty = name !== (cur?.name ?? '') || ids.join() !== (cur?.criteriaIds ?? []).join();
  const allowLeave = useDiscardGuard(dirty && !done);
  if (me?.role !== 'doctor') return <NoAccess />;
  if (id && !cur) return <NoAccess notFound />;
  if (!dept.canEdit) return <Screen header={<Header back title={cur ? 'Chỉnh sửa mẫu' : 'Tạo mẫu'} />}>
    <Notice icon="lock-closed-outline">Chỉ bác sĩ của khoa có quyền cấu hình được tạo hoặc chỉnh sửa mẫu dùng chung.</Notice>
  </Screen>;
  const toggle = (cid: string) => setIds(ids.includes(cid) ? ids.filter((x) => x !== cid) : [...ids, cid]);
  const save = async () => {
    if (lock.current) return;
    const problems = templateProblems({ name, criteriaIds: ids }, dept.catalog, dept.templates.filter((t) => t.id !== cur?.id));
    if (problems.length) { setError(problems.join(' ')); return; }
    lock.current = true; setBusy(true); setError('');
    try {
      await saveDeptTemplate({ ...(cur ? { id: cur.id } : {}), departmentCode: dept.code, name, criteriaIds: ids });
      setDone(true); allowLeave();
      router.back();
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa lưu được.'); lock.current = false; }
    finally { setBusy(false); }
  };
  return (
    <Screen header={<Header back title={cur ? 'Chỉnh sửa mẫu' : 'Tạo mẫu'} subtitle={cur ? `${cur.name} · phiên bản ${cur.version}` : dept.name} />}
      footer={<View style={{ gap: 8 }}>
        {error ? <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '600' }}>{error}</Text> : null}
        <Button label="Lưu mẫu" icon="save-outline" loading={busy} onPress={() => void save()} />
      </View>}>
      <Field label="Tên mẫu" value={name} onChangeText={setName} placeholder="Ví dụ: Theo dõi vết mổ" />
      <Card testID="danh-muc-tieu-chi" style={{ gap: 0 }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: T.titleM }}>{dept.name}</Text>
        <Muted>{`Đã chọn ${ids.length}/${dept.catalog.length} tiêu chí`}</Muted>
        <View style={{ height: 8 }} />
        {dept.catalog.map((c, i) => <CheckRow key={c.id} first={i === 0} label={c.label} checked={ids.includes(c.id)} onToggle={() => toggle(c.id)} />)}
      </Card>
      <Muted>{cur
        ? `"Lưu mẫu" tạo phiên bản ${cur.version + 1} và áp dụng cho cả khoa từ lần đánh giá mới. Đánh giá đã lưu và phiếu đang nhập giữ phiên bản đã mở.`
        : '"Lưu mẫu" thêm một mẫu mới vào danh sách của khoa, không ghi đè mẫu khác.'}</Muted>
    </Screen>
  );
}
