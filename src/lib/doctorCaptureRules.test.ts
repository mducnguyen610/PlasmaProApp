// Quy tắc của buồng chụp bác sĩ, mã ca BC01 đến BC08 (thao tác và giao diện: scripts/kiem-thu-14-muc-buong-chup.cjs).
import assert from 'node:assert/strict';
import { areaMethodText, isStampMethod, STAMP_AREA_LABEL, withAreaStatus } from './areaLabel.ts';
import { ALL_LESSONS, lessonsFor, missingLessons, readLessons } from './capture/lessons.ts';
import { shotWarnings, warningNotice, warningText } from './capture/shotWarnings.ts';
import { doctorWoundName, hasWoundLocation, woundIdentity } from './woundIdentity.ts';
import { cameraPrompt, scanArrow } from '../components/capture/cameraPrompt.ts';

const wound = (id: string, startDate?: string, extra = {}) => ({ id, patientId: 'P', location: 'Gót chân phải', startDate, ...extra });

// BC01-A: hai vết cùng tên, khác ngày bắt đầu.
{
  const wounds = [wound('PP-V-17', '2026-12-17'), wound('PP-V-18', '2026-12-18')];
  assert.equal(doctorWoundName(wounds[0], { wounds, images: [] }), 'Gót chân phải · Bắt đầu 17/12/2026', 'BC01-A');
  assert.equal(doctorWoundName(wounds[1], { wounds, images: [] }), 'Gót chân phải · Bắt đầu 18/12/2026', 'BC01-A');
  assert.deepEqual(woundIdentity(wounds[0], { wounds }).twins, [], 'BC01-A không cần đối chiếu thêm');
  assert.equal(doctorWoundName(wounds[0], { wounds: [wounds[0], { ...wounds[1], patientId: 'Q' }] }), 'Gót chân phải', 'Vết của bệnh nhân khác không làm trùng tên');
}
// BC01-B: cùng vị trí, cùng ngày. Không lộ mã, có ảnh cũ thì nêu ngày ảnh gần nhất.
{
  const wounds = [wound('PP-V-A', '2026-12-17'), wound('PP-V-B', '2026-12-17')];
  assert.deepEqual(woundIdentity(wounds[0], { wounds }).twins, ['PP-V-B'], 'BC01-B');
  const images = [{ woundId: 'PP-V-B', captureDate: '2026-12-19' }, { woundId: 'PP-V-B', captureDate: '2026-12-20', status: 'excluded' }];
  assert.equal(doctorWoundName(wounds[0], { wounds, images }), 'Gót chân phải · Bắt đầu 17/12/2026 · Chưa có ảnh', 'BC01-B');
  assert.equal(doctorWoundName(wounds[1], { wounds, images }), 'Gót chân phải · Bắt đầu 17/12/2026 · Ảnh gần nhất 19/12/2026', 'BC01-B ảnh đã loại không tính');
  for (const w of wounds) assert.ok(!doctorWoundName(w, { wounds, images }).includes(w.id), 'BC01-B không hiện mã vết');
  assert.match(doctorWoundName(wound('x'), { wounds: [wound('x'), wound('y')] }), /Chưa ghi ngày bắt đầu/, 'Thiếu ngày thì nói rõ, không mượn ngày khác');
}
// BC02: thiếu vị trí xét theo dữ liệu, không theo chuỗi giao diện.
assert.equal(hasWoundLocation({ location: '' }), false, 'BC02-A');
assert.equal(hasWoundLocation({ location: '   ' }), false, 'BC02-A');
assert.equal(hasWoundLocation({ location: null }), false, 'BC02-A');
assert.equal(hasWoundLocation({ location: 'Gót phải (ghi tay)' }), true, 'BC02-A hồ sơ cũ có vị trí bằng chữ');

