// Chạy mọi kịch bản kiểm thử giao diện trên hai bản web tĩnh, in bảng kết quả, mã thoát khác 0 khi có lượt không đạt.
// Chạy:  npm run kiem-thu:web -- --dung                (dựng hai bản web vào dist và dist-thu-thap rồi chạy mọi lượt)
//        npm run kiem-thu:web                         (dùng hai bản web đã dựng)
//        npm run kiem-thu:web -- --dung --loc=phac-do,vung-mo (chỉ các lượt có tên chứa một trong các chuỗi)
//        npm run kiem-thu:web -- --dung --chi-loi      (chỉ các lượt không đạt của lần chạy trước)
//        npm run kiem-thu:web -- --day-du=<thư mục> --thu-thap=<thư mục> --song-song=4 --ket-qua=<thư mục nhật ký và ảnh>
// --dung giữ bộ nhớ đệm riêng cho từng bản và từng cấu hình nên lần dựng sau chỉ dịch lại tệp đã sửa. Thêm --sach để dựng lại từ đầu.
// Lượt không đạt được chạy lại riêng một lần; lượt chỉ đạt khi chạy riêng được nêu tên ở cuối.
// Lượt lâu nhất của lần trước chạy trước, để cuối phiên không phải chờ một lượt dài.
// Cần Playwright (cài chung cũng được, đặt NODE_PATH), python3 với Pillow và ffmpeg. Trình duyệt khác: đặt CHROMIUM_PATH.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { serve } = require('./chung/lib-ba-vai-tro.cjs');

/** Phần lớn thời gian của kịch bản là chờ giao diện, nên chạy nhiều lượt hơn số nhân. Quá mức này thì thiếu bộ nhớ và nhịp camera giả bị chậm. */
const SO_LUOT_TOI_DA = 8;
const options = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, '').split('=')));
const full = path.resolve(options['day-du'] ?? 'dist'),
  collect = path.resolve(options['thu-thap'] ?? 'dist-thu-thap');
const out = path.resolve(options['ket-qua'] ?? 'test-results/kiem-thu-web');
const parallel = Number(options['song-song'] ?? Math.max(1, Math.min(SO_LUOT_TOI_DA, os.availableParallelism() * 2)));
const filters = options.loc?.split(',').filter(Boolean);
const LIMIT_MS = 20 * 60 * 1000;
const here = (...parts) => path.join(__dirname, ...parts);

const historyFile = path.join(out, 'lan-truoc.json');
/** Thời gian và kết quả của từng lượt ở lần chạy gần nhất. */
const history = fs.existsSync(historyFile) ? JSON.parse(fs.readFileSync(historyFile, 'utf8')) : {};

function remember({ name, passed, seconds }) {
  history[name] = { passed, seconds };
  fs.writeFileSync(historyFile, JSON.stringify(history, null, 2));
}

/** Thư mục bộ nhớ đệm của một bản. Biến EXPO_PUBLIC_* và cấu hình được chép vào mã lúc dịch, nên cấu hình khác phải dùng thư mục khác. */
function cacheOf(variant) {
  const hash = crypto.createHash('sha256').update(here('..')).update(variant);
  for (const [key, value] of Object.entries(process.env).sort())
    if (key.startsWith('EXPO_PUBLIC_') && key !== 'EXPO_PUBLIC_APP_VARIANT') hash.update(`${key}=${value}`);
  const config = fs
    .readdirSync(here('..'))
    .filter((name) =>
      /^(\.env.*|app\.json|app\.config\.js|babel\.config\.js|metro\.config\.js|package-lock\.json)$/.test(name),
    );
  for (const name of config.sort()) hash.update(name).update(fs.readFileSync(here('..', name)));
  return path.join(os.tmpdir(), 'plasma-kiem-thu-web', `${variant}-${hash.digest('hex').slice(0, 12)}`);
}

function build(variant, dir) {
  const cache = cacheOf(variant),
    log = path.join(out, `dung-${variant}.log`),
    file = fs.openSync(log, 'w');
  fs.mkdirSync(cache, { recursive: true });
  const args = [require.resolve('expo/bin/cli'), 'export', '-p', 'web', '--output-dir', dir];
  if ('sach' in options) args.push('--clear');
  const env = { ...process.env, EXPO_PUBLIC_APP_VARIANT: variant, TMPDIR: cache, TEMP: cache, TMP: cache };
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, args, { cwd: here('..'), env, stdio: ['ignore', file, file] });
    child.on('error', fail);
    child.on('close', (code) => {
      fs.closeSync(file);
      if (code === 0) done();
      else fail(new Error(`Không dựng được bản ${variant}. Xem ${log}`));
    });
  });
}

