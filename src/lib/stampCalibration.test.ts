// Kiểm thử THUẬT TOÁN hiệu chuẩn bằng tem (dữ liệu hình học biết trước). Không phải kiểm chứng độ chính xác trên ảnh chụp thật.
import assert from 'node:assert/strict';
import {
  FIXED_STAMP,
  stampFromInput,
  stampStateText,
  applyHomography,
  buildStampCalibration,
  homographyFrom,
  invalidateStamp,
  noStampCalibration,
  orderCorners,
  polygonCm2ByStamp,
  quadProblem,
  sameStamp,
  segmentCmByStamp,
  selfIntersects,
  sizeProblem,
  stampEstimate,
  stampHomography,
  usableStamp,
  type Quad,
} from './stampCalibration.ts';

const W = 1000,
  H = 800;
const n = (x: number, y: number): [number, number] => [x / W, y / H];
const near = (a: number | null, b: number, tol = 1e-6) => {
  assert.ok(a !== null && Math.abs(a - b) <= tol, `${a} ≈ ${b}`);
};
const S20 = { kind: '20x20' as const, widthMm: 20, heightMm: 20 };
const S10 = { kind: '10x10' as const, widthMm: 10, heightMm: 10 };

// Tem cố định 15 mm, cạnh 200 px. Kết quả chỉ là ước tính.
{
  const corners = [n(100, 100), n(300, 100), n(300, 300), n(100, 300)];
  const c = stampFromInput('I', { kind: 'stamp', size: FIXED_STAMP, corners, imageWidth: W, imageHeight: H }, 'u', 't');
  assert.deepEqual(c.size, { kind: '15x15', widthMm: 15, heightMm: 15 });
  near(segmentCmByStamp({ a: corners[0], b: corners[1] }, c), 1.5);
  near(polygonCm2ByStamp(corners, c), 2.25);
  assert.match(stampStateText(c), /15 × 15 mm/);
  assert.ok(sizeProblem({ ...FIXED_STAMP, heightMm: 20 }));
}

// Mở lại dữ liệu hiệu chuẩn cũ không được đổi tỷ lệ theo tem mới.
{
  const corners = [n(100, 100), n(300, 100), n(300, 300), n(100, 300)];
  const size = { kind: '25x25' as const, widthMm: 25, heightMm: 25 };
  const c = stampFromInput('old', { kind: 'stamp', size, corners, imageWidth: W, imageHeight: H }, 'u', 't');
  assert.deepEqual(c.size, size);
  assert.equal(c.method, 'manual');
  assert.equal(c.methodValidated, false);
  assert.ok(sizeProblem({ ...size, heightMm: 10 }));
  near(segmentCmByStamp({ a: corners[0], b: corners[1] }, c), 2.5);
  near(polygonCm2ByStamp(corners, c), 6.25);
  assert.match(stampStateText(c), /25 × 25 mm/);
}