// BC03: mũi tên theo đúng hướng của câu nhắc, đủ 4 hướng.
{
  const words = { trái: 'trái', phải: 'phải', lên: 'lên', xuống: 'xuống' };
  const back = { trái: 'phải', phải: 'trái', lên: 'xuống', xuống: 'lên' } as const;
  type Dir = keyof typeof words;
  const controller = (move: Dir, status: string) => ({
    allowed: true, reference: { visible: true, status: 'ready' },
    guidance: { mode: 'sections', index: 1, move, tip: 'Dịch máy', stamps: { status: 'ok', count: 2, required: 2 }, overlap: { status } },
  }) as unknown as Parameters<typeof cameraPrompt>[0];
  for (const move of Object.keys(words) as Dir[]) {
    for (const status of ['insufficient', 'weak']) {
      const p = cameraPrompt(controller(move, status));
      assert.equal(p.move, back[move], `BC03-A quét ${move}`);
      assert.match(p.action, new RegExp(words[back[move]]), `BC03-A chữ và mũi tên cùng hướng khi quét ${move}`);
      assert.equal(scanArrow(p, move), 'back', 'BC03-A sơ đồ quét đảo theo');
    }
    const again = cameraPrompt(controller(move, 'duplicate'));
    assert.equal(again.move, move, 'BC03-B quét tiếp theo hướng đã chọn');
    assert.equal(scanArrow(again, move), 'forward', 'BC03-B');
    assert.equal(cameraPrompt(controller(move, 'ambiguous')).move, null, 'BC03-B không rõ hướng thì không có mũi tên');
    assert.equal(scanArrow(cameraPrompt(controller(move, 'ambiguous')), move), null, 'BC03-B');
    assert.equal(scanArrow(cameraPrompt(controller(move, 'matched')), move), 'forward', 'BC03-B khớp lại thì về hướng quét');
  }
}
// BC04, BC07: cảnh báo gắn đúng ảnh và ảnh đối chiếu.
{
  type Shot = Parameters<typeof shotWarnings>[0][number];
  const grid = (seed: number) => Array.from({ length: 256 }, (_, i) => (i * seed * 73 + i * i * 37 * seed) % 251);
  const shot = (seed: number, quality = {}) => ({ previewGrid: grid(seed), capture: { quality: { warnings: [], metrics: {}, ...quality } } }) as unknown as Shot;
  const clean = [1, 2, 3, 5, 7].map((n) => shot(n));
  assert.deepEqual(shotWarnings(clean, false).map((x) => x.length), [0, 0, 0, 0, 0], 'BC07-C bộ sạch không có cảnh báo');
  const twoSame = [clean[0], clean[0], clean[2]];
  const list = shotWarnings(twoSame, false);
  assert.deepEqual(list.map((x) => x.length), [0, 1, 0], 'BC04-A chỉ ảnh 2 có cảnh báo');
  assert.equal(warningNotice(list[1], 1, false), 'Ảnh 2 gần trùng ảnh 1', 'BC04-A');
  assert.equal(list[1][0].against, 0, 'BC04-A ảnh đối chiếu');
  assert.doesNotMatch(warningNotice(list[1], 1, false), /[Dd]ịch|[Nn]ghiêng/, 'BC04-B cảnh báo ảnh cũ không ra lệnh di chuyển');
  const last = shotWarnings([...clean.slice(0, 4), clean[3]], false);
  assert.equal(warningNotice(last[4], 4, false), 'Ảnh 5 gần trùng ảnh 4', 'BC07-A');
  const middle = shotWarnings([clean[0], clean[1], shot(3, { lighting: 'warn', reflection: 'warn' }), clean[3], clean[4]], false);
  assert.deepEqual(middle.map((x) => x.length), [0, 0, 2, 0, 0], 'BC07-C cảnh báo thuộc ảnh 3, không theo độ dài bộ');
  assert.equal(warningText(middle[2]), 'Kiểm tra ánh sáng · Kiểm tra vùng lóa', 'BC07-A ánh sáng và lóa');
  // Màu tem hỏng: nhắc đúng ảnh, không dùng kind 'stamp' vì kind đó ẩn nút tiếp tục.
  const stamped = (seed: number, color: object | undefined, extra = {}) => {
    const s = shot(seed);
    return { ...s, capture: { ...s.capture, framing: { mode: 'standard', whole: true, stamps: [], color }, ...extra } } as unknown as Shot;
  };
  const color = (status: string, reason?: string) => ({ version: 'plasma15-srgb-1', status, reason });
  const tinted = shotWarnings([stamped(1, color('estimated')), stamped(2, color('unavailable', 'quality')), stamped(3, color('unavailable', 'inconsistent')),
    stamped(5, undefined), stamped(7, color('unavailable', 'missing'))], false);
  assert.deepEqual(tinted.map((x) => x.map((w) => w.kind)), [[], ['stamp_color'], ['stamp_color'], [], []], 'Màu tem hỏng gắn đúng ảnh, bộ cũ không có màu thì không nhắc');
  assert.equal(warningNotice(tinted[1], 1, false), 'Ảnh 2 có màu tem không dùng được, kiểm tra bóng và lóa');
  assert.equal(warningNotice(tinted[2], 2, false), 'Ảnh 3 có màu giữa các tem lệch nhau');
  assert.deepEqual(shotWarnings([stamped(1, color('unavailable', 'quality'), { referenceOnly: true })], false)[0].map((w) => w.kind), ['stamp'], 'Thiếu tem thì không nhắc thêm về màu');
  const pattern = Array.from({ length: 256 }, (_, i) => (i * 73 + i * i * 37) % 251);
  const noOverlap = Array.from({ length: 256 }, (_, i) => Math.round(120 + 90 * Math.cos(i * i)));
  const gap = shotWarnings([...clean.slice(1, 4), { ...clean[4], previewGrid: pattern }, { ...clean[4], previewGrid: noOverlap }], true);
  assert.match(warningNotice(gap[4], 4, true), /^Phần 5 .*phần 4/, 'BC07-A phần 5 thiếu vùng chung');
}
// BC06: học theo chế độ, giữ tiến độ khóa cũ.
assert.deepEqual(lessonsFor('standard'), [0, 1, 2, 4], 'BC06-A');
assert.deepEqual(missingLessons([0, 1, 2, 4], 'sections'), [3], 'BC06-B chỉ học phần còn thiếu');
assert.deepEqual(readLessons('done', null), [...ALL_LESSONS], 'BC06-B đã xong khóa V5');
assert.deepEqual(readLessons(null, '[0,1]'), [0, 1], 'BC06-B');
assert.deepEqual(readLessons(null, '{hỏng'), [], 'BC06-B dữ liệu hỏng');
assert.deepEqual(readLessons(null, '[9,"x",2]'), [2], 'BC06-B bỏ giá trị lạ');

