// Chạy mọi tệp kiểm thử đơn vị trong src/ và modules/ song song, chỉ in đầu ra của tệp không đạt. Mã thoát khác 0 khi có tệp không đạt.
// Chạy:  npm test                         (mọi tệp và phần kiểm từ điển dữ liệu)
//        npm test -- viewAngle stampLight  (chỉ các tệp có đường dẫn chứa một trong các chuỗi)
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');
const filters = process.argv.slice(2);
const LIMIT_MS = 5 * 60 * 1000;

const queue = ['src', 'modules']
  .flatMap((dir) => fs.readdirSync(path.join(root, dir), { recursive: true }).map((name) => path.join(dir, name)))
  .map((file) => file.split(path.sep).join('/'))
  .filter((file) => /\.test\.(ts|tsx|cjs|mjs|js)$/.test(file) && !file.includes('node_modules/'))
  .sort()
  .map((file) => [file]);
queue.push(['scripts/cong-cu/tao-tu-dien.ts', '--check']);
const jobs = queue.filter(([file]) => !filters.length || filters.some((text) => file.includes(text)));

function run(args) {
  return new Promise((done) => {
    const child = spawn(process.execPath, args, { cwd: root, timeout: LIMIT_MS, killSignal: 'SIGKILL' });
    const output = [];
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.on('data', (chunk) => output.push(chunk));
    child.on('close', (code, signal) => {
      if (code !== 0) {
        const reason = signal ? ` (bị dừng: ${signal})` : '';
        console.log(`\nKHÔNG ĐẠT  ${args.join(' ')}${reason}\n${Buffer.concat(output).toString('utf8').trim()}`);
      }
      done({ name: args[0], passed: code === 0 });
    });
  });
}

(async () => {
  if (!jobs.length) {
    console.error('Không có tệp nào khớp.');
    process.exit(2);
  }
  const started = Date.now(),
    total = jobs.length,
    results = [];
  await Promise.all(
    Array.from({ length: Math.max(2, os.availableParallelism()) }, async () => {
      while (jobs.length) results.push(await run(jobs.shift()));
    }),
  );
  const failed = results.filter((result) => !result.passed).map((result) => result.name);
  console.log(
    `${total - failed.length}/${total} tệp đạt, ${Math.round((Date.now() - started) / 1000)} giây.${failed.length ? ` Không đạt: ${failed.join(', ')}` : ''}`,
  );
  process.exitCode = failed.length ? 1 : 0;
})();
