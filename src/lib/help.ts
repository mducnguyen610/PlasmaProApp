import * as admin from './adminHelp';
import * as doctor from './doctorHelp';
import { ISSUES } from './errorCatalog';
import type { HelpBook } from './helpBook';
import * as patient from './patientHelp';
import type { Role } from './types';

/** Tên bài. Màn dùng chung cho nhiều vai trò truyền một tên; mỗi vai trò có nội dung riêng, không có bài thì không hiện nút trợ giúp. */
export type HelpTopic = doctor.Topic | patient.PatientTopic | admin.AdminTopic;

const books: Record<Role, HelpBook> = {
  doctor: { lessons: doctor.lessons, groups: doctor.groups, issues: doctor.doctorIssues, related: doctor.related },
  patient: { lessons: patient.lessons, groups: patient.groups, related: patient.related,
    issues: ISSUES.filter(x => x.who !== 'doctor') },
  // Quản trị không chụp ảnh vết thương: chỉ giữ sự cố về bộ nhớ và lưu trữ.
  admin: { lessons: admin.lessons, groups: admin.groups, related: admin.related,
    issues: ISSUES.filter(x => x.code === 'storage_low') },
};

export const helpBook = (role: Role) => books[role];
export const hasHelp = (role: Role | undefined, topic: HelpTopic) => !!role && topic in books[role].lessons;
