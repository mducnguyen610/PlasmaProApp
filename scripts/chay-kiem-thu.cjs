// Chạy mọi kịch bản kiểm thử giao diện trên hai bản web tĩnh, in bảng kết quả, mã thoát khác 0 khi có lượt không đạt.
// Dựng:  EXPO_PUBLIC_APP_VARIANT=day-du npx expo export -p web --clear --output-dir dist
//        EXPO_PUBLIC_APP_VARIANT=thu-thap npx expo export -p web --clear --output-dir dist-thu-thap
// Chạy:  npm run kiem-thu:web                         (mặc định dist và dist-thu-thap)
//        npm run kiem-thu:web -- --loc=phac-do,vung-mo (chỉ các lượt có tên chứa một trong các chuỗi)
//        npm run kiem-thu:web -- --day-du=<thư mục> --thu-thap=<thư mục> --song-song=4 --ket-qua=<thư mục nhật ký và ảnh>
// Cần Playwright (cài chung cũng được, đặt NODE_PATH), python3 với Pillow và ffmpeg. Trình duyệt khác: đặt CHROMIUM_PATH.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawn, spawnSync } = require('node:child_process');
const { serve } = require('./chung/lib-ba-vai-tro.cjs');

const options = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, '').split('=')));
const full = path.resolve(options['day-du'] ?? 'dist'),
  collect = path.resolve(options['thu-thap'] ?? 'dist-thu-thap');
const out = path.resolve(options['ket-qua'] ?? 'test-results/kiem-thu-web');
const parallel = Number(options['song-song'] ?? Math.max(1, Math.min(4, os.cpus().length)));
const filters = options.loc?.split(',').filter(Boolean);
const LIMIT_MS = 20 * 60 * 1000;
const here = (...parts) => path.join(__dirname, ...parts);

for (const dir of [full, collect])
  if (!fs.existsSync(path.join(dir, 'index.html'))) {
    console.error(`Chưa có bản web tại ${dir}. Xem lệnh dựng ở đầu tệp này.`);
    process.exit(2);
  }

/** Kịch bản chạy nhiều hơn một lượt, hoặc nhận tham số khác thư mục bản web đầy đủ. Kịch bản không có ở đây chạy một lượt với `web`. */
const jobsOf = ({ url, media, shots }) => ({
  '14-muc-buong-chup': [
    ['day-du', [full], { SONG_SONG: '1' }],
    ['thu-thap', [collect], { SONG_SONG: '1' }],
  ],
  'ban-thu-thap': [['', [collect, shots, full]]],
  'bo-anh-khao-sat': [['', [url, shots, media]]],
  'bo-cuc-chup': [
    ['', [url, shots]],
    ['toi', [url, shots], { DARK: '1' }],
    ['tu-choi-quyen', [url, shots], { DENIED: '1' }],
  ],
  'bon-to-hop': [
    ['day-du', [full]],
    ['thu-thap', [collect]],
  ],
  'chu-va-trang': [['', [url, media]]],
  'danh-sach-bac-si': [['', [url]]],
  'dong-bo-bac-si': [['', [url]]],
  'dong-tac': [['', [url]]],
  'gop-tem': [['', [url]]],
  'hieu-chuan': [['', [full, collect]]],
  'ho-so-thong-bao-bac-si': [['', [url]]],
  'huong-dan': [['', [url]]],
  'loai-vet': [
    ['day-du', [full]],
    ['thu-thap', [collect]],
  ],
  'nam-anh': [
    ['', [url, path.join(media, 'wound.y4m'), shots]],
    ['tung-phan', [url, path.join(media, 'two.y4m'), shots], { SECTIONS: '1' }],
  ],
  'nut-bac-si': [['', [url]]],
  'quet-benh-nhan': [['', [url, shots]]],
  'so-do-va-anh': [['', [url]]],
  'tab-ho-so': [['', [url]]],
  'the-nhan-anh': [['', [url]]],
  'thong-bao': [['', [url]]],
  'tieu-de-bac-si': [['', [url]]],
  'ty-le-anh': [['', [url]]],
  'vet-thuong-mot-trang': [['', [full, collect]]],
  'xem-anh': [['', [url]]],
  zoom: [['', [url]]],
});

function python(script, dir) {
  const done = spawnSync('python3', [here('cong-cu', script), dir], { encoding: 'utf8' });
  if (done.status !== 0)
    throw new Error(`${script} không chạy được (cần Pillow và ffmpeg): ${done.stderr || done.error?.message}`);
}

function run(job, env) {
  const started = Date.now(),
    log = fs.createWriteStream(path.join(out, `${job.name}.log`));
  return new Promise((done) => {
    const child = spawn(process.execPath, [job.file, ...job.args], { env: { ...env, ...job.env }, cwd: here('..') });
    const timer = setTimeout(() => {
      log.write('\nQuá thời gian cho phép.\n');
      child.kill('SIGKILL');
    }, LIMIT_MS);
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    child.on('close', (code) => {
      clearTimeout(timer);
      log.end();
      const seconds = Math.round((Date.now() - started) / 1000);
      console.log(`${code === 0 ? 'Đạt      ' : 'KHÔNG ĐẠT'}  ${job.name}  ${seconds} giây`);
      done({ name: job.name, passed: code === 0 });
    });
  });
}

(async () => {
  const media = fs.mkdtempSync(path.join(os.tmpdir(), 'camera-gia-')),
    shots = path.join(out, 'anh'),
    stampImages = path.join(full, 'kt-anh');
  fs.mkdirSync(shots, { recursive: true });
  const web = await serve(full);
  const results = [];
  try {
    python('tao-camera-gia.py', media);
    python('tao-anh-kiem-thu-tem.py', stampImages);
    const special = jobsOf({ url: web.base, media, shots });
    const scripts = fs
      .readdirSync(here('kiem-thu'))
      .filter((name) => /^kiem-thu-.+\.cjs$/.test(name))
      .map((name) => name.slice('kiem-thu-'.length, -'.cjs'.length));
    const unknown = Object.keys(special).filter((name) => !scripts.includes(name));
    if (unknown.length) throw new Error(`Không còn kịch bản: ${unknown.join(', ')}`);
    const queue = scripts
      .flatMap((script) =>
        (special[script] ?? [['', [full]]]).map(([variant, args, env = {}]) => ({
          name: variant ? `${script}-${variant}` : script,
          file: here('kiem-thu', `kiem-thu-${script}.cjs`),
          args,
          env,
        })),
      )
      .filter((job) => !filters || filters.some((text) => job.name.includes(text)));
    const total = queue.length;
    if (!total) throw new Error('Không có lượt nào khớp --loc.');
    console.log(`${total} lượt, ${parallel} lượt cùng lúc. Nhật ký: ${out}`);
    const browser = process.env.CHROMIUM_PATH || process.env.CHROME;
    const env = { ...process.env, ...(browser ? { CHROMIUM_PATH: browser, CHROME: browser } : {}) };
    await Promise.all(
      Array.from({ length: parallel }, async () => {
        while (queue.length) results.push(await run(queue.shift(), env));
      }),
    );
    const failed = results.filter((result) => !result.passed).map((result) => result.name);
    console.log(
      `\n${total - failed.length}/${total} lượt đạt.${failed.length ? ` Không đạt: ${failed.join(', ')}` : ''}`,
    );
    process.exitCode = failed.length ? 1 : 0;
  } finally {
    web.close();
    fs.rmSync(media, { recursive: true, force: true });
    fs.rmSync(stampImages, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error.message);
  process.exit(2);
});