// 1. Tem 20×20 mm thẳng, 200 px cạnh: 10 px = 1 mm. Đoạn 300 px = 30 mm = 3 cm; hình vuông 100×100 px = 1 cm².
{
  const c = buildStampCalibration({
    imageId: 'I',
    corners: [n(100, 100), n(300, 100), n(300, 300), n(100, 300)],
    size: S20,
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  assert.equal(c.status, 'stamp_unvalidated');
  assert.equal(c.methodValidated, false, 'xác nhận vị trí tem không làm phương pháp thành đã kiểm chứng');
  near(segmentCmByStamp({ a: n(400, 400), b: n(700, 400) }, c), 3);
  near(segmentCmByStamp({ a: n(400, 400), b: n(400, 700) }, c), 3);
  near(polygonCm2ByStamp([n(500, 500), n(600, 500), n(600, 600), n(500, 600)], c), 1);
}
// 2. Tem 10×10 mm cùng 200 px: 20 px = 1 mm.
{
  const c = buildStampCalibration({
    imageId: 'I',
    corners: [n(100, 100), n(300, 100), n(300, 300), n(100, 300)],
    size: S10,
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  near(segmentCmByStamp({ a: n(400, 400), b: n(600, 400) }, c), 1);
  near(polygonCm2ByStamp([n(500, 500), n(700, 500), n(700, 700), n(500, 700)], c), 1);
}
// 3. Tem xoay 30°: độ dài thật không đổi theo hướng.
{
  const cx = 500,
    cy = 400,
    r = 100 * Math.SQRT2,
    a0 = Math.PI / 6;
  const pts = [0, 1, 2, 3].map((k) =>
    n(cx + r * Math.cos(a0 + Math.PI / 4 + (k * Math.PI) / 2), cy + r * Math.sin(a0 + Math.PI / 4 + (k * Math.PI) / 2)),
  );
  const c = buildStampCalibration({
    imageId: 'I',
    corners: pts,
    size: S20,
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  near(segmentCmByStamp({ a: n(100, 100), b: n(400, 500) }, c), 5, 1e-6); // 500 px = 50 mm
}
// 4. Tem nghiêng (phối cảnh): dựng ảnh bằng một phép chiếu biết trước, đo lại phải ra kích thước thật.
{
  const truth = homographyFrom(
    [
      [0, 0],
      [20, 0],
      [20, 20],
      [0, 20],
    ],
    [
      [200, 150],
      [420, 170],
      [400, 380],
      [180, 330],
    ],
  )!; // mm → px
  const toPx = (x: number, y: number) => {
    const p = applyHomography(truth, [x, y]);
    return n(p[0], p[1]);
  };
  const c = buildStampCalibration({
    imageId: 'I',
    corners: [toPx(0, 0), toPx(20, 0), toPx(20, 20), toPx(0, 20)],
    size: S20,
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  near(segmentCmByStamp({ a: toPx(2, 3), b: toPx(14, 8) }, c), Math.hypot(12, 5) / 10, 1e-6); // 13 mm
  near(polygonCm2ByStamp([toPx(5, 5), toPx(15, 5), toPx(15, 12), toPx(5, 12)], c), 0.7, 1e-6); // 10 × 7 mm
  // Một hệ số pixel/mm duy nhất sẽ sai trên ảnh nghiêng: kiểm rằng hai đoạn cùng 10 mm có độ dài pixel khác nhau.
  const pxLen = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * W, (a[1] - b[1]) * H);
  assert.ok(Math.abs(pxLen(toPx(0, 0), toPx(10, 0)) - pxLen(toPx(0, 18), toPx(10, 18))) > 1);
}
// 5. Chạm theo thứ tự bất kỳ: sắp lại thành trên trái, trên phải, dưới phải, dưới trái.
{
  const o = orderCorners([n(300, 300), n(100, 100), n(100, 300), n(300, 100)], W, H);
  assert.deepEqual(o, [n(100, 100), n(300, 100), n(300, 300), n(100, 300)]);
  const c = buildStampCalibration({
    imageId: 'I',
    corners: [n(300, 300), n(100, 100), n(100, 300), n(300, 100)],
    size: S20,
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  near(segmentCmByStamp({ a: n(400, 400), b: n(700, 400) }, c), 3);
}
// 6. Bốn điểm lỗi: thiếu, trùng, thẳng hàng, tự giao nhau, ngoài ảnh.
assert.equal(quadProblem([n(1, 1), n(2, 2)], W, H), 'Đã chọn 2/4 góc tem.');
assert.equal(quadProblem([n(100, 100), n(102, 101), n(300, 300), n(100, 300)], W, H), 'Có hai góc tem trùng nhau.');
assert.equal(quadProblem([n(100, 100), n(200, 100), n(300, 100), n(400, 100)], W, H), 'Ba góc tem thẳng hàng.');
assert.equal(quadProblem([n(100, 100), n(200, 100), n(300, 100), n(200, 300)], W, H), 'Ba góc tem thẳng hàng.');
assert.ok(selfIntersects([n(100, 100), n(300, 300), n(300, 100), n(100, 300)], W, H));
assert.match(quadProblem([n(100, 100), n(300, 300), n(300, 100), n(100, 300)], W, H)!, /cắt nhau/);
assert.equal(
  quadProblem(
    [
      [0.1, 0.1],
      [1.2, 0.1],
      [0.9, 0.9],
      [0.1, 0.9],
    ],
    W,
    H,
  ),
  'Góc tem phải nằm trong ảnh.',
);
assert.throws(
  () =>
    buildStampCalibration({
      imageId: 'I',
      corners: [n(100, 100), n(200, 100), n(300, 100), n(400, 100)],
      size: S20,
      imageWidth: W,
      imageHeight: H,
      by: 'u',
      at: 't',
    }),
  /thẳng hàng/,
);
// 7. Kích thước tem: chưa chọn, bằng 0, âm; kích thước khác hợp lệ.
assert.equal(sizeProblem(null), 'Thiếu kích thước tem.');
assert.match(sizeProblem({ kind: 'custom', widthMm: 0, heightMm: 10 })!, /lớn hơn 0/);
assert.match(sizeProblem({ kind: 'custom', widthMm: 15, heightMm: -1 })!, /lớn hơn 0/);
assert.equal(sizeProblem({ kind: 'custom', widthMm: 25, heightMm: 15 }), null);
assert.throws(
  () =>
    buildStampCalibration({
      imageId: 'I',
      corners: [n(100, 100), n(300, 100), n(300, 300), n(100, 300)],
      size: null,
      imageWidth: W,
      imageHeight: H,
      by: 'u',
      at: 't',
    }),
  /kích thước/,
);
// 8b. Tem chữ nhật đặt dọc (150 × 250 px) nhập 25 × 15: cạnh 25 mm gán cho cạnh dọc dài hơn, không méo tỉ lệ.
{
  const c = buildStampCalibration({
    imageId: 'I',
    corners: [n(100, 100), n(250, 100), n(250, 350), n(100, 350)],
    size: { kind: 'custom', widthMm: 25, heightMm: 15 },
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  assert.deepEqual([c.size!.widthMm, c.size!.heightMm], [15, 25]);
  assert.ok(Math.abs(segmentCmByStamp({ a: n(100, 100), b: n(100, 350) }, c)! - 2.5) < 1e-6);
}
// 8. Tem chữ nhật 25 × 15 mm.
{
  const c = buildStampCalibration({
    imageId: 'I',
    corners: [n(100, 100), n(350, 100), n(350, 250), n(100, 250)],
    size: { kind: 'custom', widthMm: 25, heightMm: 15 },
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  near(segmentCmByStamp({ a: n(0, 0), b: n(100, 0) }, c), 1);
  near(segmentCmByStamp({ a: n(0, 0), b: n(0, 100) }, c), 1);
}
// 9. Không có tem: không quy đổi, không ghi 0.
{
  const none = noStampCalibration({
    imageId: 'I',
    reason: 'no_stamp',
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  assert.equal(usableStamp(none), false);
  assert.equal(segmentCmByStamp({ a: n(0, 0), b: n(100, 0) }, none), null);
  assert.equal(polygonCm2ByStamp([n(0, 0), n(100, 0), n(100, 100)], none), null);
  assert.equal(stampEstimate(none, { length: { a: n(0, 0), b: n(100, 0) } }, 't'), null);
  assert.equal(stampEstimate(undefined, { length: { a: n(0, 0), b: n(100, 0) } }, 't'), null);
}
// 10. Ước tính: dài, rộng, diện tích từ đa giác (không phải dài × rộng); thiếu dấu thì null, không 0.
{
  const c = buildStampCalibration({
    imageId: 'I',
    corners: [n(100, 100), n(300, 100), n(300, 300), n(100, 300)],
    size: S20,
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  const tri = [n(400, 400), n(700, 400), n(400, 600)]; // tam giác 300 × 200 px = 30 × 20 mm → 3 cm²
  const e = stampEstimate(
    c,
    { length: { a: n(400, 400), b: n(700, 400) }, width: { a: n(400, 400), b: n(400, 600) }, outline: tri },
    'now',
  )!;
  assert.equal(e.lengthCm, 3);
  assert.equal(e.widthCm, 2);
  assert.equal(e.areaCm2, 3);
  assert.notEqual(e.areaCm2, (e.lengthCm ?? 0) * (e.widthCm ?? 0));
  assert.equal(e.validated, false);
  const partial = stampEstimate(c, { length: { a: n(400, 400), b: n(700, 400) } }, 'now')!;
  assert.equal(partial.widthCm, null);
  assert.equal(partial.areaCm2, null);
}
// 11. Thay ảnh: bản ghi cũ bị vô hiệu, không dùng đo nữa.
{
  const c = buildStampCalibration({
    imageId: 'I',
    corners: [n(100, 100), n(300, 100), n(300, 300), n(100, 300)],
    size: S20,
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  const old = invalidateStamp(c, 'later')!;
  assert.equal(old.invalidatedReason, 'replaced');
  assert.equal(usableStamp(old), false);
  assert.equal(segmentCmByStamp({ a: n(0, 0), b: n(100, 0) }, old), null);
}
// 12. Sửa góc hoặc kích thước tem thì kết quả phụ thuộc đổi (tính lại), sameStamp nhận biết thay đổi.
{
  const a = buildStampCalibration({
    imageId: 'I',
    corners: [n(100, 100), n(300, 100), n(300, 300), n(100, 300)],
    size: S20,
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  const b = buildStampCalibration({
    imageId: 'I',
    corners: [n(100, 100), n(300, 100), n(300, 300), n(100, 300)],
    size: S10,
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
  });
  const seg = { a: n(400, 400), b: n(700, 400) };
  assert.equal(sameStamp(a, b), false);
  assert.notEqual(segmentCmByStamp(seg, a), segmentCmByStamp(seg, b));
  assert.equal(sameStamp(a, { ...a }), true);
}
// 13. Đề xuất AI: giữ nguyên đề xuất ban đầu; không sửa thì method 'ai', có sửa thì 'ai_edited'.
{
  const corners: Quad = [n(100, 100), n(300, 100), n(300, 300), n(100, 300)];
  const ai = {
    stampKind: '20x20' as const,
    widthMm: 20,
    heightMm: 20,
    corners,
    confidence: 0.9,
    modelVersion: 'm',
    at: 't',
  };
  assert.equal(
    buildStampCalibration({
      imageId: 'I',
      corners,
      size: S20,
      imageWidth: W,
      imageHeight: H,
      by: 'u',
      at: 't',
      aiProposal: ai,
    }).method,
    'ai',
  );
  const ed = buildStampCalibration({
    imageId: 'I',
    corners: [n(110, 100), n(300, 100), n(300, 300), n(100, 300)],
    size: S20,
    imageWidth: W,
    imageHeight: H,
    by: 'u',
    at: 't',
    aiProposal: ai,
  });
  assert.equal(ed.method, 'ai_edited');
  assert.deepEqual(ed.aiProposal!.corners, corners);
}
// 14. Ma trận không tính được khi tứ giác lỗi.
assert.equal(stampHomography([n(100, 100), n(200, 100), n(300, 100), n(400, 100)], S20, W, H), null);
// Chưa biết kích thước: lưu được bốn góc, không phát sinh số đo hoặc ma trận giả.
{
  const input = {
    kind: 'pending_size' as const,
    corners: [n(100, 100), n(300, 100), n(300, 300), n(100, 300)],
    imageWidth: W,
    imageHeight: H,
  };
  const c = stampFromInput('img', input, 'u', 't');
  assert.equal(c.status, 'pending_size');
  assert.deepEqual(c.corners, input.corners);
  assert.equal(c.homography, undefined);
  assert.equal(usableStamp(c), false);
  assert.equal(stampEstimate(c, { outline: input.corners }, 'now'), null);
  assert.match(stampStateText(c), /Chờ kích thước/);
  assert.equal(stampFromInput('img', input, 'u', 'later', c), c);
  assert.throws(() => stampFromInput('img', { ...input, corners: [] }, 'u', 't'));
}

console.log('stampCalibration: đạt (kiểm thử thuật toán, chưa phải kiểm chứng trên ảnh thật)');
