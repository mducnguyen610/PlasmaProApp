/** Viết docs/tu-dien-du-lieu.md từ mã nguồn. Chạy: node scripts/cong-cu/tao-tu-dien.ts. Thêm --check để chỉ kiểm tệp đã mới chưa. */
import { readFileSync, writeFileSync } from 'node:fs';
import {
  currentCatalog,
  GROUP_TITLE,
  KIND_LABEL,
  onAssessmentForm,
  type CatalogCriterion,
} from '../../src/lib/assessment/criteriaCatalog.ts';
import { dataTables, LABEL_JSON, type Field } from '../../src/lib/research/dataDictionary.ts';
import { DATASET_CODES } from '../../src/lib/research/datasetNames.ts';

const FILE = new URL('../../docs/tu-dien-du-lieu.md', import.meta.url);
const TYPE = {
  string: 'chữ',
  number: 'số',
  integer: 'số nguyên',
  boolean: 'đúng/sai',
  object: 'đối tượng',
  array: 'mảng',
} as const;
const cell = (s: string) => s.replaceAll('|', '\\|');
const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => '---'), ...rows.map((r) => r.map(cell))].map((r) => `| ${r.join(' | ')} |`).join('\n');

function meaning(f: Omit<Field, 'name'>) {
  const c = f.constraints;
  const range =
    c?.minimum !== undefined && c.maximum !== undefined
      ? `Từ ${c.minimum} đến ${c.maximum}.`
      : c?.minimum !== undefined
        ? `Từ ${c.minimum}.`
        : '';
  return [
    `${f.title.replace(/\?$/, '')}.`,
    f.description,
    range,
    f.categories && f.categories.map((x) => `\`${x.value}\` ${x.label}`).join('; ') + '.',
    f.missingValues && '`unable`: không đánh giá được.',
  ]
    .filter(Boolean)
    .join(' ');
}
const fieldTable = (fields: Field[]) =>
  table(
    ['Cột', 'Kiểu', 'Đơn vị', 'Nghĩa'],
    fields.map((f) => [`\`${f.name}\``, TYPE[f.type], f.unit ?? '', meaning(f)]),
  );

function values(c: CatalogCriterion) {
  const rule = DATASET_CODES.find((r) => r.id === c.id);
  if (!rule) return c.unit ?? '';
  if (!Array.isArray(rule.values))
    return rule.values === 'boolean'
      ? '`0` Không; `1` Có'
      : [c.unit ?? rule.values, c.min !== undefined && c.max !== undefined ? `từ ${c.min} đến ${c.max}` : '']
          .filter(Boolean)
          .join(', ');
  return rule.values
    .flatMap((v, i) => {
      const o = c.options?.find((x) => x.code === v);
      const notes = [o?.hint?.replace(/\.$/, ''), o?.inactive ? 'đã ngừng dùng' : ''].filter(Boolean).join('; ');
      return v ? [`\`${i}\` ${o?.label ?? v}${notes ? ` (${notes})` : ''}`] : [];
    })
    .join('; ');
}

function build() {
  const catalog = currentCatalog({});
  const tables = dataTables();
  const csv = new Set(tables[0].fields.map((f) => f.name));
  return `# Từ điển dữ liệu

Tệp này sinh từ mã nguồn bằng \`node scripts/cong-cu/tao-tu-dien.ts\`, không sửa tay. Mỗi gói xuất có \`datapackage.json\` mang cùng nội dung ở dạng máy đọc được, theo Data Package và Table Schema của Frictionless (https://datapackage.org).

- Trống hoặc \`null\` là chưa ghi, không phải 0.
- Mốc thời gian là số ngày so với ngày bắt đầu theo dõi vết. Gói không có ngày thật.
- Tọa độ là 0..1 theo ảnh.
- Các bảng của cơ sở dữ liệu máy chủ: xem [server/README.md](../server/README.md).

${tables
  .map(
    (t) => `## ${t.path}: ${t.title}

${t.description}${t.primaryKey.length ? ` Khóa: ${t.primaryKey.map((k) => `\`${k}\``).join(', ')}.` : ''}

${fieldTable(t.fields)}`,
  )
  .join('\n\n')}

## labels.json: các trường ngoài labels.csv

${fieldTable(
  Object.entries(LABEL_JSON)
    .filter(([name]) => !csv.has(name))
    .map(([name, spec]) => ({ name, ...spec })),
)}

## Tiêu chí đánh giá trong assessment_codes

Danh mục ${catalog.label ?? ''} (phiên bản ${catalog.version}). Danh mục do nhóm phát triển đề xuất, chờ nhóm chuyên môn thống nhất. \`status\`: \`assessed\` đã đánh giá, \`no_sign\` không ghi nhận dấu hiệu, \`not_measured\` chưa đo, \`not_applicable\` không áp dụng, \`unable\` không đánh giá được, \`empty\` chưa nhập.

${table(
  ['Mã', 'Tiêu chí', 'Nhóm', 'Kiểu', 'Bắt buộc', 'Giá trị'],
  catalog.criteria
    .filter(onAssessmentForm)
    .map((c) => [
      `\`${DATASET_CODES.find((r) => r.id === c.id)?.code ?? 'không xuất'}\``,
      c.name,
      GROUP_TITLE[c.group],
      KIND_LABEL[c.kind],
      c.required ? 'Có' : '',
      values(c),
    ]),
)}
`;
}

const text = build();
if (!process.argv.includes('--check')) writeFileSync(FILE, text);
else if (readFileSync(FILE, 'utf8') !== text) {
  console.error('docs/tu-dien-du-lieu.md chưa khớp mã nguồn. Chạy: node scripts/cong-cu/tao-tu-dien.ts');
  process.exit(1);
}
