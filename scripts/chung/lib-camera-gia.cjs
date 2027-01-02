/* global __dirname */
// Camera giả điều khiển được từ kịch bản: vẽ ảnh vết thương công khai và tem 15 mm lên canvas rồi trả về làm luồng video.
// Đổi cảnh bằng canh(page, { ... }) trong lúc trang đang chạy, không cần tệp video.
const fs = require('node:fs');
const path = require('node:path');

const MAC_DINH = {
  vet: true, // có vết thương trong khung
  tem: true, // có tem trong khung
  tem2: null, // [x, y, cỡ = 100, nghiêng = 0, bóng che = 0] của tem thứ hai trên khung 900
  temNghieng: 0, // độ nghiêng riêng của tem thứ nhất, cho vết nằm trên hai mặt
  hoaTiet: false, // đốm da cố định trải rộng hơn khung, đủ chi tiết để đối chiếu vùng chung giữa hai phần
  camSau: false, // khai là camera sau như trên điện thoại: khung xem không lật gương, đối chiếu được với ảnh đã chụp
  temYen: false, // tem đứng yên trong khung khi dịch cảnh (mỗi phần đều có đủ tem)
  rung: 0, // biên độ rung, pixel trên khung 900
  loa: false, // đốm lóa giữa khung: true là bán kính 130, hoặc ghi số pixel
  toi: false,
  dx: 0,
  dy: 0, // dịch cảnh, pixel
  nghieng: 0, // nghiêng máy quanh trục dọc, độ (hình chiếu song song)
  gocMay: null, // [x, y] độ: máy ở bên trái là x âm, ở phía trên là y âm. Vẽ tem thứ nhất theo phối cảnh thật
  khoa: false, // khung xem chưa đọc được, bộ dò tem chưa có kết quả
  cham: 0, // mỗi lần đọc khung xem mất thêm bao nhiêu mili giây
};

