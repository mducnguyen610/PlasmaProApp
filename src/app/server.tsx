import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, type TextInputProps } from 'react-native';
import { NoAccess } from '@/components/roles/Guard';
import { AdminAccounts } from '@/components/server/AdminAccounts';
import { ChangePassword } from '@/components/server/ChangePassword';
import { PatientLoginCode } from '@/components/server/PatientLoginCode';
import { DoctorCare } from '@/components/server/DoctorCare';
import { PatientCare } from '@/components/server/PatientCare';
import {
  Button,
  Card,
  Chip,
  Disclosure,
  Empty,
  Field,
  Header,
  InfoRow,
  Muted,
  Notice,
  Screen,
  Segmented,
  TextLink,
} from '@/components/base/ui';
import { useDraftLogoutWarning } from '@/components/server/ServerDrafts';
import { confirmDanger } from '@/lib/dialog';
import { parseBirthDate } from '@/lib/patient/patientIdentity';
import { serverClient, ServerError, type ServerPatient, type ServerWound } from '@/lib/server/serverApi';
import { todayIso, useStore } from '@/lib/store';
import { features } from '@/lib/variant';
import { space } from '@/theme';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** Ô chỉ nhập chữ không dấu. Trên Android, kiểu visible-password tắt gõ Telex: bộ gõ không đổi "bacsi1" thành "báci1". */
const plainText = (web: 'url' | 'email'): TextInputProps => ({
  autoCapitalize: 'none',
  autoCorrect: false,
  spellCheck: false,
  ...(Platform.OS === 'android'
    ? { keyboardType: 'visible-password' }
    : Platform.OS === 'ios'
      ? { keyboardType: web === 'url' ? 'url' : 'ascii-capable' }
      : { inputMode: web }),
});
const emptyForm = () => ({
  id: Crypto.randomUUID(),
  name: '',
  birthDate: '',
  sex: 'male' as 'male' | 'female',
  phone: '',
  wound: '',
});

