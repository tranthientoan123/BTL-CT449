const test = require("node:test");
const assert = require("node:assert/strict");
const { createLoginLimiter } = require("../utils/rateLimit");
const { removeOperatorKeys, escapeRegex } = require("../utils/sanitize");
const { classifyDueDate } = require("../utils/loanReminders");
const { normalizePhone } = require("../utils/auth");
const { validateReaderProfile } = require("../utils/readerProfile");
const { getLoanStatus } = require("../controllers/muonSachController");

test("login limiter blocks after 5 failures and unblocks after the window", () => {
    let now = 0;
    const limiter = createLoginLimiter({ maxAttempts: 5, windowMs: 1000, now: () => now });
    for (let i = 0; i < 5; i += 1) {
        assert.equal(limiter.retryAfter("ip", "User@Mail"), 0);
        limiter.recordFailure("ip", "user@mail");
    }
    assert.ok(limiter.retryAfter("ip", "USER@mail") > 0);
    assert.equal(limiter.retryAfter("other-ip", "user@mail"), 0);
    now = 1000;
    assert.equal(limiter.retryAfter("ip", "user@mail"), 0);
});

test("removeOperatorKeys strips Mongo operators at any depth", () => {
    assert.deepEqual(
        removeOperatorKeys({ email: { $gt: "" }, a: [{ "b.c": 1, d: 2 }], ok: "x" }),
        { email: {}, a: [{ d: 2 }], ok: "x" }
    );
    assert.equal(escapeRegex("a.b*(c)"), "a\\.b\\*\\(c\\)");
});

test("removeOperatorKeys strips HTML/script tags but keeps passwords and plain comparisons", () => {
    assert.deepEqual(
        removeOperatorKeys({
            tenSach: "<script>alert(1)</script>Dế Mèn",
            moTa: "<img src=x onerror=alert(1)>Hay <b>lắm</b>",
            ghiChu: "<scr<script>ipt>x",
            soSanh: "a < b và 5 > 3",
            tags: ["<i>a</i>", "b"],
            password: "<Mat>Khau123",
            matKhauMoi: "<x>y</x>"
        }),
        {
            tenSach: "alert(1)Dế Mèn",
            moTa: "Hay lắm",
            ghiChu: "ipt>x",
            soSanh: "a < b và 5 > 3",
            tags: ["a", "b"],
            password: "<Mat>Khau123",
            matKhauMoi: "<x>y</x>"
        }
    );
});

test("normalizePhone accepts only 10–11 digit numbers", () => {
    assert.equal(normalizePhone("0900 000 001"), "0900000001");
    assert.equal(normalizePhone("090.000.0001"), "0900000001");
    assert.equal(normalizePhone("+84 900 000 001"), "0900000001");
    assert.equal(normalizePhone("02923123456"), "02923123456");
    assert.equal(normalizePhone("123456789"), null);
    assert.equal(normalizePhone("012345678901"), null);
    assert.equal(normalizePhone("09abc00001"), null);
});

test("classifyDueDate distinguishes overdue, due soon and not yet due", () => {
    const now = new Date(2026, 10, 28, 15, 0);
    assert.equal(classifyDueDate(new Date(2026, 10, 27), now), "quaHan");
    assert.equal(classifyDueDate(new Date(2026, 10, 28), now), "sapDenHan");
    assert.equal(classifyDueDate(new Date(2026, 10, 30), now), "sapDenHan");
    assert.equal(classifyDueDate(new Date(2026, 11, 1), now), null);
    assert.equal(classifyDueDate(null, now), null);
});

test("getLoanStatus follows request → approve → pickup → return", () => {
    const today = new Date(2026, 10, 28);
    assert.equal(getLoanStatus({ trangThaiDuyet: "choDuyet" }, today), "choDuyet");
    assert.equal(getLoanStatus({ trangThaiDuyet: "tuChoi" }, today), "tuChoi");
    assert.equal(getLoanStatus({ trangThaiDuyet: "daDuyet" }, today), "choNhanSach");
    const onLoan = { trangThaiDuyet: "daDuyet", ngayNhan: new Date(2026, 10, 20) };
    assert.equal(getLoanStatus({ ...onLoan, ngayHenTra: new Date(2026, 10, 28) }, today), "dangMuon");
    assert.equal(getLoanStatus({ ...onLoan, ngayHenTra: new Date(2026, 10, 27) }, today), "quaHan");
    assert.equal(getLoanStatus({ ...onLoan, ngayTra: new Date(2026, 10, 27) }, today), "daTra");
});

test("5xx responses hide error details only in production", t => {
    const { hideServerErrorDetails } = require("../app");
    t.mock.method(console, "error", () => {});
    const previous = process.env.NODE_ENV;
    t.after(() => { process.env.NODE_ENV = previous; });

    function respond(statusCode, body) {
        let sent;
        const res = { statusCode, json: value => { sent = value; return value; } };
        hideServerErrorDetails({ method: "GET", originalUrl: "/x" }, res, () => {});
        res.json(body);
        return sent;
    }

    process.env.NODE_ENV = "production";
    assert.deepEqual(respond(500, { message: "Lỗi", error: "collection xyz" }), { message: "Lỗi" });
    assert.deepEqual(respond(400, { message: "Sai", error: "chi tiết" }), { message: "Sai", error: "chi tiết" });
    process.env.NODE_ENV = "development";
    assert.deepEqual(respond(500, { message: "Lỗi", error: "x" }), { message: "Lỗi", error: "x" });
});

