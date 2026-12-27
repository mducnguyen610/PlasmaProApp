import assert from 'node:assert/strict';
import { choiceColumns, gridRows, displayText, readingLine } from './typography.ts';

assert.equal(displayText('12,5 cm², 3 ảnh và 15 phút.'), '12,5\u00a0cm², 3\u00a0ảnh và 15\u00a0phút.');
for (const s of ['BN-012 · VT02', '12 cmx', '20 giờđo', '0/10', '3\nảnh', '1\u00a0mm']) assert.equal(displayText(s), s);
assert.deepEqual([13, 16, 19, 21, 22, 27, 44].map(readingLine), [18, 22, 26, 28, 30, 36, undefined]);
for (const width of [320, 360, 390, 430]) {
  for (const scale of [1, 1.15, 1.3]) {
    assert.equal(choiceColumns(['Không ghi nhận', 'Ước lượng', 'Không thể đánh giá'], width - 64, scale, 3), 1);
    assert.equal(choiceColumns(['Có', 'Không'], width - 64, scale), 2);
    assert.equal(choiceColumns(['A', 'B'], width, scale, 1), 1);
  }
}
assert.equal(choiceColumns(['Ít', 'Vừa', 'Nhiều', 'Không'], 256, 1.3, 4), 2);
assert.equal(choiceColumns(['Ít', 'Vừa', 'Nhiều', 'Không'], 365, 1, 4), 4);

assert.equal(displayText('Hồ sơ bệnh nhân'), 'Hồ sơ bệnh\u00a0nhân');
assert.equal(displayText('Chưa xử lý.'), 'Chưa xử\u00a0lý.');

assert.equal(displayText('Đang áp dụng · Phiên bản 2'), 'Đang áp dụng · Phiên\u00a0bản\u00a02');
assert.equal(displayText('Xem điều 1 và điều 6.'), 'Xem điều\u00a01 và điều\u00a06.');
assert.equal(displayText('Bước 1/3'), 'Bước\u00a01/3');
for (const s of ['BN001 · VT01', 'Phiên bản 2.10', 'Phiên bản 2026-12', 'Điều 6a', 'Bước 1/30a']) {
  assert.equal(displayText(s), s);
}

// Cụm không tách: bên cơ thể, mặt của chi, ngày kèm thứ, nhận diện hồ sơ.
assert.equal(displayText('Cẳng chân trái, mặt trước'), 'Cẳng chân\u00a0trái, mặt\u00a0trước');
assert.equal(displayText('Hồ sơ tạo 21/12/2026'), 'Hồ\u00a0sơ\u00a0tạo\u00a021/12/2026');
assert.equal(displayText('Hồ sơ tạo 21/12/2026', true), 'Hồ sơ tạo\u00a021/12/2026');
assert.equal(displayText('Hôm nay, 22/12'), 'Hôm\u00a0nay,\u00a022/12');
assert.equal(displayText('Hôm nay, thứ ba 22/12'), 'Hôm nay, thứ\u00a0ba\u00a022/12');
assert.equal(displayText('Tạo hồ sơ mới'), 'Tạo hồ sơ mới');
assert.equal(displayText('Hai bên trên ảnh'), 'Hai bên\u00a0trên ảnh');

// Lưới phiếu đánh giá: mọi hàng kín, mục cuối kéo hết hàng.
const nam = gridRows(['Dịch trong', 'Lẫn máu', 'Máu', 'Lẫn mủ', 'Mủ'], 360, 1);
assert.equal(nam.columns, 3);
assert.deepEqual(nam.rows.map((r) => r.map((x) => x.span)), [[1, 1, 1], [1, 2]]);
assert.equal(gridRows(['Dính, phẳng', 'Không dính', 'Cuộn, dày', 'Mờ, không rõ'], 360, 1).columns, 2, 'bốn mục không xếp 3 + 1');
assert.equal(gridRows(['Không', 'Ít', 'Vừa', 'Nhiều'], 360, 1).columns, 4);
assert.equal(gridRows(['Khô, bong vảy', 'Chai, dày', 'Đổi sắc tố'], 290, 1.5).columns, 1, 'chữ lớn thì giảm cột');
for (let n = 1; n <= 12; n++) for (const w of [200, 290, 360, 600]) {
  const g = gridRows(Array.from({ length: n }, () => 'Sáu chữ'), w, 1);
  assert.ok(g.rows.every((r) => r.reduce((a, x) => a + x.span, 0) === g.columns), `${n} mục, rộng ${w}`);
}
