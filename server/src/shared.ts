/**
 * Quy tắc và hàm xuất dữ liệu dùng chung với ứng dụng, nạp thẳng từ src/lib của kho mã để hai bên không có hai bản quy tắc.
 * Node bỏ kiểu của tệp .ts khi nạp nên không cần biên dịch. Các tệp này nằm ngoài rootDir của server, vì vậy khai kiểu ở đây.
 */
export type Row = Record<string, any>;
export interface FileFacts { width: number; height: number; rotated: boolean; sha256: string }
interface ImageInput { width: number; height: number; capturedAt?: string | null; capture?: object | null; marks?: object | null }

interface RecordRules {
  imageProblem(meta: ImageInput, file: FileFacts, now: number): string | null;
  captureSetProblem(set: { capturedAt: string; images: ImageInput[] }, files: FileFacts[], now: number): string | null;
  marksProblem(marks: unknown): string | null;
  woundCodesProblem(wound: { locationCode?: unknown; cause?: { group: string; subtype?: string | null } }): string | null;
  evaluationProblem(input: Row, ctx: { now: number; partial?: boolean }): string | null;
}
interface ClinicalQuestions {
  QUESTION_VERSION: number;
  ALL_QUESTIONS: Record<string, { id: string }[]>;
  questionsFor(kind: string, ctx: { cause?: { group: string } | null; session?: { status: string }; hasEarlier?: boolean }): { id: string }[];
  planQuestions(wound: { locationCode?: unknown }): { id: string }[];
  problemsOf(list: { id: string }[], answers: object, today: string): Record<string, string>;
  cleanAnswers(list: { id: string }[], answers: object): object;
}
interface Research {
  imageSize(bytes: Uint8Array): { width: number; height: number } | null;
}
interface ServerWorkspace { toAppData(state: { user: Row; records: Row[] }, empty: Row): Row }

// Từ dist/src lên ba cấp là thư mục chứa src/ của ứng dụng: gốc kho mã khi chạy tại chỗ, "/" trong Docker (docker-compose.yml gắn ../src vào /src).
const load = <T>(file: string) => import(new URL(`../../../src/lib/${file}`, import.meta.url).href) as Promise<T>;

export const rules = await load<RecordRules>('recordRules.ts');
export const questions = await load<ClinicalQuestions>('clinicalQuestions.ts');
export const { imageSize } = await load<Research>('research.ts');
export const { toAppData } = await load<ServerWorkspace>('serverWorkspace.ts');
export const { splitForPatient } = await load<{ splitForPatient(code: string): string }>('naming.ts');
