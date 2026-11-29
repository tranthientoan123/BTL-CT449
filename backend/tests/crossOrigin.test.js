const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { allowedOrigins, sessionCookieOptions, corsMiddleware, rejectForeignOrigin } = require("../utils/crossOrigin");

const PAGES = "https://tranthientoan123.github.io";

// Chạy một app Express nhỏ dùng hai middleware CORS/CSRF, gọi fn(baseUrl) rồi tắt server.
async function withServer(fn) {
    const app = express();
    app.use(corsMiddleware([PAGES]));
    app.use(rejectForeignOrigin([PAGES]));
    app.all("/api/thu", (req, res) => res.json({ ok: true }));
    const server = app.listen(0);
    await new Promise(resolve => server.once("listening", resolve));
    try {
        await fn(`http://127.0.0.1:${server.address().port}`);
    } finally {
        server.close();
    }
}

test("allowedOrigins đọc CORS_ORIGINS, bỏ khoảng trắng và dấu / ở cuối", () => {
    const old = process.env.CORS_ORIGINS;
    process.env.CORS_ORIGINS = ` ${PAGES}/ , http://localhost:5173 ,`;
    try {
        assert.deepEqual(allowedOrigins(), [PAGES, "http://localhost:5173"]);
    } finally {
        if (old === undefined) delete process.env.CORS_ORIGINS;
        else process.env.CORS_ORIGINS = old;
    }
});

test("cookie phiên dùng SameSite=None; Secure khi có CORS_ORIGINS, ngược lại giữ lax", () => {
    const old = process.env.CORS_ORIGINS;
    try {
        delete process.env.CORS_ORIGINS;
        assert.equal(sessionCookieOptions().sameSite, "lax");
        process.env.CORS_ORIGINS = PAGES;
        assert.deepEqual(sessionCookieOptions(), { httpOnly: true, sameSite: "none", secure: true });
    } finally {
        if (old === undefined) delete process.env.CORS_ORIGINS;
        else process.env.CORS_ORIGINS = old;
    }
});

test("origin được phép nhận header CORS và preflight trả 204", () => withServer(async base => {
    const preflight = await fetch(`${base}/api/thu`, {
        method: "OPTIONS",
        headers: { Origin: PAGES, "Access-Control-Request-Method": "POST" }
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), PAGES);
    assert.equal(preflight.headers.get("access-control-allow-credentials"), "true");

    const post = await fetch(`${base}/api/thu`, { method: "POST", headers: { Origin: PAGES } });
    assert.equal(post.status, 200);
    assert.equal(post.headers.get("access-control-allow-origin"), PAGES);
}));

test("origin lạ không nhận header CORS và bị chặn khi ghi dữ liệu", () => withServer(async base => {
    const evil = "https://trang-la.example";
    const get = await fetch(`${base}/api/thu`, { headers: { Origin: evil } });
    assert.equal(get.status, 200);
    assert.equal(get.headers.get("access-control-allow-origin"), null);

    const post = await fetch(`${base}/api/thu`, { method: "POST", headers: { Origin: evil } });
    assert.equal(post.status, 403);

    // Request không có Origin (vd. gọi từ công cụ dòng lệnh) và request cùng địa chỉ vẫn được xử lý.
    assert.equal((await fetch(`${base}/api/thu`, { method: "POST" })).status, 200);
    assert.equal((await fetch(`${base}/api/thu`, { method: "POST", headers: { Origin: base } })).status, 200);
}));