async function lapCamera(page, dau = {}) {
  const anh =
    'data:image/jpeg;base64,' +
    fs.readFileSync(path.join(__dirname, '../../assets/public-wounds/wound_main-1639.jpg')).toString('base64');
  await page.addInitScript(
    ({ anh, canh }) => {
      // Khung 3:4 cầm dọc như cảm biến điện thoại. Tọa độ cảnh tính trên ô vuông 900 ở giữa, phần trên và dưới chỉ có khi chụp toàn vết.
      const N = 900,
        CAO = 1200,
        LE = (CAO - N) / 2;
      // Cảnh đã đổi bằng canh() được giữ khi trang tải lại.
      window.__canh = { ...canh, ...JSON.parse(sessionStorage.getItem('__canh') ?? '{}') };
      const img = new Image();
      img.src = anh;
      const mau = ['#EFEFEF', '#858585', '#383838', '#BE4144', '#E4B138', '#428660', '#802F42', '#DB997D', '#406DA5'];
      // Vân da cố định để ảnh có chi tiết ở mức điểm ảnh như ảnh máy chụp.
      const van = document.createElement('canvas');
      van.width = N;
      van.height = CAO;
      {
        const c = van.getContext('2d'),
          d = c.createImageData(N, CAO);
        let s = 9;
        for (let i = 0; i < N * CAO; i++) {
          s = (s * 1103515245 + 12345) & 0x7fffffff;
          d.data[i * 4 + 3] = (s >> 8) % 46;
        }
        c.putImageData(d, 0, 0);
      }
      // Đốm sẫm, sáng rải ngẫu nhiên theo hạt giống cố định trên vùng rộng gấp ba khung.
      const dom = document.createElement('canvas');
      dom.width = dom.height = N * 3;
      {
        const c = dom.getContext('2d');
        let s = 21;
        const so = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
        for (let i = 0; i < 1100; i++) {
          c.fillStyle = ['#7a5038', '#8f6248', '#e2bda4', '#5f3b2a'][Math.floor(so() * 4)];
          c.beginPath();
          c.ellipse(so() * N * 3, so() * N * 3, 14 + so() * 40, 12 + so() * 26, so() * 3, 0, 7);
          c.fill();
        }
      }
      // Tem 15 mm cách ống kính 18 cm, tiêu cự bằng chiều rộng khung.
      const veTemNghieng = (c, [gx, gy]) => {
        const [a, b] = [Math.tan((gx * Math.PI) / 180), Math.tan((gy * Math.PI) / 180)];
        const dai = (v) => v.map((t) => t / Math.hypot(...v));
        const n = dai([a, b, 1]),
          u = dai([n[2], 0, -n[0]]),
          v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
        const diem = (x, y) => {
          const p = [0, 1, 2].map((i) => [58, -56, 180][i] + (x - 7.5) * u[i] + (y - 7.5) * v[i]);
          // Phối cảnh tính cho đúng chỗ này trong khung, nên tem không trượt theo nền: trượt đi là thành góc nhìn khác.
          const k = window.__canh;
          return [N / 2 + (N * p[0]) / p[2] - k.dx, N / 2 + (N * p[1]) / p[2] - k.dy];
        };
        const o = (x, y, s, mauO) => {
          c.fillStyle = mauO;
          c.beginPath();
          for (const [i, j] of [
            [0, 0],
            [s, 0],
            [s, s],
            [0, s],
          ])
            c.lineTo(...diem(x + i, y + j));
          c.fill();
        };
        o(0, 0, 15, '#F6F6F6');
        o(1, 1, 13, '#101010');
        mau.forEach((m, i) => o(1 + 4.5 * (i % 3), 1 + 4.5 * Math.floor(i / 3), 4, m));
      };
      const ve = (c) => {
        const k = window.__canh;
        const goc = () => {
          c.setTransform(1, 0, 0, 1, 0, LE);
          c.translate(N / 2, N / 2);
          c.scale(Math.cos((k.nghieng * Math.PI) / 180), 1);
          c.translate(-N / 2, -N / 2);
          c.translate(k.dx + (Math.random() - 0.5) * 2 * k.rung, k.dy + (Math.random() - 0.5) * 2 * k.rung);
        };
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = '#c9997c';
        c.fillRect(0, 0, N, CAO);
        goc();
        if (k.hoaTiet) c.drawImage(dom, -N, -N);
        if (k.vet && img.complete) c.drawImage(img, 48, 44.67, 240, 286.33, -90, -240, N + 180, 1288.5);
        c.drawImage(van, 0, -LE);
        if (k.tem && k.gocMay) veTemNghieng(c, k.gocMay);
        for (const [x, y, co = 100, do_ = 0, bong = 0] of [
          k.tem && !k.gocMay && [690, 120, 100, k.temNghieng],
          k.tem2,
        ].filter(Boolean)) {
          const mm = co / 15;
          c.save();
          c.translate(x - (k.temYen ? k.dx : 0), y - (k.temYen ? k.dy : 0));
          c.scale(Math.cos((do_ * Math.PI) / 180), 1);
          c.fillStyle = '#F6F6F6';
          c.fillRect(0, 0, co, co);
          c.fillStyle = '#101010';
          c.fillRect(mm, mm, 13 * mm, 13 * mm);
          mau.forEach((m, i) => {
            c.fillStyle = m;
            c.fillRect((1 + 4.5 * (i % 3)) * mm, (1 + 4.5 * Math.floor(i / 3)) * mm, 4 * mm, 4 * mm);
          });
          if (bong) {
            c.fillStyle = `rgba(0,0,0,${bong})`;
            c.fillRect(-co, -co, 3 * co, 3 * co);
          }
          c.restore();
        }
        c.setTransform(1, 0, 0, 1, 0, 0);
        if (k.loa) {
          c.fillStyle = '#fff';
          c.beginPath();
          c.arc(N / 2, CAO / 2, k.loa === true ? 130 : k.loa, 0, 7);
          c.fill();
        }
        if (k.toi) {
          c.fillStyle = `rgba(0,0,0,${k.toi === true ? 0.93 : k.toi})`;
          c.fillRect(0, 0, N, CAO);
        }
      };
      navigator.mediaDevices.enumerateDevices = async () => [
        { kind: 'videoinput', deviceId: 'gia', label: 'Camera giả', groupId: '' },
      ];
      navigator.mediaDevices.getUserMedia = async () => {
        await img.decode().catch(() => {});
        const canvas = document.createElement('canvas');
        canvas.width = N;
        canvas.height = CAO;
        const c = canvas.getContext('2d');
        ve(c);
        const nhip = setInterval(() => ve(c), 60);
        const luong = canvas.captureStream(20);
        if (window.__canh.camSau) {
          const kenh = luong.getVideoTracks()[0],
            goc = kenh.getSettings.bind(kenh);
          kenh.getSettings = () => ({ ...goc(), facingMode: 'environment' });
        }
        luong.getVideoTracks()[0].addEventListener('ended', () => clearInterval(nhip));
        return luong;
      };
      const doc = CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData = function (...a) {
        // Chỉ làm chậm hai cỡ khung của vòng xem trực tiếp.
        if (window.__canh.cham && (this.canvas.width === 512 || this.canvas.width === 120)) {
          const het = performance.now() + window.__canh.cham;
          while (performance.now() < het);
        }
        if (window.__canh.khoa && (this.canvas.width === 512 || this.canvas.width === 120))
          throw new Error('Chưa đọc được khung xem');
        return doc.apply(this, a);
      };
    },
    { anh, canh: { ...MAC_DINH, ...dau } },
  );
}
const canh = (page, doi) =>
  page.evaluate((d) => {
    Object.assign(window.__canh, d);
    sessionStorage.setItem('__canh', JSON.stringify(window.__canh));
  }, doi);

module.exports = { lapCamera, canh };
