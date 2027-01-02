import JSZip from 'jszip';
import type { AppData, WoundImage } from '../types';
import { canExportResearch, researchAllowed, researchSourceValid } from '../images/imageLabel.ts';
import { framingProblem } from '../capture/protocol.ts';
import { captureDevice } from './datasetPackage.ts';
import { angleName } from '../images/photoShape.ts';
import { colorMetadata, imageSize } from './research.ts';
import { STAMP_SRGB } from '../capture/stampColor.ts';

function hasChart(im: WoundImage) {
  const c = im.capture,
    f = c?.framing;
  if (!c || !f || c.referenceOnly || c.imageSource !== 'live_camera' || framingProblem(f, c.width, c.height))
    return false;
  // Bộ cũ có thể chỉ lưu góc tem. Có thể lấy mẫu lại từ ảnh chưa chỉnh màu.
  if (f.readings === undefined) return true;
  return (
    f.readings.length === f.stamps.length &&
    f.readings.every(
      (r, i) =>
        r.centers.length === 9 &&
        r.samples.length === 9 &&
        r.centers.every((p) => p.length === 2 && p.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) &&
        r.samples.every((p) => p.length === 3 && p.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)) &&
        r.corners.length === 4 &&
        r.corners.every(([x, y]) => f.stamps[i].some(([u, v]) => x === u && y === v)),
    )
  );
}

interface ColorSet {
  id: string;
  subject: string;
  images: WoundImage[];
  /** confirmed: có phiếu chính thức đang hiệu lực. none: bộ chỉ có ảnh. */
  assessment: 'confirmed' | 'none';
  /** Ảnh chụp từng phần hoặc hai mặt: bác sĩ đã xác nhận phủ đủ vết chưa. null khi ảnh thấy trọn vết. */
  coverage: 'full' | 'partial' | 'not_confirmed' | null;
}

/** Tập màu không dùng nhãn lâm sàng. Mỗi bộ được lấy trọn vẹn theo thứ tự chụp. */
export function colorSets(data: AppData, actorId: string) {
  const result: ColorSet[] = [];
  if (!canExportResearch(data.accounts.find((a) => a.id === actorId))) return result;
  const byId = new Map(data.images.map((im) => [im.id, im]));
  for (const set of data.captureSets ?? []) {
    const patient = data.patients.find((p) => p.id === set.patientId);
    const rep = byId.get(set.representativeImageId);
    if (
      !patient ||
      !researchAllowed(patient) ||
      !patient.researchCode ||
      set.status !== 'complete' ||
      set.replacedBy ||
      set.imageIds.length !== 5 ||
      !rep ||
      rep.captureSetId !== set.id ||
      !researchSourceValid(data, rep)
    )
      continue;
    const images = set.imageIds.map((id) => byId.get(id)).filter((im): im is WoundImage => !!im);
    if (
      images.length !== 5 ||
      !images.every(
        (im, i) =>
          im.setSeq === i + 1 &&
          im.setRole === (im.id === rep.id ? 'representative' : 'supporting') &&
          im.source === 'doctor' &&
          im.uri &&
          im.demoAsset == null &&
          im.researchUri !== 'demo' &&
          !im.replacedBy &&
          !im.retakeRequested &&
          im.status !== 'excluded' &&
          im.label?.quality !== 'fail' &&
          hasChart(im) &&
          im.capture?.framing?.whole === rep.capture?.framing?.whole,
      )
    )
      continue;
    const { by, status } = set.coverageReview ?? {};
    result.push({
      id: set.id,
      subject: patient.researchCode,
      images,
      assessment: set.assessmentId ? 'confirmed' : 'none',
      coverage: rep.capture?.framing?.whole === false ? (status ?? (by ? 'full' : 'not_confirmed')) : null,
    });
  }
  return result;
}

export async function colorArchive(
  data: AppData,
  actorId: string,
  ids: string[],
  png: (image: WoundImage) => Promise<Uint8Array>,
) {
  const allowed = new Map(colorSets(data, actorId).map((s) => [s.id, s]));
  if (!ids.length || new Set(ids).size !== ids.length || ids.some((id) => !allowed.has(id)))
    throw Error('Kiểm tra quyền xuất, đồng ý nghiên cứu và dữ liệu của cả 5 ảnh.');
  const zip = new JSZip();
  const manifest = [];
  for (const [index, id] of ids.entries()) {
    const set = allowed.get(id)!;
    for (const im of set.images) {
      const c = im.capture!,
        frame = c.framing!;
      const stem = 'set_' + String(index + 1).padStart(4, '0') + '/0' + im.setSeq;
      const bytes = await png(im);
      const size = imageSize(bytes);
      if (bytes[0] !== 137 || size?.width !== c.width || size.height !== c.height)
        throw Error('Ảnh không khớp kích thước lưu tọa độ tem. Đã dừng xuất tại ' + stem);
      const row = {
        subject_code: set.subject,
        capture_set_id: id,
        image_id: im.id,
        set_seq: im.setSeq,
        shot_view: angleName(im) ?? null,
        image_role: im.setRole,
        assessment_status: set.assessment,
        coverage_status: set.coverage,
        filename: stem + '.png',
        metadata: stem + '.json',
      };
      manifest.push(row);
      zip.file(row.filename, bytes);
      zip.file(
        row.metadata,
        JSON.stringify(
          {
            ...row,
            image_width: size.width,
            image_height: size.height,
            device: captureDevice(im),
            capture_mode: frame.mode,
            stamp_count: frame.stamps.length,
            stamp_corners: frame.stamps,
            stamp_size_mm: 15,
            coordinates: 'saved_image_normalized',
            reference_srgb_hex: STAMP_SRGB,
            needs_resampling: !frame.readings,
            color_calibration: colorMetadata(frame),
            legacy_samples_rgb8:
              !frame.readings && frame.color?.status === 'estimated' ? frame.color.samples : undefined,
          },
          null,
          2,
        ),
      );
    }
  }
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file(
    'README.txt',
    [
      'Mỗi bộ có 5 ảnh PNG chưa hiệu chỉnh màu theo thứ tự chụp. Ghép ảnh với JSON cùng tên qua manifest.json.',
      'shot_view là góc chụp. Từ 26/12/2026 ảnh chính diện là ảnh 3, bộ cũ là ảnh 1; dùng shot_view, không suy từ số thứ tự.',
      'Tọa độ trên ảnh lưu, gốc trên trái. x_px = x × image_width, y_px = y × image_height.',
      'color_calibration.readings lưu dữ liệu từng tem 15 mm. centers và samples_rgb8 theo thứ tự A1..C3 như reference_srgb_hex.',
      'automatic là tự dò, assisted là dò lại vùng chọn. crop_px = [x,y,rộng,cao]. quality_flag=true là mẫu có vấn đề.',
      'needs_resampling=true khi bộ cũ thiếu dữ liệu từng ô. Dùng stamp_corners để đọc lại trên PNG.',
      'assessment_status: confirmed là bộ đã có phiếu đánh giá, none là bộ chỉ có ảnh. coverage_status: not_confirmed là bác sĩ chưa xác nhận ảnh phủ đủ vết; trống khi mỗi ảnh thấy trọn vết.',
      'device là dòng máy và hệ điều hành lúc chụp, không có mã máy. dataset-info.json ghi phiên bản. SHA256SUMS.txt là mã kiểm tra từng tệp.',
      'Nếu status=unavailable, kiểm tra reason trước khi dùng. Ma trận ước tính chưa được kiểm chứng.',
    ].join('\n'),
  );
  return zip;
}