test("validateReaderProfile requires names and checks gender, email, phone, birth date", () => {
    assert.ok(validateReaderProfile({ ten: "An" }).error);
    assert.ok(validateReaderProfile({ hoLot: "Lê", ten: "An", phai: "male" }).error);
    assert.ok(validateReaderProfile({ hoLot: "Lê", ten: "An", email: "sai" }).error);
    assert.ok(validateReaderProfile({ hoLot: "Lê", ten: "An", dienThoai: "12" }).error);
    assert.ok(validateReaderProfile({ hoLot: "Lê", ten: "An", ngaySinh: "2999-01-01" }).error);

    const ok = validateReaderProfile({
        hoLot: " Lê ", ten: "An", phai: "Nữ", email: "A@B.vn", dienThoai: "0900 000 001"
    });
    assert.equal(ok.error, undefined);
    assert.equal(ok.values.hoLot, "Lê");
    assert.equal(ok.email, "a@b.vn");
    assert.equal(ok.soDienThoai, "0900000001");
});

test("holdDeadline: 24 giờ từ 0 giờ ngày hẹn nhận, hoặc từ lúc duyệt nếu duyệt muộn hơn", () => {
    const { holdDeadline } = require("../utils/pickupHolds");
    const approvedAt = new Date(2026, 10, 29, 15, 30);
    assert.equal(holdDeadline(new Date(2026, 11, 2), approvedAt).getTime(), new Date(2026, 11, 3).getTime());
    assert.equal(holdDeadline(new Date(2026, 10, 29), approvedAt).getTime(), new Date(2026, 10, 30, 15, 30).getTime());
    assert.equal(holdDeadline(new Date(2026, 10, 27), approvedAt).getTime(), new Date(2026, 10, 30, 15, 30).getTime());
});

// Tài khoản giả có get/set/save như document Mongoose, ghi lại các lần lưu để kiểm tra.
function fakeAccount(values) {
    const saved = [];
    return {
        saved,
        get: key => values[key],
        set: changes => Object.assign(values, changes),
        save: async () => saved.push({ ...values })
    };
}

test("saveAccountAndProfile lưu tài khoản rồi hồ sơ", async () => {
    const { saveAccountAndProfile } = require("../utils/auth");
    const account = fakeAccount({ email: "cu@a.vn", soDienThoai: "0900000001" });
    let profileSaved = false;
    await saveAccountAndProfile(account, { email: "moi@a.vn" }, { save: async () => { profileSaved = true; } });
    assert.equal(account.get("email"), "moi@a.vn");
    assert.equal(account.saved.length, 1);
    assert.ok(profileSaved);
});

test("saveAccountAndProfile trả tài khoản về giá trị cũ khi lưu hồ sơ lỗi", async () => {
    const { saveAccountAndProfile } = require("../utils/auth");
    const account = fakeAccount({ email: "cu@a.vn", soDienThoai: "0900000001" });
    const failingProfile = { save: async () => { throw new Error("lỗi lưu hồ sơ"); } };
    await assert.rejects(
        saveAccountAndProfile(account, { email: "moi@a.vn", soDienThoai: undefined }, failingProfile),
        /lỗi lưu hồ sơ/
    );
    assert.equal(account.get("email"), "cu@a.vn");
    assert.equal(account.get("soDienThoai"), "0900000001");
    assert.deepEqual(account.saved.at(-1), { email: "cu@a.vn", soDienThoai: "0900000001" });
});

test("summarizeFines: hạn nộp 7 ngày theo ngày trả hoặc hạn giữ chỗ; chỉ khoản quá hạn mới khóa", () => {
    const { summarizeFines, fineDeadline } = require("../utils/borrowRules");
    const today = new Date(2026, 11, 20);
    const status = summarizeFines([
        { tongTienPhat: 20000, ngayTra: new Date(2026, 11, 12, 15, 30) },      // hạn hết ngày 19/12 -> quá hạn
        { tongTienPhat: 5000, ngayTra: null, hanGiuCho: new Date(2026, 11, 13, 9) }, // không đến nhận, hạn 20/12 -> còn hạn
        { tongTienPhat: 10000, ngayTra: new Date(2026, 11, 18) }               // hạn 25/12
    ], today);
    assert.equal(status.tongNo, 35000);
    assert.equal(status.noQuaHan, 20000);
    assert.equal(status.locked, true);
    assert.equal(status.hanNopGanNhat.getTime(), new Date(2026, 11, 20).getTime());
    assert.equal(summarizeFines([], today).locked, false);
    assert.equal(fineDeadline({ trangThaiPhat: "daThanhToan", ngayTra: today }), null);
});