/** Bản thử kết nối máy chủ: hồ sơ, phác đồ, phiên, báo cáo trên máy chủ. Không đụng dữ liệu hồ sơ lưu trên máy. */
export default function ServerScreen() {
  const { me, server, openServer, logout: leave } = useStore();
  const logoutWarning = useDraftLogoutWarning();
  const [session, setSession] = useState(serverClient.current);
  const [address, setAddress] = useState(session?.url ?? process.env.EXPO_PUBLIC_API_URL ?? '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  // Người mới được cấp tài khoản: nhập mã và tự đặt mật khẩu thay cho đăng nhập.
  const [activating, setActivating] = useState(false);
  const [code, setCode] = useState('');
  const [repeat, setRepeat] = useState('');
  const [patients, setPatients] = useState<ServerPatient[] | null>(null);
  const [wounds, setWounds] = useState<Record<string, ServerWound[]>>({});
  const [form, setForm] = useState(emptyForm);
  const [phoneUsed, setPhoneUsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setDone('');
    try {
      await work();
    } catch (e) {
      setError(message(e));
    }
    setSession(serverClient.current());
    setBusy(false);
  }, []);
  // Bệnh nhân không cần danh sách: phần của họ tự tải trong PatientCare.
  const list = useCallback(async () => {
    setWounds({});
    setPatients(serverClient.current()?.user.role === 'patient' ? null : await serverClient.patients());
  }, []);
  const load = useCallback(() => run(list), [run, list]);
  // Mở lại màn khi còn phiên thì tải lại danh sách.
  useFocusEffect(
    useCallback(() => {
      if (serverClient.current()) void load();
    }, [load]),
  );

  if (!features.demoData || me?.role === 'admin') return <NoAccess />;

  const ready =
    !!address.trim() &&
    !!username.trim() &&
    (activating ? /^\d{6}$/.test(code.trim()) && password.length >= 8 && password === repeat : !!password);
  const login = () =>
    run(async () => {
      if (activating) await serverClient.activate(address, username, code, password);
      else await serverClient.login(address, username, password);
      setPassword('');
      setRepeat('');
      setCode('');
      setActivating(false);
      // Đăng nhập lại khi các màn chính đang mở hồ sơ máy chủ: đổi sang hồ sơ của tài khoản vừa đăng nhập.
      if (server && serverClient.current()?.user.role !== 'admin') await openServer();
      await list();
    });
  const open = () =>
    run(async () => {
      await openServer();
      router.replace(serverClient.current()?.user.role === 'patient' ? '/patient' : '/doctor');
    });
  const logout = () =>
    run(async () => {
      if (server) {
        leave();
        router.replace('/');
        return;
      }
      await serverClient.logout();
      setPatients(null);
    });
  const create = () => {
    const birth = parseBirthDate(form.birthDate, todayIso());
    if (!form.name.trim() || !form.phone.trim() || !birth.value)
      return setError(birth.error ?? 'Nhập họ tên và số điện thoại.');
    return run(async () => {
      try {
        // Giữ nguyên id khi thử lại, để máy chủ không tạo hai hồ sơ.
        const saved = await serverClient.createPatient({
          id: form.id,
          name: form.name,
          birthDate: birth.value!,
          sex: form.sex,
          phone: form.phone,
          woundLocation: form.wound.trim() || undefined,
          allowPhoneDuplicate: phoneUsed || undefined,
        });
        setForm(emptyForm());
        setPhoneUsed(false);
        setPatients(await serverClient.patients());
        setDone(`Đã tạo hồ sơ ${saved.code} trên máy chủ.`);
      } catch (e) {
        if (e instanceof ServerError && e.code === 'duplicate_phone') setPhoneUsed(true);
        throw e;
      }
    });
  };

  return (
    <Screen
      header={<Header back title="Máy chủ" subtitle="Bản thử" />}
      footer={
        session ? undefined : (
          <Button
            label={busy ? 'Đang đăng nhập' : activating ? 'Đặt mật khẩu và đăng nhập' : 'Đăng nhập'}
            icon="log-in-outline"
            disabled={busy || !ready}
            onPress={login}
          />
        )
      }
    >
      <Notice tone="blue" icon="information-circle-outline">
        Chỉ nhập dữ liệu mô phỏng. Hồ sơ ở đây nằm trên máy chủ, tách khỏi hồ sơ trên điện thoại này.
      </Notice>
      {error ? <Notice tone="red">{error}</Notice> : null}
      {done ? (
        <Notice tone="green" icon="checkmark-circle-outline">
          {done}
        </Notice>
      ) : null}
      {!session ? (
        <Card flat style={{ gap: space.m }}>
          <Field
            label="Địa chỉ máy chủ"
            value={address}
            onChangeText={setAddress}
            {...plainText('url')}
            placeholder="http://192.168.1.10:3000"
          />
          <Field label="Tên đăng nhập" value={username} onChangeText={setUsername} {...plainText('email')} />
          {activating && (
            <Field
              label="Mã kích hoạt"
              hint="6 chữ số"
              value={code}
              onChangeText={setCode}
              inputMode="numeric"
              maxLength={6}
            />
          )}
          <Field
            label={activating ? 'Mật khẩu mới' : 'Mật khẩu'}
            hint={activating ? 'Ít nhất 8 ký tự' : undefined}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          {activating && (
            <Field
              label="Nhập lại mật khẩu"
              value={repeat}
              onChangeText={setRepeat}
              secureTextEntry
              error={repeat && repeat !== password ? 'Chưa giống mật khẩu mới.' : null}
            />
          )}
          <TextLink
            label={activating ? 'Quay lại đăng nhập' : 'Tôi có mã kích hoạt'}
            onPress={() => {
              setActivating(!activating);
              setPassword('');
              setRepeat('');
              setCode('');
              setError('');
            }}
          />
          {!activating && (
            <Muted>
              Quên mật khẩu: bác sĩ xin mã từ quản trị viên, bệnh nhân xin mã từ bác sĩ phụ trách, rồi chọn “Tôi có mã
              kích hoạt”.
            </Muted>
          )}
        </Card>
      ) : (
        <>
          <Card style={{ gap: space.s }}>
            <InfoRow label="Tài khoản" value={session.user.name} />
            <InfoRow label="Máy chủ" value={session.url} stack />
            {session.user.role !== 'admin' && !server && (
              <Button label="Mở hồ sơ trên máy chủ" icon="folder-open-outline" disabled={busy} onPress={open} />
            )}
            {session.user.role !== 'patient' && (
              <Button label="Tải lại danh sách" variant="secondary" icon="refresh" disabled={busy} onPress={load} />
            )}
          </Card>
          <ChangePassword key={session.user.id} busy={busy} run={run} />
          {session.user.role === 'patient' && (
            <PatientCare url={session.url} username={session.user.username} busy={busy} run={run} />
          )}
          {session.user.role === 'doctor' && (
            <Card style={{ gap: space.m }}>
              <Disclosure title="Thêm hồ sơ thử" icon="person-add-outline">
                <Field label="Họ tên" value={form.name} onChangeText={(name) => setForm({ ...form, name })} />
                <Field
                  label="Ngày sinh"
                  hint="dd/mm/yyyy"
                  value={form.birthDate}
                  onChangeText={(birthDate) => setForm({ ...form, birthDate })}
                  inputMode="numeric"
                />
                <Segmented
                  value={form.sex}
                  options={[
                    { value: 'male', label: 'Nam' },
                    { value: 'female', label: 'Nữ' },
                  ]}
                  onChange={(sex) => setForm({ ...form, sex })}
                />
                <Field
                  label="Số điện thoại"
                  value={form.phone}
                  onChangeText={(phone) => {
                    setForm({ ...form, phone });
                    setPhoneUsed(false);
                  }}
                  inputMode="tel"
                />
                <Field
                  label="Vị trí vết thương"
                  optional
                  value={form.wound}
                  onChangeText={(wound) => setForm({ ...form, wound })}
                />
                <Button label={phoneUsed ? 'Vẫn tạo hồ sơ' : 'Tạo hồ sơ'} icon="add" disabled={busy} onPress={create} />
              </Disclosure>
            </Card>
          )}
          {session.user.role === 'admin' && (
            <AdminAccounts
              userId={session.user.id}
              username={session.user.username}
              busy={busy}
              run={run}
              plainText={plainText('email')}
            />
          )}
          {patients && !patients.length ? <Empty text="Máy chủ chưa có hồ sơ." /> : null}
          {patients?.map((p) => (
            <Card key={p.id} style={{ gap: space.s }} testID={`ho-so-may-chu-${p.code}`}>
              <InfoRow label={p.code} value={p.name ?? 'Hồ sơ theo mã'} />
              {p.archivedAt ? (
                <Chip label="Đã lưu trữ" tone="gray" />
              ) : p.canEdit === false ? (
                <Chip label="Chỉ xem" tone="gray" />
              ) : null}
              {session.user.role === 'admin' ? null : wounds[p.id] ? (
                wounds[p.id].length ? (
                  wounds[p.id].map((w) => <InfoRow key={w.id} label={w.code} value={w.location} />)
                ) : (
                  <Muted>Chưa có vết thương.</Muted>
                )
              ) : (
                <Button
                  label="Xem vết thương"
                  variant="ghost"
                  disabled={busy}
                  onPress={() =>
                    run(async () => {
                      const full = await serverClient.patient(p.id);
                      setWounds((all) => ({ ...all, [p.id]: full.wounds }));
                    })
                  }
                />
              )}
              {session.user.role === 'doctor' && p.canEdit !== false && !p.archivedAt && (
                <PatientLoginCode patientId={p.id} />
              )}
              {session.user.role === 'doctor' && (
                <DoctorCare
                  patientId={p.id}
                  canEdit={p.canEdit !== false && !p.archivedAt}
                  busy={busy}
                  run={run}
                  loadWounds={async () => (await serverClient.patient(p.id)).wounds}
                />
              )}
            </Card>
          ))}
          <Button
            label="Đăng xuất máy chủ"
            variant="danger"
            icon="log-out-outline"
            disabled={busy}
            onPress={() => {
              if (!logoutWarning) return logout();
              confirmDanger(
                'Đăng xuất máy chủ?',
                `${logoutWarning} Hồ sơ vẫn ở trên máy chủ.`,
                logout,
                'Đăng xuất máy chủ',
              );
            }}
          />
        </>
      )}
    </Screen>
  );
}
