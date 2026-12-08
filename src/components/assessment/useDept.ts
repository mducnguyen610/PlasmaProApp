import { canEditTemplates, canUseTemplates } from '@/lib/deptTemplate';
import { useStore } from '@/lib/store';

/** 08/12/2026: khoa của bác sĩ đang đăng nhập, danh mục, mẫu của khoa và hai quyền (dùng mẫu, sửa mẫu). */
export function useDept() {
  const { data, me } = useStore();
  const code = me?.departmentCode ?? '';
  const dept = (data.departments ?? []).find((x) => x.code === code);
  return {
    code,
    name: dept?.name ?? (code || ''),
    catalog: (data.deptCriteria ?? []).filter((c) => c.departmentCode === code),
    templates: (data.deptTemplates ?? []).filter((t) => t.departmentCode === code),
    canUse: !!code && canUseTemplates(me, code),
    canEdit: !!code && canEditTemplates(me, code),
  };
}
