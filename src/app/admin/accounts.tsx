import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ActivityCard } from '@/components/base/ActivityHeading';
import { ActiveFilters, FilterSheet, type FilterDef } from '@/components/base/Filters';
import { NoAccess } from '@/components/roles/Guard';
import { SearchRow } from '@/components/base/SearchRow';
import { Sheet } from '@/components/base/Sheet';
import { TabActions } from '@/components/base/TabActions';
import { Text } from '@/components/base/Text';
import {
  boxText,
  Bullets,
  Button,
  Chip,
  Choices,
  Empty,
  Header,
  LookupRow,
  Muted,
  Notice,
  Screen,
  SearchField,
  Section,
  Segmented,
  TextLink,
} from '@/components/base/ui';
import {
  ACCOUNT_STATUS,
  accountDisplayName,
  accountStatus,
  filterAccounts,
  ROLE_LABEL,
  ROLE_PERMISSIONS,
  type AccountStatus,
} from '@/lib/roles/adminView';
import { confirm } from '@/lib/dialog';
import { useStore } from '@/lib/store';
import type { Account, Role } from '@/lib/types';
import { C, numeric, space, T } from '@/theme';

type Part = 'accounts' | 'assign';
const ROLES = ['doctor', 'patient', 'admin'] as const;

/** Mỗi lần Trang chủ dẫn tới (chờ duyệt, chờ phân công) là một lượt mới, nên bộ lọc cũ không che mất việc vừa chọn. */
export default function AdminAccounts() {
  const { loc, request } = useLocalSearchParams<{ loc?: string; request?: string }>();
  const { me } = useStore();
  if (me?.role !== 'admin') return <NoAccess />;
  return <Accounts key={request ?? loc} loc={loc} />;
}

/**
 * Tài khoản và phân công bác sĩ (Q01), cùng ô tìm, bộ lọc, nhóm và dòng tra cứu với danh sách bên bác sĩ.
 * Thao tác trên tài khoản nằm ở màn chi tiết /admin-account/[id]; quyền và quy tắc giữ nguyên.
 */