// BC08: số đo theo tem luôn kèm trạng thái chưa kiểm chứng.
for (const method of ['Đo theo tem', 'Đã xác nhận theo tem', 'đo theo tem ']) {
  assert.ok(isStampMethod(method), 'BC08-A ' + method);
  assert.equal(areaMethodText(method), STAMP_AREA_LABEL, 'BC08-A ' + method);
}
assert.equal(withAreaStatus('0,7 cm²', 'Đo theo tem'), '0,7 cm² · ' + STAMP_AREA_LABEL, 'BC08-A');
assert.equal(areaMethodText('Thước giấy'), 'Thước giấy', 'BC08-C số đo độc lập giữ phương pháp');
assert.equal(withAreaStatus('0,7 cm²', 'Thước giấy'), '0,7 cm²', 'BC08-C');
assert.equal(areaMethodText(undefined), undefined, 'BC08-C thiếu phương pháp không suy ra đã kiểm chứng');

// BC01: vị trí nhập tay thừa khoảng trắng hoặc khác hoa thường vẫn là trùng tên.
{
  const wounds = [wound('PP-V-A', '2026-12-17'), { ...wound('PP-V-B', '2026-12-17'), location: '  GÓT CHÂN   PHẢI ' }];
  assert.deepEqual(woundIdentity(wounds[0], { wounds }).twins, ['PP-V-B'], 'BC01 khoảng trắng và hoa thường');
}
console.log('doctorCaptureRules: đạt');
