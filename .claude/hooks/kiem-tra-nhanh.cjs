/**
 * Stop hook: chạy kiểm thử, kiểm kiểu và lint khi Claude định kết thúc lượt.
 * - Lỗi: in ra stderr, mã thoát 2 (Claude phải sửa tiếp).
 * - Mã không đổi so với lần đạt gần nhất: không chạy.
 * - Tối đa 3 lần lỗi liên tiếp, sau đó cho dừng và báo cho người dùng.
 * - `--moc` (SessionStart): ghi mốc ban đầu nếu chưa có.
 */
const { execFileSync, spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MAX_RUNS = 3;
const TIME_LIMIT_MS = 55_000;
// Đuôi tệp mà ba lệnh đọc, cộng tài liệu mà `npm test` đối chiếu với mã.
const CODE = ['*.ts', '*.tsx', '*.js', '*.jsx', '*.cjs', '*.mjs', '*.json', 'docs/tu-dien-du-lieu.md'];

const root = process.env.CLAUDE_PROJECT_DIR || path.resolve(__dirname, '../..');
const git = (...args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

function fingerprint() {
  const hash = createHash('sha1');
  const files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...CODE).split('\0');
  for (const file of [...new Set(files)].filter(Boolean).sort()) {
    const full = path.join(root, file);
    if (fs.existsSync(full)) hash.update(`${file}\0`).update(fs.readFileSync(full)).update('\0');
  }
  return hash.digest('hex');
}

/** Chưa có mốc: coi là chưa đổi khi không có tệp mã sửa dở và commit hiện tại đã có trên máy chủ git. */
function untouched() {
  return !git('status', '--porcelain', '--', ...CODE) && !!git('branch', '-r', '--contains', 'HEAD');
}

function run(name, command) {
  return new Promise((resolve) => {
    const posix = process.platform !== 'win32';
    const child = spawn(command, {
      cwd: root,
      shell: true,
      detached: posix,
      env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' },
    });
    let output = '';
    let timedOut = false;
    const keep = (chunk) => {
      output = (output + chunk).slice(-20_000);
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (posix) process.kill(-child.pid, 'SIGKILL');
        else execFileSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
      } catch {
        /* tiến trình đã thoát */
      }
    }, TIME_LIMIT_MS);
    child.on('close', (code) => {
      clearTimeout(timer);
      const tail = output.trim().split('\n').slice(-30).join('\n');
      const note = timedOut ? `\nQuá ${TIME_LIMIT_MS / 1000} giây, đã dừng lệnh.` : '';
      resolve({ name, command, ok: code === 0 && !timedOut, output: tail + note });
    });
  });
}

async function main() {
  const baselineOnly = process.argv.includes('--moc');
  const input = baselineOnly ? {} : JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  const stateFile = path.resolve(root, git('rev-parse', '--git-path', 'kiem-tra-nhanh.json'));
  let state = null;
  try {
    state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  } catch {
    /* chưa có */
  }
  const save = (next) => fs.writeFileSync(stateFile, JSON.stringify(next));

  const current = fingerprint();
  if (baselineOnly) {
    if (!state && untouched()) save({ passed: current, fails: 0 });
    return 0;
  }
  if (state?.passed === current) return 0;
  if (!state && untouched()) {
    save({ passed: current, fails: 0 });
    return 0;
  }

  // stop_hook_active = false nghĩa là một lượt mới, đếm lại từ đầu.
  const fails = input.stop_hook_active ? (state?.fails ?? 0) : 0;
  if (fails >= MAX_RUNS) {
    console.log(
      JSON.stringify({ systemMessage: `Kiểm tra vẫn lỗi sau ${MAX_RUNS} lần. Không chạy tiếp, cần người xem.` }),
    );
    return 0;
  }

  if (!fs.existsSync(path.join(root, 'node_modules'))) {
    save({ ...state, fails: fails + 1 });
    console.error('Chưa cài thư viện nên không kiểm tra được. Chạy `npm ci` rồi kết thúc lại.');
    return 2;
  }

  const checks = [
    run('Kiểm thử', 'npm test --silent'),
    run('Kiểm kiểu', 'npx --no-install tsc --noEmit'),
    run('Lint', 'npx --no-install expo lint'),
  ];
  // Máy chủ có tsconfig riêng. Kiểm thử máy chủ cần PostgreSQL nên không chạy ở đây.
  if (fs.existsSync(path.join(root, 'server/node_modules')))
    checks.push(run('Kiểm kiểu máy chủ', 'npx --no-install tsc --noEmit -p server'));

  const failed = (await Promise.all(checks)).filter((r) => !r.ok);
  if (!failed.length) {
    save({ passed: current, fails: 0 });
    return 0;
  }
  save({ ...state, fails: fails + 1 });
  console.error(`Kiểm tra trước khi kết thúc bị lỗi (lần ${fails + 1}/${MAX_RUNS}). Sửa rồi mới kết thúc.`);
  for (const r of failed) console.error(`\n=== ${r.name}: ${r.command} ===\n${r.output}`);
  return 2;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  // Lỗi của chính hook không được giữ Claude lại mãi: báo rồi cho dừng (mã 1).
  (error) => {
    console.error(`Stop hook hỏng: ${error.message}`);
    process.exitCode = 1;
  },
);