function Accounts({ loc }: { loc?: string }) {
  const { data, updatePatient } = useStore();
  const [part, setPart] = useState<Part>(loc === 'assign' ? 'assign' : 'accounts');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<AccountStatus | 'all'>(loc === 'pending' ? 'pending' : 'all');
  const [role, setRole] = useState<Role | 'all'>('all');
  const [sheet, setSheet] = useState(false);
  const [rights, setRights] = useState(false);
  const [codeQuery, setCodeQuery] = useState('');
  // UX-04 (Đợt 8): hồ sơ đang mở bảng chọn bác sĩ, và lần đổi vừa xong (để hoàn tác). Quyền và quy tắc phân công giữ nguyên.
  const [picking, setPicking] = useState<string | null>(null);
  const [lastChange, setLastChange] = useState<{ patientId: string; from: string; to: string } | null>(null);

  const doctors = data.accounts.filter((a) => a.role === 'doctor' && !a.locked && !a.pendingApproval);
  const nameOf = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? 'Chưa có bác sĩ';

  const reassign = (patientId: string, to: string) => {
    const p = data.patients.find((x) => x.id === patientId);
    if (!p || to === p.doctorId) return;
    const open = data.reports.filter((r) => r.patientId === p.id && !r.handled).length;
    const active = data.plans.some((x) => x.patientId === p.id && x.status === 'active' && x.confirmed);
    const facts = [open ? `${open} báo cáo chưa xử lý` : '', active ? 'phác đồ đang áp dụng' : '']
      .filter(Boolean)
      .join(' và ');
    confirm(
      `Đổi bác sĩ phụ trách ${p.code}?`,
      `Hiện tại: ${nameOf(p.doctorId)}\nChuyển sang: ${nameOf(to)}\n${facts ? `${p.code} có ${facts}. ` : ''}${nameOf(p.doctorId)} sẽ không còn thấy hồ sơ này.`,
      () => {
        updatePatient(p.id, { doctorId: to });
        setLastChange({ patientId: p.id, from: p.doctorId, to });
        setPicking(null);
      },
      'Đổi bác sĩ',
    );
  };

  const shown = filterAccounts(data, query, status, role);
  const count = (st: AccountStatus) => data.accounts.filter((a) => accountStatus(a) === st).length;
  const defs: FilterDef[] = [
    {
      key: 'status',
      label: 'Trạng thái',
      options: [
        { value: 'all', label: `Tất cả (${data.accounts.length})` },
        ...(['pending', 'active', 'locked'] as const).map((st) => ({
          value: st,
          short: ACCOUNT_STATUS[st].label,
          label: `${ACCOUNT_STATUS[st].label} (${count(st)})`,
        })),
      ],
    },
    {
      key: 'role',
      label: 'Vai trò',
      options: [{ value: 'all', label: 'Mọi vai trò' }, ...ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))],
    },
  ];
  const clear = () => {
    setStatus('all');
    setRole('all');
  };
  const groups: { title: string; list: Account[]; showRole?: boolean }[] = [
    { title: 'Chờ duyệt', list: shown.filter((a) => a.pendingApproval), showRole: true },
    ...ROLES.map((r) => ({ title: ROLE_LABEL[r], list: shown.filter((a) => a.role === r && !a.pendingApproval) })),
  ].filter((g) => g.list.length);
  const code = codeQuery.trim().toLowerCase();
  const patients = data.patients.filter((p) => !code || p.code.toLowerCase().includes(code));
  // Hồ sơ chưa có bác sĩ đứng đầu vì là việc cần làm.
  const owners = [...new Set(patients.map((p) => p.doctorId))].sort((a, b) => Number(!!a) - Number(!!b));

  return (
    <Screen
      rememberScroll={part}
      header={
        <Header
          title="Tài khoản"
          rightInline
          right={
            <TabActions
              topic={part === 'assign' ? 'assign' : 'accounts'}
              title="Tài khoản"
              label="Thao tác khác trong mục Tài khoản"
              testID="menu-tai-khoan"
              items={[
                {
                  label: 'Quyền của từng vai trò',
                  icon: 'key-outline',
                  testID: 'quyen-vai-tro',
                  onPress: () => setRights(true),
                },
              ]}
            />
          }
        />
      }
    >
      <Segmented<Part>
        value={part}
        onChange={setPart}
        options={[
          { value: 'accounts', label: 'Tài khoản' },
          { value: 'assign', label: 'Phân công' },
        ]}
      />

      {part === 'accounts' ? (
        <>
          <SearchRow
            label="Tìm tài khoản"
            placeholder="Tìm tên, mã"
            value={query}
            onChangeText={setQuery}
            filterLabel="Lọc tài khoản"
            filtered={status !== 'all' || role !== 'all'}
            onFilter={() => setSheet(true)}
          />
          <ActiveFilters defs={defs} values={{ status, role }} onClear={clear} />
          <FilterSheet
            visible={sheet}
            defs={defs}
            values={{ status, role }}
            onClose={() => setSheet(false)}
            onApply={(v) => {
              setStatus(v.status as AccountStatus | 'all');
              setRole(v.role as Role | 'all');
            }}
          />
          {!shown.length &&
            (query.trim() ? (
              <>
                <Empty icon="search" text="Không tìm thấy tài khoản phù hợp." />
                <Button
                  label="Xóa tìm kiếm và bộ lọc"
                  variant="secondary"
                  onPress={() => {
                    setQuery('');
                    clear();
                  }}
                />
              </>
            ) : (
              <>
                <Empty
                  icon="people-outline"
                  text={status === 'pending' ? 'Không có tài khoản chờ duyệt.' : 'Không có tài khoản theo bộ lọc này.'}
                />
                <Button label="Xem tất cả tài khoản" variant="secondary" onPress={clear} />
              </>
            ))}
          {groups.map((g) => (
            <Section
              key={g.title}
              title={g.title}
              right={<Text style={{ color: C.textSoft, fontSize: T.small }}>{g.list.length}</Text>}
            >
              <ActivityCard>
                {g.list.map((a) => {
                  const st = ACCOUNT_STATUS[accountStatus(a)];
                  const name = accountDisplayName(data, a);
                  return (
                    <LookupRow
                      key={a.id}
                      testID={`tai-khoan-${a.id}`}
                      accessibilityLabel={`${name}, ${ROLE_LABEL[a.role]}, ${st.label}. Mở chi tiết`}
                      onPress={() => router.push({ pathname: '/admin-account/[id]', params: { id: a.id } })}
                    >
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
                        <Text style={{ flexGrow: 1, flexShrink: 1, color: C.text, fontWeight: '700' }}>{name}</Text>
                        {accountStatus(a) !== 'active' && <Chip label={st.label} tone={st.tone} />}
                      </View>
                      <Muted>{[g.showRole && ROLE_LABEL[a.role], `@${a.username}`].filter(Boolean).join(' · ')}</Muted>
                    </LookupRow>
                  );
                })}
              </ActivityCard>
            </Section>
          ))}
        </>
      ) : (
        <>
          <SearchField
            label="Tìm hồ sơ theo mã"
            placeholder="Tìm mã"
            value={codeQuery}
            onChangeText={setCodeQuery}
            autoCapitalize="characters"
          />
          {!patients.length && (
            <Empty
              icon={code ? 'search' : 'people-outline'}
              text={code ? 'Không tìm thấy hồ sơ có mã này.' : 'Chưa có hồ sơ bệnh nhân.'}
            />
          )}
          {owners.map((docId) => {
            const group = patients.filter((p) => p.doctorId === docId);
            return (
              <Section
                key={docId || 'none'}
                title={nameOf(docId)}
                right={<Text style={{ color: C.textSoft, fontSize: T.small }}>{`${group.length} hồ sơ`}</Text>}
              >
                <ActivityCard>
                  {group.map((p) => {
                    const others = doctors.filter((d) => d.id !== p.doctorId);
                    const changed = lastChange?.patientId === p.id && lastChange.to === p.doctorId ? lastChange : null;
                    return (
                      <View
                        key={p.id}
                        testID={`phan-cong-${p.code}`}
                        style={{
                          gap: space.s,
                          paddingVertical: space.s,
                          borderBottomWidth: 1,
                          borderBottomColor: C.divider,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                          <Text style={[{ flex: 1, fontWeight: '700', color: C.text }, numeric]}>{p.code}</Text>
                          {others.length > 0 && (
                            <TextLink
                              label={picking === p.id ? 'Đóng' : p.doctorId ? 'Đổi bác sĩ' : 'Chọn bác sĩ'}
                              accessibilityLabel={`${picking === p.id ? 'Đóng danh sách bác sĩ của' : 'Đổi bác sĩ phụ trách'} ${p.code}`}
                              onPress={() => setPicking(picking === p.id ? null : p.id)}
                            />
                          )}
                        </View>
                        {picking === p.id && (
                          <Choices
                            value=""
                            onChange={(v) => reassign(p.id, v)}
                            options={others.map((d) => ({ value: d.id, label: d.name }))}
                          />
                        )}
                        {changed && (
                          <>
                            <Notice
                              tone="green"
                              icon="checkmark-circle-outline"
                            >{`Đã chuyển ${p.code} từ ${nameOf(changed.from)} sang ${nameOf(changed.to)}.`}</Notice>
                            <TextLink
                              label="Hoàn tác"
                              accessibilityLabel={`Hoàn tác, trả ${p.code} về ${nameOf(changed.from)}`}
                              onPress={() => {
                                updatePatient(p.id, { doctorId: changed.from });
                                setLastChange(null);
                              }}
                            />
                          </>
                        )}
                      </View>
                    );
                  })}
                </ActivityCard>
              </Section>
            );
          })}
        </>
      )}
      <Sheet
        centered
        visible={rights}
        title="Quyền của từng vai trò"
        onClose={() => setRights(false)}
        testID="bang-quyen"
      >
        {ROLES.map((r) => (
          <View key={r} style={{ gap: space.xs }}>
            <Text style={{ ...boxText.body, fontWeight: '600', color: C.text }}>{ROLE_LABEL[r]}</Text>
            <Bullets items={ROLE_PERMISSIONS[r]} />
          </View>
        ))}
        <Muted>Vai trò của tài khoản không đổi được trong ứng dụng.</Muted>
      </Sheet>
    </Screen>
  );
}
