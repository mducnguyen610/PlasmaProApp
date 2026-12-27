import * as admin from './adminHelp';
import { COLLECT_DROPPED, COLLECT_GROUP, COLLECT_LESSONS, COLLECT_PATCH } from './collectHelp';
import * as doctor from './doctorHelp';
import { ISSUES } from './errorCatalog';
import type { HelpBook } from './helpBook';
import * as patient from './patientHelp';
import type { Role } from './types';
import { features } from './variant';

/** Tên bài. Màn dùng chung cho nhiều vai trò truyền một tên; mỗi vai trò có nội dung riêng, không có bài thì không hiện nút trợ giúp. */
export type HelpTopic = doctor.Topic | patient.PatientTopic | admin.AdminTopic;

const fullBook: HelpBook = {
  lessons: doctor.lessons,
  groups: doctor.groups,
  issues: doctor.doctorIssues,
  related: doctor.related,
};
/** Bản thu thập bỏ bài về thiết bị, phác đồ; thêm bài về đồng ý và xuất dữ liệu. */
const collectBook: HelpBook = {
  ...fullBook,
  lessons: {
    ...Object.fromEntries(
      Object.entries(doctor.lessons)
        .filter(([id]) => !COLLECT_DROPPED.includes(id))
        .map(([id, lesson]) => [id, { ...lesson, ...COLLECT_PATCH[id] }]),
    ),
    ...COLLECT_LESSONS,
  },
  groups: [
    doctor.groups[0],
    doctor.groups[1],
    COLLECT_GROUP,
    ...doctor.groups.slice(2).filter((g) => !g[2].some((id) => COLLECT_DROPPED.includes(id))),
  ],
};

const books: Record<Role, HelpBook> = {
  doctor: features.plan ? fullBook : collectBook,
  patient: {
    lessons: patient.lessons,
    groups: patient.groups,
    related: patient.related,
    issues: ISSUES.filter((x) => x.who !== 'doctor'),
  },
  // Quản trị không chụp ảnh vết thương: chỉ giữ sự cố về bộ nhớ và lưu trữ.
  admin: {
    lessons: admin.lessons,
    groups: admin.groups,
    related: admin.related,
    issues: ISSUES.filter((x) => x.code === 'storage_low'),
  },
};

export const helpBook = (role: Role) => books[role];
export const hasHelp = (role: Role | undefined, topic: HelpTopic) => !!role && topic in books[role].lessons;
