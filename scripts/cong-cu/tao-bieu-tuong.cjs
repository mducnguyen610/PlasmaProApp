// Vẽ biểu tượng cài đặt, màn mở đầu và favicon từ logo dạng nét. Chạy: node scripts/cong-cu/tao-bieu-tuong.cjs
// Android che ngoài vòng 66/108 dp, nên logo ở lớp trước rộng 48 dp để không bị cắt ở khuôn tròn.
// Biểu tượng iPhone dùng cùng tỷ lệ với phần nhìn thấy trên Android (48/72) để logo to bằng nhau ở hai hệ máy.
const path = require('node:path');
const { chromium } = require('playwright');

const OUT = path.join(__dirname, '../..', 'assets', 'images');
const SHAPE = [
  'M59 85L184 365.5L284 141.5L384 365.5L509 85',
  'M59 785L184 504.5L284 728.5L384 504.5L509 785',
  'M759 120.5H646A140.25 140.25 0 0 0 646 401H759',
  'M534 480H646A140.5 140.5 0 0 1 646 761H534',
]
  .map((d) => `<path d="${d}"/>`)
  .join('');
const logo = (width) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="33 71 783 727" width="${width}"><g fill="none" stroke="#fff" stroke-width="57.4" stroke-miterlimit="10">${SHAPE}</g></svg>`;

const files = [
  ['', '#17324D'],
  ['thu-thap/', '#0F5F59'],
]
  .flatMap(([dir, bg]) => [
    [`${dir}icon.png`, 1024, 48 / 72, bg],
    [`${dir}android-icon-foreground.png`, 1024, 48 / 108, 'transparent'],
    [`${dir}splash-icon.png`, 512, 1, 'transparent'],
  ])
  .concat([
    ['android-icon-monochrome.png', 1024, 48 / 108, 'transparent'],
    ['favicon.png', 48, 0.72, '#17324D'],
  ]);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [name, size, part, bg] of files) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0;background:${bg};height:100vh;display:grid;place-items:center">${logo(size * part)}</body>`,
    );
    await page.screenshot({ path: path.join(OUT, name), omitBackground: bg === 'transparent' });
  }
  await browser.close();
})();
