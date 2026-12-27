/** Mọi tệp chữ của gói nghiên cứu, trừ dataset-info.json và SHA256SUMS.txt (sealPackage). Ứng dụng và máy chủ cùng dùng. */
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { dataPackage } from './dataDictionary.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { DATASET_CODES, type DatasetMode } from './datasetNames.ts';
import type { raterCodes } from './datasetPackage';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { researchCaptureMetadata, researchCsv, researchLabels, TISSUE_CODES, type FileNames } from './research.ts';
// @ts-ignore TS5097: đuôi .ts để chạy kiểm thử bằng node
import { researchTables } from './researchTables.ts';
import type { AppData, WoundImage } from './types';

export interface PackageOptions {
  /** Trống: gói máy chủ, tên tệp lấy từ names. */
  mode?: DatasetMode;
  names?: FileNames;
  /** Kích thước đọc từ chính tệp ảnh trong gói, để tọa độ 0..1 khớp điểm ảnh. */
  sizes: ReadonlyMap<string, { width: number; height: number }>;
  raters: Awaited<ReturnType<typeof raterCodes>>;
  /** Trường thêm vào labels.json theo mã ảnh. */
  extra?: ReadonlyMap<string, object>;
  created: string;
}

export function packageFiles(data: AppData, images: WoundImage[], { mode, names, sizes, raters, extra, created }: PackageOptions): Record<string, string> {
  const labels = researchLabels(data, images, mode, names).map((l) => {
    const size = sizes.get(l.image_id);
    return { ...extra?.get(l.image_id), ...l, ...(size ? { image_width: size.width, image_height: size.height } : {}), raters: raters.get(l.image_id) ?? null };
  });
  const json = (v: unknown) => JSON.stringify(v, null, 2);
  return {
    'labels.csv': researchCsv(data, images, mode, names),
    'labels.json': json(labels),
    ...researchTables(data, images),
    'assessment-codes.json': json({ version: 2, rules: DATASET_CODES }),
    'tissue-codes.json': json(TISSUE_CODES),
    'capture-quality.json': json(researchCaptureMetadata(images)),
    'datapackage.json': json(dataPackage(labels, created)),
    'README.txt': readme(mode, created),
  };
}

const readme = (mode: DatasetMode | undefined, created: string) => [
  'Bộ dữ liệu ảnh vết thương đã được bác sĩ gán nhãn và xác nhận (loại ảnh, viền vết, 5 tính chất, mức tin cậy, chất lượng Đạt).',
  'Chỉ gồm ảnh đã xác nhận nhãn, chất lượng Đạt, không đánh dấu Không sử dụng, và người bệnh đồng ý dùng dữ liệu.',
  'Không có họ tên, điện thoại, năm sinh, ngày chụp, mã hồ sơ lâm sàng, mã máy, mã tài khoản hay ghi chú tự do.',
  '',
  'BẮT ĐẦU TỪ ĐÂU',
  'datapackage.json: tên, đơn vị, mã và giới hạn của từng cột, theo chuẩn Data Package (https://datapackage.org).',
  'labels.csv: mỗi dòng một ảnh. labels.json: cùng các ảnh đó, thêm viền, vùng mô, tem, dự đoán AI gốc.',
  'patients.csv, wounds.csv, plans.csv, sessions.csv: nối với labels.csv bằng subject_code và wound_code.',
  'reports.csv: báo cáo triệu chứng, sự cố máy do người bệnh gửi, nối bằng subject_code. Không có dòng nghĩa là không có báo cáo được gửi, không chứng minh là không có biến cố.',
  'dataset-info.json: phiên bản cấu trúc gói, ảnh không vào gói và lý do. Người chưa đồng ý chỉ được đếm số ảnh.',
  'SHA256SUMS.txt: mã kiểm tra từng tệp. Giải nén rồi chạy sha256sum -c SHA256SUMS.txt.',
  '',
  'TỆP ẢNH',
  ...(mode ? [
    mode === 'all' ? 'filename trỏ tới original/. Các bản trong area/ và assessment/ dùng cùng điểm ảnh, không tính thành mẫu mới.' : 'filename trỏ tới images/.',
    'Ảnh PNG là bản vẽ lại đã bỏ siêu dữ liệu.',
    'filenames trong labels.json có ba tên logic, null khi thiếu dữ liệu. Tên quá dài dùng hậu tố _assessment.',
  ] : [
    'filename trỏ tới images/. Tệp giữ nguyên điểm ảnh của ảnh gốc, chỉ bỏ siêu dữ liệu. JPEG có thẻ hướng xoay thì tọa độ tính theo image_width, image_height: rộng và cao của tệp ngược với hai số này thì xoay ảnh trước.',
    'image_id và seq là số thứ tự ảnh trong bộ, giữ nguyên giữa các lần xuất. Người rút đồng ý thì ảnh và dòng của họ không còn ở lần xuất sau.',
    'Nhãn lấy đúng phiên bản lúc đóng băng bộ. Số đo, vùng mô, phiếu và các bảng còn lại lấy tại thời điểm xuất.',
  ]),
  'Mọi tọa độ là 0..1 theo ảnh: x_px = x * image_width, y_px = y * image_height.',
  'split chia train, val, test theo người bệnh.',
  '',
  'CÁCH ĐỌC Ô TRỐNG',
  'Trống hoặc null là chưa ghi, không phải 0. unable là bác sĩ đã xem nhưng không đánh giá được. Nhiều lựa chọn nối bằng dấu |.',
  'Cột _day là số ngày so với ngày bắt đầu theo dõi vết.',
  'assessment-codes.json: mã là chỉ số mảng từ 0, bỏ chuỗi rỗng. Có/Không: 0 = không, 1 = có. Nhiều lựa chọn nối bằng dấu -. Mã phân loại không phải điểm lâm sàng.',
  'assessment_codes.results: xem status và source để phân biệt chưa nhập, không áp dụng, ước lượng và số đo.',
  '',
  'GIỚI HẠN KHI DÙNG',
  'Diện tích chuẩn là area_reference_cm2 (area_cm2 trong labels.csv). Cách đo ở area_reference_method. ar_estimate không độc lập với AR: không dùng làm đáp án khi đánh giá AI nếu chưa đối chiếu.',
  'automatic_area_cm2 và các số theo tem là ước tính chưa kiểm chứng. Ma trận hiệu chuẩn màu cũng chưa kiểm chứng; quality_flag = true khi mẫu màu có vấn đề.',
  'seconds_per_cm2 có thể dựa trên ước tính theo tem. energy_level không cùng thang liều giữa ba chế độ.',
  'Liều trong plans.csv là quyết định của bác sĩ, không phải liều tối ưu.',
  'source = simulated là phiên của máy giả lập. synthetic_demo là dữ liệu mô phỏng. Không dùng cả hai để huấn luyện.',
  'tissue_unknown: bác sĩ đã xem nhưng không xếp được loại mô. Vẽ vùng mô theo thứ tự, vùng sau đè vùng trước; holes là lỗ trừ khỏi polygon.',
  'raters: mã ẩn danh, cùng người có cùng mã ở mọi lần xuất.',
  '',
  `Xuất lúc: ${created}`,
].join('\n');