/** Mã nhóm của bộ buồng chụp (BC01 đến BC15). Mỗi nhóm là một lượt để chia đều cho các luồng chạy. */
const captureGroups = [
  ...new Set(fs.readFileSync(here('kiem-thu', 'kiem-thu-14-muc-buong-chup.cjs'), 'utf8').match(/\bBC\d\d(?=-[A-Z])/g)),
].sort();

/** Kịch bản chạy nhiều hơn một lượt, hoặc nhận tham số khác thư mục bản web đầy đủ. Kịch bản không có ở đây chạy một lượt với `web`. */
const jobsOf = ({ url, media, shots }) => ({
  '14-muc-buong-chup': captureGroups.flatMap((group) => [
    [`day-du-${group}`, [full, group], { SONG_SONG: '1' }],
    [`thu-thap-${group}`, [collect, group], { SONG_SONG: '1' }],
  ]),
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
    ['chi-anh', [url, path.join(media, 'wound.y4m'), shots], { PHOTOS_ONLY: '1' }],
    ['chi-anh-tung-phan', [url, path.join(media, 'two.y4m'), shots], { PHOTOS_ONLY: '1', SECTIONS: '1' }],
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
      done({ job, name: job.name, passed: code === 0, seconds });
    });
  });
}

(async () => {
  const media = fs.mkdtempSync(path.join(os.tmpdir(), 'camera-gia-')),
    shots = path.join(out, 'anh'),
    stampImages = path.join(full, 'kt-anh');
  fs.mkdirSync(shots, { recursive: true });
  if ('dung' in options) {
    const started = Date.now();
    await Promise.all([build('day-du', full), build('thu-thap', collect)]);
    console.log(`Dựng hai bản web: ${Math.round((Date.now() - started) / 1000)} giây.`);
  }
  for (const dir of [full, collect])
    if (!fs.existsSync(path.join(dir, 'index.html')))
      throw new Error(`Chưa có bản web tại ${dir}. Thêm --dung để dựng.`);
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
      .filter((job) => !filters || filters.some((text) => job.name.includes(text)))
      .filter((job) => !('chi-loi' in options) || history[job.name]?.passed === false)
      .sort((a, b) => (history[b.name]?.seconds ?? Infinity) - (history[a.name]?.seconds ?? Infinity) || 0);
    const total = queue.length;
    if (!total) throw new Error('Không có lượt nào khớp --loc hoặc --chi-loi.');
    console.log(`${total} lượt, ${parallel} lượt cùng lúc. Nhật ký: ${out}`);
    const browser = process.env.CHROMIUM_PATH || process.env.CHROME;
    const env = { ...process.env, ...(browser ? { CHROMIUM_PATH: browser, CHROME: browser } : {}) };
    await Promise.all(
      Array.from({ length: parallel }, async () => {
        while (queue.length) {
          const result = await run(queue.shift(), env);
          results.push(result);
          remember(result);
        }
      }),
    );
    // Chạy nhiều lượt cùng lúc có thể làm một kịch bản chờ hụt. Lượt không đạt được chạy riêng một lần; đạt khi chạy riêng vẫn nêu tên để xem lại.
    const again = results.filter((result) => !result.passed);
    if (again.length && parallel > 1) {
      console.log(`\nChạy riêng từng lượt không đạt: ${again.map((result) => result.name).join(', ')}`);
      for (const result of again) {
        fs.copyFileSync(path.join(out, `${result.name}.log`), path.join(out, `${result.name}.lan-1.log`));
        const alone = await run(result.job, env);
        result.unstable = alone.passed;
        result.passed = alone.passed;
        remember(alone);
      }
    }
    const unstable = results.filter((result) => result.unstable).map((result) => result.name);
    if (unstable.length) console.log(`\nChỉ đạt khi chạy riêng, cần xem nhật ký .lan-1.log: ${unstable.join(', ')}`);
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
