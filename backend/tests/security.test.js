const test = require("node:test");
const assert = require("node:assert/strict");
const session = require("express-session");
const createApp = require("../app");
const { createRequestLimiter } = require("../utils/rateLimit");

// Chạy app thật (không cần MongoDB: chỉ gọi các đường dẫn không truy vấn database), gọi fn(baseUrl) rồi tắt server.
async function withApp(options, fn) {
    const app = createApp({
        sessionSecret: "security-test-secret-0123456789abcdefgh",
        sessionStore: new session.MemoryStore(),
        ...options
    });
    const server = app.listen(0);
    await new Promise(resolve => server.once("listening", resolve));
    try {
        await fn(`http://127.0.0.1:${server.address().port}`);
    } finally {
        server.close();
    }
}

test("mọi phản hồi có header bảo mật (CSP, chống iframe, nosniff); HSTS chỉ khi HTTPS", () => withApp({}, async base => {
    const res = await fetch(`${base}/api/khong-ton-tai`);
    assert.equal(res.status, 404);
    const csp = res.headers.get("content-security-policy");
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /script-src 'self'(;|$)/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(res.headers.get("strict-transport-security"), null);
}));

test("chống CSRF: request ghi dữ liệu từ trang web khác bị chặn, cùng địa chỉ thì được xử lý", () => withApp({}, async base => {
    const url = `${base}/api/auth/logout`;
    const foreign = await fetch(url, { method: "POST", headers: { Origin: "https://trang-la.example" } });
    assert.equal(foreign.status, 403);
    const sandboxed = await fetch(url, { method: "POST", headers: { Origin: "null" } });
    assert.equal(sandboxed.status, 403);

    assert.equal((await fetch(url, { method: "POST", headers: { Origin: base } })).status, 200);
    // Cùng host nhưng khác giao thức (sau proxy HTTPS) vẫn là chính trang này.
    assert.equal((await fetch(url, { method: "POST", headers: { Origin: base.replace("http:", "https:") } })).status, 200);
    // Không có Origin: không đến từ trình duyệt (Postman, curl) nên không bị chặn.
    assert.equal((await fetch(url, { method: "POST" })).status, 200);
    // GET không đổi dữ liệu nên không cần kiểm tra Origin.
    assert.equal((await fetch(`${base}/api/khong-ton-tai`, { headers: { Origin: "https://trang-la.example" } })).status, 404);
}));

test("giới hạn chung số request cho /api: vượt giới hạn trả 429 kèm Retry-After", () => withApp({ apiRateLimit: 3 }, async base => {
    for (let i = 1; i <= 3; i++) {
        const res = await fetch(`${base}/api/khong-ton-tai`);
        assert.equal(res.status, 404);
        assert.equal(res.headers.get("ratelimit-remaining"), String(3 - i));
    }
    const blocked = await fetch(`${base}/api/khong-ton-tai`);
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
    assert.match((await blocked.json()).message, /quá nhiều yêu cầu/);
}));

test("bộ giới hạn request đếm lại từ đầu khi hết khung thời gian", () => {
    let clock = 0;
    const limiter = createRequestLimiter({ max: 1, windowMs: 1000, now: () => clock });
    const run = () => {
        let status = 200;
        const res = { set() {}, status(code) { status = code; return { json() {} }; } };
        limiter({ ip: "1.2.3.4" }, res, () => {});
        return status;
    };
    assert.equal(run(), 200);
    assert.equal(run(), 429);
    clock = 1000;
    assert.equal(run(), 200);
});
