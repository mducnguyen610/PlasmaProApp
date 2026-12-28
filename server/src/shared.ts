/**
 * Quy tắc và hàm xuất dữ liệu dùng chung với ứng dụng, nạp thẳng từ src/lib của kho mã để hai bên không có hai bản quy tắc.
 * Node bỏ kiểu của tệp .ts khi nạp nên không cần biên dịch. Các tệp này nằm ngoài rootDir của server, vì vậy khai kiểu ở đây.
 */
import type JSZip from 'jszip';

export type Row = Record<string, any>;
export interface FileFacts { width: number; height: number; rotated: boolean; sha256: string }
interface ImageInput { width: number; height: number; capturedAt?: string | null; capture?: object | null; marks?: object | null }

interface RecordRules {
  imageProblem(meta: ImageInput, file: FileFacts, now: number): string | null;
  captureSetProblem(set: { capturedAt: string; images: ImageInput[] }, files: FileFacts[], now: number): string | null;
  marksProblem(marks: unknown): string | null;
  woundCodesProblem(wound: { locationCode?: unknown; cause?: { group: string; subtype?: string | null } }): string | null;
  evaluationProblem(input: Row, ctx: { now: number; partial?: boolean }): string | null;
  timeProblem(at: string | null | undefined, now: number, what: string): string | null;
  sessionProblem(session: { startedAt: string; endedAt?: string | null; durationSec: number; status: string }, now: number): string | null;
}
interface PlanRules {
  planProblem(plan: Row, model: string | undefined): string | null;
}
interface PlanChecks {
  /** plans mang tên trường của ứng dụng: protocolId, checks, checksFrom. */
  reusableChecks(next: Row, plans: Row[], protocolId: string | undefined, wound: { locationCode?: unknown }, today: string): { version: number } | null;
}
interface PlanVersion {
  planPhotoCandidates(images: Row[], woundId: string, today: string): Row[];
}
interface ClinicalQuestions {
  QUESTION_VERSION: number;
  questionsFor(kind: string, ctx: { cause?: { group: string } | null; session?: { status: string }; hasEarlier?: boolean }): { id: string }[];
  planQuestions(wound: { locationCode?: unknown }): { id: string }[];
  problemsOf(list: { id: string }[], answers: object, today: string): Record<string, string>;
  cleanAnswers(list: { id: string }[], answers: object): object;
}
interface Research {
  imageSize(bytes: Uint8Array): { width: number; height: number } | null;
}
/** DatasetItem trong src/lib/server/serverPackage.ts. */
export interface DatasetItem { imageId: string; seq: number; subject: string; bytes: Uint8Array; ext: string; width: number; height: number; label: Row }
interface ServerPackage {
  writeServerPackage(zip: JSZip, data: Row, items: DatasetItem[], options: { sha256(bytes: Uint8Array): Promise<string>; created: string }): Promise<void>;
}
interface ServerWorkspace { toAppData(state: { user: Row; records: Row[] }, empty: Row): Row }

// Từ dist/src lên ba cấp là thư mục chứa src/ của ứng dụng: gốc kho mã khi chạy tại chỗ, "/" trong Docker (docker-compose.yml gắn ../src vào /src).
const load = <T>(file: string) => import(new URL(`../../../src/lib/${file}`, import.meta.url).href) as Promise<T>;

export const rules = await load<RecordRules>('assessment/recordRules.ts');
export const { planProblem } = await load<PlanRules>('plan/planRules.ts');
export const { reusableChecks } = await load<PlanChecks>('plan/planChecks.ts');
export const { planPhotoCandidates } = await load<PlanVersion>('plan/planVersion.ts');
export const questions = await load<ClinicalQuestions>('assessment/clinicalQuestions.ts');
export const { imageSize } = await load<Research>('research/research.ts');
export const { toAppData } = await load<ServerWorkspace>('server/serverWorkspace.ts');
export const { writeServerPackage } = await load<ServerPackage>('server/serverPackage.ts');
