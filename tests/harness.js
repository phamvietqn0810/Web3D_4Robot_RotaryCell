// Harness test tối giản chạy trong trình duyệt (không build).
// Dùng: test('tên', fn); await run();  → in PASS/FAIL và gán window.__TEST_RESULT__.

const queue = [];

export function section(title) {
  queue.push({ section: title });
}

export function test(name, fn) {
  queue.push({ name, fn });
}

export function assertTrue(cond, msg = 'điều kiện sai') {
  if (!cond) throw new Error(msg);
}

export function assertEq(a, b, msg = '') {
  if (a !== b) throw new Error(`${msg} kỳ vọng ${String(b)}, nhận ${String(a)}`);
}

export function assertNear(a, b, tol = 1e-9, msg = '') {
  if (!(Math.abs(a - b) <= tol)) throw new Error(`${msg} kỳ vọng ${b} ± ${tol}, nhận ${a} (Δ=${Math.abs(a - b)})`);
}

export function assertThrows(fn, msg = 'phải ném lỗi') {
  let threw = false;
  try { fn(); } catch { threw = true; }
  if (!threw) throw new Error(msg);
}

/** Chạy tuần tự mọi test đã đăng ký, vẽ kết quả ra trang. */
export async function run() {
  const out = document.getElementById('out') || document.body.appendChild(document.createElement('pre'));
  out.id = 'out';
  const failures = [];
  let passed = 0;
  let failed = 0;
  const lines = [];

  for (const item of queue) {
    if (item.section) {
      lines.push(`\n== ${item.section} ==`);
      continue;
    }
    try {
      await item.fn();
      passed++;
      lines.push(`PASS  ${item.name}`);
    } catch (e) {
      failed++;
      failures.push({ name: item.name, error: e.message });
      lines.push(`FAIL  ${item.name}\n      → ${e.message}`);
    }
  }

  lines.push(`\n${failed === 0 ? 'TẤT CẢ ĐẠT' : 'CÓ LỖI'} — passed=${passed} failed=${failed}`);
  out.textContent = lines.join('\n');
  out.className = failed === 0 ? 'ok' : 'bad';
  window.__TEST_RESULT__ = { passed, failed, failures };
  return window.__TEST_RESULT__;
}
