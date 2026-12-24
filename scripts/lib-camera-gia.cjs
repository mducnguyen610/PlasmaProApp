/* global __dirname */
// Camera giả điều khiển được từ kịch bản: vẽ ảnh vết thương công khai và tem 15 mm lên canvas rồi trả về làm luồng video.
// Đổi cảnh bằng canh(page, { ... }) trong lúc trang đang chạy, không cần tệp video.
const fs = require('node:fs');
const path = require('node:path');

const MAC_DINH = {
  vet: true, // có vết thương trong khung
  tem: true, // có tem trong khung
  rung: 0, // biên độ rung, pixel trên khung 900
  loa: false, // đốm lóa giữa khung
  toi: false,
  dx: 0, dy: 0, // dịch cảnh, pixel
  nghieng: 0, // nghiêng máy quanh trục dọc, độ (hình chiếu song song)
  cham: 0, // mỗi lần đọc khung xem mất thêm bao nhiêu mili giây
};

async function lapCamera(page, dau = {}) {
  const anh = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, '../assets/public-wounds/wound_main-1639.jpg')).toString('base64');
  await page.addInitScript(({ anh, canh }) => {
    const N = 900;
    window.__canh = canh;
    const img = new Image(); img.src = anh;
    const mau = ['#EFEFEF', '#858585', '#383838', '#BE4144', '#E4B138', '#428660', '#802F42', '#DB997D', '#406DA5'];
    // Vân da cố định để ảnh có chi tiết ở mức điểm ảnh như ảnh máy chụp.
    const van = document.createElement('canvas'); van.width = van.height = N;
    {
      const c = van.getContext('2d'), d = c.createImageData(N, N);
      let s = 9;
      for (let i = 0; i < N * N; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d.data[i * 4 + 3] = (s >> 8) % 46; }
      c.putImageData(d, 0, 0);
    }
    const ve = (c) => {
      const k = window.__canh;
      const goc = () => {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.translate(N / 2, N / 2); c.scale(Math.cos((k.nghieng * Math.PI) / 180), 1); c.translate(-N / 2, -N / 2);
        c.translate(k.dx + (Math.random() - 0.5) * 2 * k.rung, k.dy + (Math.random() - 0.5) * 2 * k.rung);
      };
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#c9997c'; c.fillRect(0, 0, N, N);
      goc();
      if (k.vet && img.complete) c.drawImage(img, 48, 78, 240, 240, -90, -90, N + 180, N + 180);
      c.drawImage(van, 0, 0);
      if (k.tem) {
        const mm = 100 / 15;
        c.translate(690, 120);
        c.fillStyle = '#F6F6F6'; c.fillRect(0, 0, 100, 100);
        c.fillStyle = '#101010'; c.fillRect(mm, mm, 13 * mm, 13 * mm);
        mau.forEach((m, i) => { c.fillStyle = m; c.fillRect((1 + 4.5 * (i % 3)) * mm, (1 + 4.5 * Math.floor(i / 3)) * mm, 4 * mm, 4 * mm); });
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      if (k.loa) { c.fillStyle = '#fff'; c.beginPath(); c.arc(N / 2, N / 2, 130, 0, 7); c.fill(); }
      if (k.toi) { c.fillStyle = 'rgba(0,0,0,.93)'; c.fillRect(0, 0, N, N); }
    };
    navigator.mediaDevices.enumerateDevices = async () => [{ kind: 'videoinput', deviceId: 'gia', label: 'Camera giả', groupId: '' }];
    navigator.mediaDevices.getUserMedia = async () => {
      await img.decode().catch(() => {});
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = N;
      const c = canvas.getContext('2d');
      ve(c);
      const nhip = setInterval(() => ve(c), 60);
      const luong = canvas.captureStream(20);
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
      return doc.apply(this, a);
    };
  }, { anh, canh: { ...MAC_DINH, ...dau } });
}
const canh = (page, doi) => page.evaluate((d) => Object.assign(window.__canh, d), doi);

module.exports = { lapCamera, canh };
