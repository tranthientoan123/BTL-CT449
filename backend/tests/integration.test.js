// Kiểm thử tích hợp toàn bộ luồng nghiệp vụ qua HTTP trên một database MongoDB tạm.
// Dùng MONGODB_TEST_URI nếu có; mặc định mongodb://127.0.0.1:27017. Tự bỏ qua khi không kết nối được.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Ảnh tải lên trong kiểm thử được ghi vào thư mục tạm, không đụng tới backend/uploads.
const UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "qltv-upload-test-"));
process.env.UPLOAD_DIR = UPLOAD_DIR;
process.env.NODE_ENV = "test";
const { outbox } = require("../utils/mailer");

const session = require("express-session");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const createApp = require("../app");
const TaiKhoan = require("../models/TaiKhoan");
const ChiTietMuon = require("../models/ChiTietMuon");
const ThongBao = require("../models/ThongBao");
const { runLoanReminders } = require("../utils/loanReminders");
const { runPickupHolds } = require("../utils/pickupHolds");

const BASE_URI = (process.env.MONGODB_TEST_URI || "mongodb://127.0.0.1:27017").replace(/\/$/, "");
const DB_NAME = `QLTV_test_${Date.now()}_${process.pid}`;

// Ảnh PNG tối thiểu (đúng chữ ký tệp) dùng làm ảnh bìa khi tạo sách.
const SAMPLE_PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 7)]);
const SAMPLE_COVER = { bytes: SAMPLE_PNG, name: "bia.png", type: "image/png" };

// Ngày cách hôm nay `offsetDays` ngày, dạng "yyyy-mm-dd" như frontend gửi lên.
function dateOnly(offsetDays = 0) {
    const date = new Date();
    date.setDate(date.getDate() + offsetDays);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

// Mốc 0 giờ của ngày cách hôm nay `offsetDays` ngày.
function localMidnight(offsetDays = 0) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + offsetDays);
    return date;
}

// Client HTTP đơn giản có giữ cookie phiên.
function createClient(baseUrl) {
    let cookie = "";
    // Gửi request JSON tới server kiểm thử, tự giữ cookie phiên giữa các lần gọi.
    async function request(method, urlPath, body) {
        const response = await fetch(`${baseUrl}${urlPath}`, {
            method,
            headers: {
                "Content-Type": "application/json",
                ...(cookie ? { Cookie: cookie } : {})
            },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        const setCookie = response.headers.get("set-cookie");
        if (setCookie) cookie = setCookie.split(";")[0];
        const text = await response.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = text; }
        return { status: response.status, data };
    }
    // Gửi request multipart (kèm file ảnh ở trường "anh") tới server kiểm thử.
    async function upload(method, urlPath, files, fields = {}) {
        const form = new FormData();
        for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
        for (const file of files) {
            form.append("anh", new Blob([file.bytes], { type: file.type }), file.name);
        }
        const response = await fetch(`${baseUrl}${urlPath}`, {
            method,
            headers: cookie ? { Cookie: cookie } : {},
            body: form
        });
        return { status: response.status, data: await response.json() };
    }
    return {
        upload,
        get: urlPath => request("GET", urlPath),
        post: (urlPath, body) => request("POST", urlPath, body ?? {}),
        put: (urlPath, body) => request("PUT", urlPath, body ?? {}),
        del: (urlPath, body) => request("DELETE", urlPath, body),
        login: (identifier, password) => request("POST", "/api/auth/login", { identifier, password })
    };
}

test("luồng nghiệp vụ mượn – trả đầy đủ", { timeout: 60000 }, async t => {
    try {
        await mongoose.connect(`${BASE_URI}/${DB_NAME}`, { serverSelectionTimeoutMS: 2000 });
    } catch {
        t.skip("Không kết nối được MongoDB để chạy kiểm thử tích hợp");
        return;
    }
    await ThongBao.init();

    const app = createApp({
        sessionSecret: "integration-test-secret-0123456789abcdef",
        sessionStore: new session.MemoryStore()
    });
    const server = app.listen(0);
    await new Promise(resolve => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    t.after(async () => {
        server.close();
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
        fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
    });

    await TaiKhoan.create({
        email: "admin@test.local",
        passwordHash: await bcrypt.hash("admin-password", 4),
        vaiTro: "admin"
    });

    const admin = createClient(baseUrl);
    const reader1 = createClient(baseUrl);
    const reader2 = createClient(baseUrl);
    let bookA;
    let bookB;
    let reader1Id;
    let loan1;
    let loan2;
    let staffId;

    await t.test("đăng nhập admin và chặn NoSQL injection", async () => {
        const injected = await admin.post("/api/auth/login", {
            identifier: { $gt: "" },
            password: "x"
        });
        assert.equal(injected.status, 401);
        assert.equal((await admin.get("/api/sach/%E0%A4%A")).status, 400);
        const login = await admin.login("admin@test.local", "admin-password");
        assert.equal(login.status, 200);
    });

    await t.test("tạo nhà xuất bản và sách; dữ liệu sai trả 400", async () => {
        const nxb = await admin.post("/api/nha-xuat-ban", { tenNXB: "NXB Kiểm Thử" });
        assert.equal(nxb.status, 201);
        const booksDir = path.join(UPLOAD_DIR, "books");
        const imageCount = () => (fs.existsSync(booksDir) ? fs.readdirSync(booksDir).length : 0);

        // Ảnh bìa là bắt buộc: gửi JSON hoặc multipart không có ảnh đều bị từ chối.
        const noCoverJson = await admin.post("/api/sach", {
            tenSach: "Thiếu ảnh", donGia: 1000, soQuyen: 1, nhaXuatBanId: nxb.data._id
        });
        assert.equal(noCoverJson.status, 400);
        assert.match(noCoverJson.data.message, /ảnh bìa/);
        const noCoverForm = await admin.upload("POST", "/api/sach", [], {
            tenSach: "Thiếu ảnh", donGia: 1000, soQuyen: 1, nhaXuatBanId: nxb.data._id
        });
        assert.equal(noCoverForm.status, 400);

        // Dữ liệu sai: trả 400 và không để lại file ảnh.
        const before = imageCount();
        const invalid = await admin.upload("POST", "/api/sach", [SAMPLE_COVER], {
            tenSach: "Sai", donGia: -1, soQuyen: 1, nhaXuatBanId: nxb.data._id
        });
        assert.equal(invalid.status, 400);
        const fakeCover = await admin.upload("POST", "/api/sach", [{ bytes: Buffer.from("khong phai anh"), name: "x.png", type: "image/png" }], {
            tenSach: "Ảnh giả", donGia: 1000, soQuyen: 1, nhaXuatBanId: nxb.data._id
        });
        assert.equal(fakeCover.status, 400);
        assert.equal(imageCount(), before, "dữ liệu sai không được để lại file ảnh");
        const injected = await admin.upload("POST", "/api/sach", [SAMPLE_COVER], {
            tenSach: "Chèn toán tử", donGia: 1000, soQuyen: 1, "nhaXuatBanId[$ne]": "x"
        });
        assert.equal(injected.status, 400);

        const created = await admin.upload("POST", "/api/sach", [SAMPLE_COVER], {
            tenSach: "Lập trình Node", donGia: 50000, soQuyen: 1, nhaXuatBanId: nxb.data._id, viTri: ""
        });
        assert.equal(created.status, 201);
        assert.match(created.data.anhBia, /^\/uploads\/books\/.+\.png$/);
        assert.ok(fs.existsSync(path.join(booksDir, path.basename(created.data.anhBia))));
        bookA = created.data;
        bookB = (await admin.upload("POST", "/api/sach", [SAMPLE_COVER], {
            tenSach: "Sách đã hết", donGia: 30000, soQuyen: 0, nhaXuatBanId: nxb.data._id
        })).data;
        assert.ok(bookA._id && bookB._id && bookA.maSach !== bookB.maSach);

        const nhanVien = await admin.post("/api/nhan-vien", {
            hoTenNV: "Nhân Viên A", email: "nv@test.local", password: "staff-password"
        });
        assert.equal(nhanVien.status, 201);
        staffId = nhanVien.data._id;
    });

    await t.test("đăng ký độc giả kiểm tra dữ liệu hồ sơ", async () => {
        const invalid = await reader1.post("/api/auth/register", {
            hoLot: "Nguyễn", ten: "An", email: "r1@test.local", password: "password1", phai: "male"
        });
        assert.equal(invalid.status, 400);
        const ok1 = await reader1.post("/api/auth/register", {
            hoLot: "Nguyễn", ten: "An", email: "r1@test.local", password: "password1", phai: "Nam"
        });
        assert.equal(ok1.status, 201);
        const ok2 = await reader2.post("/api/auth/register", {
            hoLot: "Trần", ten: "Bình", soDienThoai: "0900000002", password: "password2"
        });
        assert.equal(ok2.status, 201);
        reader1Id = (await reader1.get("/api/auth/ho-so")).data.hoSo._id;
    });

    await t.test("tìm kiếm và phân trang sách", async () => {
        const all = await reader1.get("/api/sach");
        assert.ok(Array.isArray(all.data));
        const page = await reader1.get("/api/sach?q=node&page=1&limit=5");
        assert.equal(page.status, 200);
        assert.equal(page.data.total, 1);
        assert.equal(page.data.items[0].tenSach, "Lập trình Node");
        assert.equal(page.data.items[0].soCoTheMuon, 1);
        const inStock = await reader1.get("/api/sach?conSach=true&page=1");
        assert.equal(inStock.data.total, 1);
    });

    await t.test("gửi yêu cầu: chặn sách hết và yêu cầu trùng", async () => {
        const outOfStock = await reader1.post("/api/muon-sach", { sachIds: [bookB._id], ngayMuon: dateOnly() });
        assert.equal(outOfStock.status, 409);
        // Hạn trả dự kiến (FR-C2) phải sau ngày hẹn nhận và tối đa 14 ngày.
        const tooLong = await reader1.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly(), hanTraDuKien: dateOnly(15) });
        assert.equal(tooLong.status, 400);
        // Ngày hẹn nhận tối đa 7 ngày kể từ hôm nay để phiếu đã duyệt không giữ chỗ sách quá lâu.
        const tooFar = await reader1.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly(8) });
        assert.equal(tooFar.status, 400);
        const created = await reader1.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly(), hanTraDuKien: dateOnly(7) });
        assert.equal(created.status, 201);
        assert.equal(new Date(created.data.hanTraDuKien).getTime(), localMidnight(7).getTime());
        loan1 = created.data._id;
        assert.match(created.data.maPhieu, /^PM\d{3,}$/, "phiếu mới phải có mã PM...");
        const listed = (await reader1.get("/api/muon-sach")).data.find(item => item._id === loan1);
        assert.equal(listed.maPhieu, created.data.maPhieu);
        const duplicate = await reader1.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly() });
        assert.equal(duplicate.status, 409);
        const other = await reader2.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly() });
        assert.equal(other.status, 201);
        loan2 = other.data._id;

        const adminInbox = await admin.get("/api/thong-bao");
        assert.ok(adminInbox.data.items.some(item => item.loai === "yeuCauMoi"));
    });

    await t.test("duyệt kiểm tra tồn kho", async () => {
        assert.equal((await admin.put(`/api/muon-sach/${loan1}/duyet`)).status, 200);
        // Quyển duy nhất của sách A đã được giữ chỗ: bộ lọc "còn sách" không còn trả sách A.
        const stillAvailable = await reader1.get("/api/sach?conSach=true");
        assert.ok(!stillAvailable.data.some(book => String(book._id) === String(bookA._id)));
        const noStock = await admin.put(`/api/muon-sach/${loan2}/duyet`);
        assert.equal(noStock.status, 409);
        assert.equal(noStock.data.code, "OUT_OF_STOCK");
        const book = await reader1.get(`/api/sach/${bookA._id}`);
        assert.equal(book.data.soDatTruoc, 1);
        assert.equal(book.data.soCoTheMuon, 0);
    });

    await t.test("nhận sách, gia hạn bị chặn khi có người chờ rồi gia hạn được", async () => {
        // Không nhập hạn trả: dùng hạn trả dự kiến độc giả đã chọn (7 ngày).
        const pickup = await admin.put(`/api/muon-sach/${loan1}/nhan`, { nhanVienId: staffId });
        assert.equal(pickup.status, 200);
        assert.equal(new Date(pickup.data.ngayHenTra).getTime(), localMidnight(7).getTime());

        const blocked = await reader1.put(`/api/muon-sach/${loan1}/gia-han`);
        assert.equal(blocked.status, 409);

        const rejected = await admin.put(`/api/muon-sach/${loan2}/tu-choi`, { lyDoTuChoi: "Hết sách" });
        assert.equal(rejected.status, 200);
        const reader2Inbox = await reader2.get("/api/thong-bao");
        assert.ok(reader2Inbox.data.items.some(item => item.loai === "tuChoi" && item.noiDung.includes("Hết sách")));

        const renewed = await reader1.put(`/api/muon-sach/${loan1}/gia-han`);
        assert.equal(renewed.status, 200);
        assert.equal(new Date(renewed.data.ngayHenTra).getTime(), localMidnight(21).getTime());

        const loan = await reader1.get(`/api/muon-sach/${loan1}`);
        assert.equal(loan.data.trangThai, "dangMuon");
    });

    await t.test("tác vụ nền nhắc quá hạn không gửi trùng", async () => {
        await ChiTietMuon.updateOne({ _id: loan1 }, { $set: { ngayHenTra: localMidnight(-1) } });
        const first = await runLoanReminders();
        assert.equal(first.quaHan, 1);
        const second = await runLoanReminders();
        assert.equal(second.quaHan, 0);
        const loan = await reader1.get(`/api/muon-sach/${loan1}`);
        assert.equal(loan.data.trangThai, "quaHan");
    });

    await t.test("trả sách trễ tính phạt, thanh toán phạt", async () => {
        const returned = await admin.put(`/api/muon-sach/${loan1}/tra`, { ngayTra: dateOnly(), tinhTrangSach: "tot" });
        assert.equal(returned.status, 200);
        assert.equal(returned.data.tongTienPhat, 10000);
        assert.equal(returned.data.trangThaiPhat, "chuaThanhToan");

        const readers = await admin.get("/api/doc-gia");
        const r1 = readers.data.find(item => item._id === reader1Id);
        assert.equal(r1.tienPhatChuaThanhToan, 10000);
        assert.equal(r1.soSachDangMuon, 0);

        assert.equal((await admin.del(`/api/muon-sach/${loan1}`)).status, 409);
        assert.equal((await reader1.put(`/api/muon-sach/${loan1}/thanh-toan-phat`)).status, 403);
        const paid = await admin.put(`/api/muon-sach/${loan1}/thanh-toan-phat`);
        assert.equal(paid.status, 200);
        assert.equal(paid.data.trangThaiPhat, "daThanhToan");
        assert.equal((await admin.put(`/api/muon-sach/${loan1}/thanh-toan-phat`)).status, 409);
    });

    await t.test("thống kê dashboard", async () => {
        assert.equal((await reader1.get("/api/thong-ke")).status, 403);
        const stats = await admin.get("/api/thong-ke");
        assert.equal(stats.status, 200);
        assert.equal(stats.data.tongQuan.tongDauSach, 2);
        assert.equal(stats.data.muonTra.daTra, 1);
        assert.equal(stats.data.tienPhat.daThanhToan, 10000);
        assert.equal(stats.data.topSach[0].tenSach, "Lập trình Node");
        assert.equal(stats.data.theoThang.length, 6);
        assert.equal(stats.data.hoatDongGanDay.traGanDay.length, 1);
        // Theo thể loại: tổng số đầu sách bằng số sách, tổng lượt mượn bằng tổng lượt của top sách.
        const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
        assert.equal(sum(stats.data.theoTheLoai, "soDauSach"), 2);
        assert.equal(sum(stats.data.theoTheLoai, "luotMuon"), sum(stats.data.topSach, "luotMuon"));
        assert.ok(stats.data.topSach[0].anhBia, "top sách có ảnh bìa để hiển thị");
    });

    await t.test("giữ chỗ 24 giờ: nhắc trước, quá hạn tự hủy, nhả sách và phạt 5.000 đ", async () => {
        const request = await reader2.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly() });
        assert.equal(request.status, 201);
        const id = request.data._id;
        const before = Date.now();
        const approved = await admin.put(`/api/muon-sach/${id}/duyet`);
        assert.equal(approved.status, 200);
        const deadline = new Date(approved.data.hanGiuCho).getTime();
        assert.ok(deadline >= before + 24 * 3600e3 - 1000 && deadline <= Date.now() + 24 * 3600e3, "hạn giữ chỗ = lúc duyệt + 24 giờ");
        assert.equal((await reader1.get(`/api/sach/${bookA._id}`)).data.soCoTheMuon, 0);

        // Còn dưới 6 giờ: nhắc một lần.
        await ChiTietMuon.updateOne({ _id: id }, { $set: { hanGiuCho: new Date(Date.now() + 2 * 3600e3) } });
        assert.equal((await runPickupHolds()).nhacNho, 1);
        assert.equal((await runPickupHolds()).nhacNho, 0);

        // Quá hạn: phiếu tự hủy, sách được nhả, độc giả bị phạt, có thông báo.
        await ChiTietMuon.updateOne({ _id: id }, { $set: { hanGiuCho: new Date(Date.now() - 60e3) } });
        assert.equal((await runPickupHolds()).daHuy, 1);
        const expired = (await reader2.get(`/api/muon-sach/${id}`)).data;
        assert.equal(expired.trangThai, "quaHanNhan");
        assert.equal(expired.tienPhatKhongNhan, 5000);
        assert.equal(expired.tongTienPhat, 5000);
        assert.equal(expired.trangThaiPhat, "chuaThanhToan");
        assert.equal((await reader1.get(`/api/sach/${bookA._id}`)).data.soCoTheMuon, 1);
        const inbox = (await reader2.get("/api/thong-bao")).data.items;
        assert.ok(inbox.some(item => item.loai === "sapHetGiuCho"));
        assert.ok(inbox.some(item => item.loai === "quaHanNhan" && item.noiDung.includes("5.000")));
        assert.equal((await admin.get("/api/thong-ke")).data.muonTra.quaHanNhan, 1);
        assert.equal((await admin.put(`/api/muon-sach/${id}/nhan`, { nhanVienId: staffId })).status, 409);
        // Còn nợ phạt thì không hủy được phiếu; thanh toán xong mới được.
        assert.equal((await reader2.del(`/api/muon-sach/${id}`)).status, 409);

        // Phiếu quá hạn nhận không chặn độc giả gửi yêu cầu mới cho cùng sách.
        // Phiếu đã duyệt chưa có hạn giữ chỗ (dữ liệu cũ) được cho thêm 24 giờ thay vì bị phạt ngay.
        const again = await reader2.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly() });
        assert.equal(again.status, 201);
        assert.equal((await admin.put(`/api/muon-sach/${again.data._id}/duyet`)).status, 200);
        await ChiTietMuon.updateOne({ _id: again.data._id }, { $set: { hanGiuCho: null } });
        assert.equal((await runPickupHolds()).daHuy, 0);
        const backfilled = await ChiTietMuon.findById(again.data._id).lean();
        assert.ok(backfilled.hanGiuCho > new Date(Date.now() + 23 * 3600e3));

        // Nhân viên giao sách khi đã quá hạn (tác vụ nền chưa kịp chạy): bị chặn và phiếu bị hủy ngay.
        await ChiTietMuon.updateOne({ _id: again.data._id }, { $set: { hanGiuCho: new Date(Date.now() - 60e3) } });
        assert.equal((await admin.put(`/api/muon-sach/${again.data._id}/nhan`, { nhanVienId: staffId })).status, 409);
        assert.equal((await reader2.get(`/api/muon-sach/${again.data._id}`)).data.trangThai, "quaHanNhan");

        for (const loanId of [id, again.data._id]) {
            assert.equal((await admin.put(`/api/muon-sach/${loanId}/thanh-toan-phat`)).status, 200);
            assert.equal((await reader2.del(`/api/muon-sach/${loanId}`)).status, 200);
        }
    });

    await t.test("yêu cầu chờ duyệt đã qua ngày hẹn nhận bị tự từ chối, không phạt", async () => {
        const request = await reader2.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly() });
        assert.equal(request.status, 201);
        const id = request.data._id;
        // Còn trong ngày hẹn nhận: chưa bị từ chối.
        await runPickupHolds();
        assert.equal((await reader2.get(`/api/muon-sach/${id}`)).data.trangThai, "choDuyet");

        // Giả lập ngày hẹn nhận đã qua mà chưa ai duyệt.
        await ChiTietMuon.updateOne({ _id: id }, { $set: { ngayMuon: localMidnight(-1) } });
        assert.ok((await runPickupHolds()).daTuChoi >= 1);
        const rejected = (await reader2.get(`/api/muon-sach/${id}`)).data;
        assert.equal(rejected.trangThai, "tuChoi");
        assert.match(rejected.lyDoTuChoi, /chưa được duyệt/);
        assert.equal(rejected.trangThaiPhat, "khongCo");
        const inbox = (await reader2.get("/api/thong-bao")).data.items;
        assert.ok(inbox.some(item => item.chiTietMuonId === id && item.loai === "tuChoi"));
        assert.equal((await reader2.del(`/api/muon-sach/${id}`)).status, 200);
    });

    await t.test("id sai định dạng trả 404 thay vì lỗi máy chủ", async () => {
        assert.equal((await admin.put("/api/muon-sach/abc/nhan", {})).status, 404);
        assert.equal((await admin.put("/api/muon-sach/abc/tra", { ngayTra: dateOnly(), tinhTrangSach: "tot" })).status, 404);
        assert.equal((await admin.del("/api/muon-sach/abc")).status, 404);
        assert.equal((await admin.get("/api/nhan-vien/abc")).status, 404);
        assert.equal((await admin.put("/api/nhan-vien/abc", { hoTenNV: "A", email: "a@b.vn" })).status, 404);
    });

    await t.test("đánh giá sách: chỉ độc giả đã mượn được viết, thủ thư ẩn/hiện, chỉ admin xóa", async () => {
        const guest = createClient(baseUrl);
        const staff = createClient(baseUrl);
        assert.equal((await staff.login("nv@test.local", "staff-password")).status, 200);

        const empty = await guest.get(`/api/sach/${bookA._id}/danh-gia`);
        assert.equal(empty.status, 200);
        assert.equal(empty.data.soDanhGia, 0);
        assert.equal(empty.data.coTheDanhGia, false);
        assert.equal((await guest.get("/api/sach/abc/danh-gia")).status, 404);

        // Sách B chưa từng được độc giả 2 nhận nên không được đánh giá; số sao sai bị từ chối.
        assert.equal((await reader2.put(`/api/sach/${bookB._id}/danh-gia`, { soSao: 5 })).status, 403);
        assert.equal((await reader1.put(`/api/sach/${bookA._id}/danh-gia`, { soSao: 6 })).status, 400);
        assert.equal((await reader1.put(`/api/sach/${bookA._id}/danh-gia`, { soSao: 4.5 })).status, 400);

        // Độc giả 1 đã mượn sách A: viết rồi sửa đánh giá; thẻ HTML trong bình luận bị loại bỏ.
        const created = await reader1.put(`/api/sach/${bookA._id}/danh-gia`, { soSao: 4, binhLuan: "<b>Hay</b> lắm" });
        assert.equal(created.status, 201);
        assert.equal(created.data.danhGia.binhLuan, "Hay lắm");
        assert.equal(created.data.diemTrungBinh, 4);
        const edited = await reader1.put(`/api/sach/${bookA._id}/danh-gia`, { soSao: 5, binhLuan: "Rất hay" });
        assert.equal(edited.status, 200);
        assert.equal(edited.data.diemTrungBinh, 5);
        const reviewId = edited.data.danhGia._id;

        const mine = (await reader1.get(`/api/sach/${bookA._id}/danh-gia`)).data;
        assert.equal(mine.coTheDanhGia, true);
        assert.equal(mine.cuaToi.soSao, 5);
        assert.equal(mine.items.length, 1);
        assert.equal(mine.items[0].laCuaToi, true);
        assert.equal(mine.items[0].docGiaId, undefined, "không lộ id độc giả ra trang công khai");
        const book = (await guest.get(`/api/sach/${bookA._id}`)).data;
        assert.equal(book.diemTrungBinh, 5);
        assert.equal(book.soDanhGia, 1);

        // Quản lý: độc giả không xem được danh sách; ẩn phải có lý do; đánh giá ẩn không tính điểm.
        assert.equal((await reader1.get("/api/danh-gia")).status, 403);
        assert.equal((await staff.get("/api/danh-gia")).data.length, 1);
        assert.equal((await staff.put(`/api/danh-gia/${reviewId}/an`, { an: true })).status, 400);
        assert.equal((await staff.put(`/api/danh-gia/${reviewId}/an`, { an: true, lyDoAn: "Nội dung không phù hợp" })).status, 200);
        const hidden = (await guest.get(`/api/sach/${bookA._id}/danh-gia`)).data;
        assert.equal(hidden.items.length, 0);
        assert.equal(hidden.soDanhGia, 0);
        assert.equal((await reader1.get(`/api/sach/${bookA._id}/danh-gia`)).data.cuaToi.an, true);
        assert.equal((await staff.get("/api/danh-gia?trangThai=an")).data.length, 1);
        const inbox = (await reader1.get("/api/thong-bao")).data.items;
        assert.ok(inbox.some(item => item.loai === "danhGia" && item.noiDung.includes("không phù hợp")));
        assert.equal((await staff.put(`/api/danh-gia/${reviewId}/an`, { an: false })).status, 200);
        assert.equal((await guest.get(`/api/sach/${bookA._id}/danh-gia`)).data.soDanhGia, 1);

        // Thủ thư không được xóa; độc giả tự xóa đánh giá của mình; admin xóa đánh giá bất kỳ.
        assert.equal((await staff.del(`/api/danh-gia/${reviewId}`)).status, 403);
        assert.equal((await reader1.del(`/api/sach/${bookA._id}/danh-gia`)).status, 200);
        assert.equal((await reader1.del(`/api/sach/${bookA._id}/danh-gia`)).status, 404);
        assert.equal((await guest.get(`/api/sach/${bookA._id}`)).data.soDanhGia, 0);
        const again = await reader1.put(`/api/sach/${bookA._id}/danh-gia`, { soSao: 3 });
        assert.equal(again.status, 201);
        assert.equal((await admin.del(`/api/danh-gia/${again.data.danhGia._id}`)).status, 200);
        assert.equal((await guest.get(`/api/sach/${bookA._id}`)).data.diemTrungBinh, 0);
    });

    await t.test("trích dẫn: công khai chỉ thấy câu đang hiện, thủ thư thêm/sửa, chỉ admin xóa", async () => {
        const guest = createClient(baseUrl);
        assert.equal((await guest.get("/api/trich-dan/hom-nay")).data, null);
        assert.equal((await reader1.post("/api/trich-dan", { noiDung: "Câu của độc giả" })).status, 403);
        assert.equal((await admin.post("/api/trich-dan", { tacGia: "Thiếu nội dung" })).status, 400);
        assert.equal((await admin.post("/api/trich-dan", { noiDung: "x".repeat(501) })).status, 400);

        const shown = await admin.post("/api/trich-dan", { noiDung: "Sách là ngọn đèn sáng", tacGia: "Khuyết danh" });
        assert.equal(shown.status, 201);
        const hiddenQuote = await admin.post("/api/trich-dan", { noiDung: "Câu đang ẩn", hienThi: false });
        assert.equal(hiddenQuote.status, 201);

        assert.equal((await guest.get("/api/trich-dan")).data.length, 1);
        assert.equal((await reader1.get("/api/trich-dan?tatCa=true")).data.length, 1, "độc giả không xem được câu đang ẩn");
        assert.equal((await admin.get("/api/trich-dan?tatCa=true")).data.length, 2);
        const paged = (await guest.get("/api/trich-dan?page=1&limit=1&q=khuyết")).data;
        assert.equal(paged.total, 1);
        assert.equal(paged.items[0]._id, shown.data._id);
        assert.equal((await guest.get("/api/trich-dan?q=khongco")).data.length, 0);
        assert.equal((await guest.get("/api/trich-dan/hom-nay")).data._id, shown.data._id);
        assert.equal((await guest.get("/api/trich-dan/hom-nay?ngauNhien=true")).data._id, shown.data._id);

        const updated = await admin.put(`/api/trich-dan/${hiddenQuote.data._id}`, { noiDung: "Câu đã sửa", hienThi: true });
        assert.equal(updated.status, 200);
        assert.equal((await guest.get("/api/trich-dan")).data.length, 2);
        assert.equal((await admin.put("/api/trich-dan/abc", { noiDung: "x" })).status, 404);
        assert.equal((await reader1.del(`/api/trich-dan/${shown.data._id}`)).status, 403);
        assert.equal((await admin.del(`/api/trich-dan/${shown.data._id}`)).status, 200);
        assert.equal((await admin.del(`/api/trich-dan/${shown.data._id}`)).status, 404);
    });

    await t.test("trả sách ngay trong ngày nhận, kể cả khi ngày nhận được lưu kèm giờ phút", async () => {
        const request = await reader2.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly() });
        assert.equal(request.status, 201);
        const id = request.data._id;
        assert.equal((await admin.put(`/api/muon-sach/${id}/duyet`)).status, 200);
        assert.equal((await admin.put(`/api/muon-sach/${id}/nhan`, { nhanVienId: staffId })).status, 200);
        // Giả lập ngày nhận có giờ phút (10:30 hôm nay) như dữ liệu nhập từ nơi khác.
        const pickedAt = localMidnight(0);
        pickedAt.setHours(10, 30);
        await ChiTietMuon.updateOne({ _id: id }, { $set: { ngayNhan: pickedAt } });
        const returned = await admin.put(`/api/muon-sach/${id}/tra`, { ngayTra: dateOnly(), tinhTrangSach: "tot" });
        assert.equal(returned.status, 200);
        assert.equal(returned.data.tongTienPhat, 0);
        // Ngày trả trước ngày nhận vẫn bị từ chối.
        const again = await reader2.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly() });
        assert.equal((await admin.put(`/api/muon-sach/${again.data._id}/duyet`)).status, 200);
        assert.equal((await admin.put(`/api/muon-sach/${again.data._id}/nhan`, { nhanVienId: staffId })).status, 200);
        assert.equal((await admin.put(`/api/muon-sach/${again.data._id}/tra`, { ngayTra: dateOnly(-1), tinhTrangSach: "tot" })).status, 400);
        assert.equal((await admin.put(`/api/muon-sach/${again.data._id}/tra`, { ngayTra: dateOnly(), tinhTrangSach: "tot" })).status, 200);
    });

    await t.test("duyệt đồng thời quyển cuối cùng chỉ một phiếu thành công; không giảm kho dưới số đang giữ chỗ", async () => {
        const created = await admin.upload("POST", "/api/sach", [SAMPLE_COVER], {
            tenSach: "Sách còn một quyển", donGia: 20000, soQuyen: 1, nhaXuatBanId: bookA.nhaXuatBanId
        });
        assert.equal(created.status, 201);
        const lastCopy = created.data;
        const first = await reader1.post("/api/muon-sach", { sachIds: [lastCopy._id], ngayMuon: dateOnly() });
        const second = await reader2.post("/api/muon-sach", { sachIds: [lastCopy._id], ngayMuon: dateOnly() });
        assert.equal(first.status, 201);
        assert.equal(second.status, 201);

        // Hai nhân viên bấm duyệt cùng lúc: đúng một phiếu được giữ chỗ, phiếu kia trở lại "chờ duyệt".
        const results = await Promise.all([
            admin.put(`/api/muon-sach/${first.data._id}/duyet`),
            admin.put(`/api/muon-sach/${second.data._id}/duyet`)
        ]);
        assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
        const loser = results[0].status === 409 ? first : second;
        assert.equal(results.find(r => r.status === 409).data.code, "OUT_OF_STOCK");
        assert.equal((await admin.get(`/api/muon-sach/${loser.data._id}`)).data.trangThai, "choDuyet");
        assert.equal((await admin.get(`/api/sach/${lastCopy._id}`)).data.soDatTruoc, 1);

        // Đang có 1 phiếu giữ chỗ: không giảm số quyển trong kho xuống 0, giữ nguyên hoặc tăng thì được.
        const shrink = await admin.put(`/api/sach/${lastCopy._id}`, { soQuyen: 0 });
        assert.equal(shrink.status, 409);
        assert.match(shrink.data.message, /không được nhỏ hơn 1/);
        assert.equal((await admin.put(`/api/sach/${lastCopy._id}`, { soQuyen: 2 })).status, 200);
        // Thêm quyển rồi thì phiếu còn lại duyệt được.
        assert.equal((await admin.put(`/api/muon-sach/${loser.data._id}/duyet`)).status, 200);

        // Dọn: hủy hai yêu cầu (độc giả tự hủy phiếu chưa nhận sách) rồi xóa sách thử.
        assert.equal((await reader1.del(`/api/muon-sach/${first.data._id}`)).status, 200);
        assert.equal((await reader2.del(`/api/muon-sach/${second.data._id}`)).status, 200);
        assert.equal((await admin.del(`/api/sach/${lastCopy._id}`)).status, 200);
    });

    await t.test("tủ sách cá nhân: thêm, bỏ, giữ thứ tự, dọn khi sách bị xóa", async () => {
        const guest = createClient(baseUrl);
        assert.equal((await guest.get("/api/tu-sach")).status, 401);
        assert.equal((await admin.get("/api/tu-sach")).status, 403);

        assert.equal((await reader1.post(`/api/tu-sach/${bookA._id}`)).status, 201);
        assert.equal((await reader1.post(`/api/tu-sach/${bookA._id}`)).status, 200, "thêm lại sách đã có không lỗi");
        assert.equal((await reader1.post("/api/tu-sach/abc")).status, 404);
        assert.equal((await reader1.post(`/api/tu-sach/${new mongoose.Types.ObjectId()}`)).status, 404);
        assert.equal((await reader1.post(`/api/tu-sach/${bookB._id}`)).status, 201);

        const shelf = (await reader1.get("/api/tu-sach")).data;
        assert.deepEqual(shelf.map(book => book._id), [bookB._id, bookA._id], "sách mới thêm đứng trước");
        assert.ok("soCoTheMuon" in shelf[0]);
        assert.equal((await reader2.get("/api/tu-sach")).data.length, 0, "mỗi độc giả có tủ sách riêng");

        assert.equal((await reader1.del(`/api/tu-sach/${bookB._id}`)).status, 200);
        assert.equal((await reader1.del(`/api/tu-sach/${bookB._id}`)).status, 404);

        // Xóa sách thì sách tự biến mất khỏi tủ sách của độc giả.
        const temp = await admin.upload("POST", "/api/sach", [SAMPLE_COVER], {
            tenSach: "Sách tạm", donGia: 1000, soQuyen: 1, nhaXuatBanId: bookA.nhaXuatBanId
        });
        assert.equal(temp.status, 201);
        assert.equal((await reader1.post(`/api/tu-sach/${temp.data._id}`)).status, 201);
        assert.equal((await admin.del(`/api/sach/${temp.data._id}`)).status, 200);
        const afterDelete = await mongoose.model("DocGia").findById(reader1Id).lean();
        assert.deepEqual(afterDelete.tuSach.map(String), [String(bookA._id)]);
    });

    await t.test("hồ sơ và đổi mật khẩu", async () => {
        const updated = await reader1.put("/api/auth/ho-so", {
            hoLot: "Nguyễn Văn", ten: "An", email: "r1@test.local", diaChi: "Cần Thơ", phai: "Nam"
        });
        assert.equal(updated.status, 200);
        assert.equal(updated.data.hoSo.diaChi, "Cần Thơ");
        assert.equal((await admin.put("/api/auth/ho-so", { hoLot: "A", ten: "B" })).status, 403);

        assert.equal((await reader1.put("/api/auth/doi-mat-khau", { matKhauCu: "sai-mat-khau", matKhauMoi: "password-new" })).status, 400);
        assert.equal((await reader1.put("/api/auth/doi-mat-khau", { matKhauCu: "password1", matKhauMoi: "password-new" })).status, 200);
        assert.equal((await createClient(baseUrl).login("r1@test.local", "password1")).status, 401);
        assert.equal((await createClient(baseUrl).login("r1@test.local", "password-new")).status, 200);
    });

    await t.test("khóa và mở khóa tài khoản độc giả", async () => {
        const account = (await admin.get("/api/tai-khoan?vaiTro=docgia&q=r1@test.local")).data[0];
        const locked = await admin.put(`/api/tai-khoan/${account._id}/trang-thai`, { active: false });
        assert.equal(locked.status, 200);
        assert.equal((await reader1.get("/api/auth/me")).status, 401);
        assert.equal((await reader1.login("r1@test.local", "password-new")).status, 403);

        assert.equal((await admin.put(`/api/tai-khoan/${account._id}/trang-thai`, { active: true })).status, 200);
        assert.equal((await reader1.login("r1@test.local", "password-new")).status, 200);
    });

    await t.test("ghi nhớ đăng nhập: cookie 30 ngày hoặc cookie phiên", async () => {
        async function loginCookie(ghiNho) {
            const response = await fetch(`${baseUrl}/api/auth/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ identifier: "admin@test.local", password: "admin-password", ghiNho })
            });
            assert.equal(response.status, 200);
            return response.headers.get("set-cookie");
        }
        const remembered = await loginCookie(true);
        const expires = new Date(/Expires=([^;]+)/i.exec(remembered)[1]);
        assert.ok(expires - Date.now() > 29 * 24 * 60 * 60 * 1000);
        assert.doesNotMatch(await loginCookie(false), /Expires=/i);
    });

    await t.test("nhân viên tự cập nhật hồ sơ, không đổi được chức vụ", async () => {
        const staff = createClient(baseUrl);
        assert.equal((await staff.login("nv@test.local", "staff-password")).status, 200);
        const updated = await staff.put("/api/auth/ho-so", {
            hoTenNV: "Nhân Viên A Mới", email: "nv@test.local", soDienThoai: "0911111111",
            diaChi: "Cần Thơ", chucVu: "Giám đốc"
        });
        assert.equal(updated.status, 200);
        assert.equal(updated.data.hoSo.hoTenNV, "Nhân Viên A Mới");
        assert.notEqual(updated.data.hoSo.chucVu, "Giám đốc");
        assert.equal((await createClient(baseUrl).login("0911111111", "staff-password")).status, 200);
        assert.equal((await staff.put("/api/auth/ho-so", { hoTenNV: "X" })).status, 400);
    });

    await t.test("admin quản lý tài khoản: danh sách, đặt lại mật khẩu, khóa", async () => {
        assert.equal((await reader2.get("/api/tai-khoan")).status, 403);
        const all = await admin.get("/api/tai-khoan");
        assert.equal(all.status, 200);
        assert.deepEqual(new Set(all.data.map(a => a.vaiTro)), new Set(["admin", "nhanvien", "docgia"]));
        const me = all.data.find(a => a.laToi);
        assert.equal((await admin.put(`/api/tai-khoan/${me._id}/trang-thai`, { active: false })).status, 409);

        const readers = await admin.get("/api/tai-khoan?vaiTro=docgia&q=bình");
        assert.equal(readers.data.length, 1);
        const target = readers.data[0];
        const loggedIn = createClient(baseUrl);
        assert.equal((await loggedIn.login("0900000002", "password2")).status, 200);

        const reset = await admin.put(`/api/tai-khoan/${target._id}/mat-khau`, { matKhauMoi: "admin-set-pass" });
        assert.equal(reset.status, 200);
        assert.equal((await loggedIn.get("/api/auth/me")).status, 401, "phiên cũ phải bị đăng xuất");
        assert.equal((await reader2.login("0900000002", "admin-set-pass")).status, 200);
    });

    await t.test("quên mật khẩu qua email và đặt lại bằng token dùng một lần", async () => {
        const unknown = await createClient(baseUrl).post("/api/auth/quen-mat-khau", { email: "khongco@test.local" });
        const known = await createClient(baseUrl).post("/api/auth/quen-mat-khau", { email: "r1@test.local" });
        assert.equal(unknown.status, 200);
        assert.equal(known.data.message, unknown.data.message, "không được lộ email đã đăng ký");

        const mail = outbox.filter(item => item.to === "r1@test.local").at(-1);
        const token = /token=([a-f0-9]{64})/.exec(mail.text)[1];
        const guest = createClient(baseUrl);
        assert.equal((await guest.get(`/api/auth/dat-lai-mat-khau/kiem-tra?token=${token}`)).status, 200);
        assert.equal((await guest.get("/api/auth/dat-lai-mat-khau/kiem-tra?token=abc")).status, 400);
        assert.equal((await guest.post("/api/auth/dat-lai-mat-khau", { token, matKhauMoi: "ngan" })).status, 400);

        const done = await guest.post("/api/auth/dat-lai-mat-khau", { token, matKhauMoi: "password-reset1" });
        assert.equal(done.status, 200);
        assert.equal((await guest.post("/api/auth/dat-lai-mat-khau", { token, matKhauMoi: "password-reset2" })).status, 400);
        assert.equal((await reader1.get("/api/auth/me")).status, 401, "phiên trước khi đặt lại phải bị hủy");
        assert.equal((await reader1.login("r1@test.local", "password-reset1")).status, 200);
    });

    await t.test("khóa tài khoản nhân viên", async () => {
        assert.equal((await createClient(baseUrl).login("nv@test.local", "staff-password")).status, 200);
        const account = (await admin.get("/api/tai-khoan?vaiTro=nhanvien&q=nv@test.local")).data[0];
        assert.equal((await admin.put(`/api/tai-khoan/${account._id}/trang-thai`, { active: false })).status, 200);
        assert.equal((await createClient(baseUrl).login("nv@test.local", "staff-password")).status, 403);
    });

    await t.test("thông báo: đọc, đánh dấu đã đọc, gửi theo nhóm", async () => {
        const inbox = await reader1.get("/api/thong-bao");
        assert.ok(inbox.data.chuaDoc > 0);
        const kinds = new Set(inbox.data.items.map(item => item.loai));
        for (const kind of ["yeuCauMoi", "daDuyet", "daNhanSach", "giaHan", "quaHan", "traSach", "thanhToanPhat", "taiKhoan"]) {
            assert.ok(kinds.has(kind), `thiếu thông báo loại ${kind}`);
        }
        await reader1.put("/api/thong-bao/da-doc-tat-ca");
        assert.equal((await reader1.get("/api/thong-bao")).data.chuaDoc, 0);

        assert.equal((await reader1.post("/api/thong-bao", { nhom: "docgia", tieuDe: "x", noiDung: "y" })).status, 403);
        const sent = await admin.post("/api/thong-bao", { nhom: "docgia", tieuDe: "Nghỉ lễ", noiDung: "Thư viện nghỉ ngày 1/1" });
        assert.equal(sent.status, 201);
        assert.equal(sent.data.soLuong, 2);
    });

    await t.test("thông tin mở rộng của sách: thể loại, ISBN, mô tả...", async () => {
        const invalid = await admin.put(`/api/sach/${bookB._id}`, { hinhThuc: "Giấy cuộn" });
        assert.equal(invalid.status, 400);
        const badIsbn = await admin.put(`/api/sach/${bookB._id}`, { isbn: "123" });
        assert.equal(badIsbn.status, 400);
        // Thể loại phải nằm trong danh sách thể loại của thư viện
        const badCategory = await admin.put(`/api/sach/${bookB._id}`, { theLoai: "Thể loại tự đặt" });
        assert.equal(badCategory.status, 400);

        const updated = await admin.put(`/api/sach/${bookB._id}`, {
            theLoai: "Văn học Việt Nam",
            isbn: "978-604-1-23456-7",
            moTa: "Tập truyện ngắn",
            ngonNgu: "Tiếng Việt",
            soTrang: 188,
            hinhThuc: "Bìa mềm",
            viTri: "Tầng 1, Kệ A"
        });
        assert.equal(updated.status, 200);
        assert.equal(updated.data.isbn, "9786041234567");
        assert.equal(updated.data.tenSach, "Sách đã hết", "cập nhật một phần không được xóa trường khác");

        const cleared = await admin.put(`/api/sach/${bookB._id}`, { viTri: "", soTrang: null });
        assert.equal(cleared.data.viTri, null);
        assert.equal(cleared.data.soTrang, null);

        const allCategories = (await reader1.get("/api/sach/the-loai")).data;
        assert.ok(allCategories.length >= 20 && allCategories.includes("Văn học Việt Nam") && allCategories.includes("Khác"));
        assert.deepEqual((await reader1.get("/api/sach/the-loai?coSach=true")).data, ["Văn học Việt Nam"]);
        assert.equal((await reader1.get(`/api/sach?theLoai=${encodeURIComponent("Văn học Việt Nam")}&page=1`)).data.total, 1);
        assert.equal((await reader1.get("/api/sach?q=9786041234567&page=1")).data.total, 1);
    });

    await t.test("ảnh bìa và ảnh phụ: kiểm tra nội dung, thay thế, giới hạn, dọn file", async () => {
        const png = Buffer.concat([
            Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
            Buffer.alloc(32, 1)
        ]);
        const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 2)]);
        const image = (bytes, name) => ({ bytes, name, type: bytes === png ? "image/png" : "image/jpeg" });
        const fileOnDisk = publicPath => path.join(UPLOAD_DIR, "books", path.basename(publicPath));
        const coverPath = `/api/sach/${bookB._id}/anh-bia`;

        assert.equal((await reader1.upload("PUT", coverPath, [image(png, "a.png")])).status, 403);
        const fake = await admin.upload("PUT", coverPath, [{ bytes: Buffer.from("<script>alert(1)</script>"), name: "x.png", type: "image/png" }]);
        assert.equal(fake.status, 400);

        const first = await admin.upload("PUT", coverPath, [image(png, "bia.png")]);
        assert.equal(first.status, 200);
        assert.match(first.data.anhBia, /^\/uploads\/books\/.+\.png$/);
        assert.ok(fs.existsSync(fileOnDisk(first.data.anhBia)));

        const served = await fetch(`http://127.0.0.1:${server.address().port}${first.data.anhBia}`);
        assert.equal(served.status, 200);
        assert.equal(served.headers.get("x-content-type-options"), "nosniff");

        const second = await admin.upload("PUT", coverPath, [image(jpg, "bia2.jpg")]);
        assert.equal(second.status, 200);
        assert.ok(!fs.existsSync(fileOnDisk(first.data.anhBia)), "ảnh bìa cũ phải bị xóa");

        const extraPath = `/api/sach/${bookB._id}/anh-phu`;
        const extras = await admin.upload("POST", extraPath, [image(png, "1.png"), image(jpg, "2.jpg")]);
        assert.equal(extras.status, 201);
        assert.equal(extras.data.anhPhu.length, 2);
        const tooMany = await admin.upload("POST", extraPath, [1, 2, 3, 4].map(i => image(png, `${i}.png`)));
        assert.equal(tooMany.status, 400);

        const removedName = path.basename(extras.data.anhPhu[0]);
        const afterRemove = await admin.del(`${extraPath}/${removedName}`);
        assert.equal(afterRemove.status, 200);
        assert.equal(afterRemove.data.anhPhu.length, 1);
        assert.ok(!fs.existsSync(fileOnDisk(extras.data.anhPhu[0])));
        assert.equal((await admin.del(`${extraPath}/..%2F..%2Fapp.js`)).status, 400);

        const book = (await reader1.get(`/api/sach/${bookB._id}`)).data;
        assert.equal(book.anhBia, second.data.anhBia);
        assert.equal(book.anhPhu.length, 1);

        assert.equal((await admin.del(`/api/sach/${bookB._id}`)).status, 200);
        assert.ok(!fs.existsSync(fileOnDisk(second.data.anhBia)), "xóa sách phải xóa ảnh");
        assert.ok(!fs.existsSync(fileOnDisk(book.anhPhu[0])));
    });

    await t.test("giới hạn 5 lần đăng nhập sai", async () => {
        const attacker = createClient(baseUrl);
        for (let i = 0; i < 5; i += 1) {
            assert.equal((await attacker.login("0900000002", "wrong-password")).status, 401);
        }
        assert.equal((await attacker.login("0900000002", "password2")).status, 429);
    });

    // Nhân viên thứ hai (nhân viên đầu tiên đã bị khóa ở bước trước).
    let staff2;
    let staff2Id;
    await t.test("phân quyền: chỉ admin được xóa, thủ thư không xóa được", async () => {
        const created = await admin.post("/api/nhan-vien", { hoTenNV: "Thủ Thư B", email: "nv2@test.local", password: "staff2-password" });
        assert.equal(created.status, 201);
        staff2Id = created.data._id;
        staff2 = createClient(baseUrl);
        assert.equal((await staff2.login("nv2@test.local", "staff2-password")).status, 200);

        const nxbId = bookA.nhaXuatBanId;
        assert.equal((await staff2.del(`/api/sach/${bookA._id}`)).status, 403);
        assert.equal((await staff2.del(`/api/nha-xuat-ban/${nxbId}`)).status, 403);
        assert.equal((await staff2.del(`/api/doc-gia/${reader1Id}`)).status, 403);
        assert.equal((await staff2.del(`/api/muon-sach/${loan2}`)).status, 403);
        // Sách luôn phải có ảnh bìa: không có API xóa ảnh bìa (chỉ thay ảnh).
        assert.equal((await admin.del(`/api/sach/${bookA._id}/anh-bia`)).status, 404);
        assert.equal((await staff2.put(`/api/tai-khoan/${reader1Id}/trang-thai`, { active: false })).status, 403);
        // Thủ thư vẫn được sửa
        assert.equal((await staff2.put(`/api/sach/${bookA._id}`, { viTri: "Kệ B" })).status, 200);

        // Độc giả vẫn hủy được yêu cầu mượn của mình
        const request = await reader2.post("/api/muon-sach", { sachIds: [bookA._id], ngayMuon: dateOnly() });
        assert.equal(request.status, 201);
        assert.equal((await reader2.del(`/api/muon-sach/${request.data._id}`)).status, 200);
    });

    await t.test("liên hệ: độc giả gửi, thủ thư phản hồi, chỉ admin xóa", async () => {
        assert.equal((await reader2.post("/api/lien-he", { tieuDe: "Hỏi", noiDung: "ngắn" })).status, 400);
        const sent = await reader2.post("/api/lien-he", {
            chuDe: "hoiDap", tieuDe: "<b>Giờ mở cửa</b>", noiDung: "<script>alert(1)</script>Thư viện mở cửa đến mấy giờ vào thứ Bảy?"
        });
        assert.equal(sent.status, 201);
        // Thẻ HTML/script bị loại bỏ trước khi lưu (AC-5).
        assert.equal(sent.data.tieuDe, "Giờ mở cửa");
        assert.equal(sent.data.noiDung, "alert(1)Thư viện mở cửa đến mấy giờ vào thứ Bảy?");
        assert.equal(sent.data.hoTen, "Trần Bình");
        assert.equal((await staff2.post("/api/lien-he", { tieuDe: "x", noiDung: "nhân viên không gửi liên hệ" })).status, 403);

        const inbox = await staff2.get("/api/lien-he?trangThai=moi");
        assert.ok(inbox.data.some(item => item._id === sent.data._id));
        const replied = await staff2.put(`/api/lien-he/${sent.data._id}/phan-hoi`, { phanHoi: "Thứ Bảy mở cửa đến 17 giờ." });
        assert.equal(replied.status, 200);
        assert.equal(replied.data.trangThai, "daPhanHoi");

        const mine = await reader2.get("/api/lien-he/cua-toi");
        assert.equal(mine.data[0].phanHoi, "Thứ Bảy mở cửa đến 17 giờ.");
        assert.ok((await reader2.get("/api/thong-bao")).data.items.some(item => item.loai === "lienHe"));

        assert.equal((await staff2.del(`/api/lien-he/${sent.data._id}`)).status, 403);
        assert.equal((await admin.del(`/api/lien-he/${sent.data._id}`)).status, 200);
    });

    await t.test("yêu cầu xóa tài khoản độc giả: gửi, rút lại, từ chối, duyệt", async () => {
        assert.equal((await reader2.post("/api/yeu-cau-xoa-tai-khoan", {})).status, 400);
        assert.equal((await reader2.post("/api/yeu-cau-xoa-tai-khoan", { matKhau: "sai" })).status, 400);
        const first = await reader2.post("/api/yeu-cau-xoa-tai-khoan", { matKhau: "admin-set-pass", lyDo: "Chuyển trường" });
        assert.equal(first.status, 201);
        assert.equal((await reader2.post("/api/yeu-cau-xoa-tai-khoan", { matKhau: "admin-set-pass" })).status, 409);
        assert.equal((await reader2.get("/api/yeu-cau-xoa-tai-khoan/cua-toi")).data.trangThai, "choDuyet");
        assert.equal((await reader2.del("/api/yeu-cau-xoa-tai-khoan/cua-toi")).status, 200);

        const second = await reader2.post("/api/yeu-cau-xoa-tai-khoan", { matKhau: "admin-set-pass" });
        assert.equal(second.status, 201);
        assert.ok((await admin.get("/api/thong-bao")).data.items.some(item => item.loai === "yeuCauXoa"));
        assert.equal((await staff2.get("/api/yeu-cau-xoa-tai-khoan")).status, 403);
        assert.equal((await staff2.put(`/api/yeu-cau-xoa-tai-khoan/${second.data._id}/duyet`)).status, 403);

        const pending = await admin.get("/api/yeu-cau-xoa-tai-khoan?trangThai=choDuyet");
        assert.equal(pending.data.length, 1);
        assert.equal(pending.data[0].tinhTrang.dangMuon, 0);

        assert.equal((await admin.put(`/api/yeu-cau-xoa-tai-khoan/${second.data._id}/tu-choi`, {})).status, 400);
        assert.equal((await admin.put(`/api/yeu-cau-xoa-tai-khoan/${second.data._id}/tu-choi`, { lyDo: "Cần xác minh" })).status, 200);
        assert.ok((await reader2.get("/api/thong-bao")).data.items.some(item => item.tieuDe.includes("bị từ chối")));

        const third = await reader2.post("/api/yeu-cau-xoa-tai-khoan", { matKhau: "admin-set-pass" });
        const approved = await admin.put(`/api/yeu-cau-xoa-tai-khoan/${third.data._id}/duyet`);
        assert.equal(approved.status, 200);
        assert.match(approved.data.ghiChuXuLy, /giữ lại/, "độc giả có lịch sử mượn: giữ hồ sơ");
        assert.equal((await reader2.get("/api/auth/me")).status, 401, "tài khoản đã xóa phải mất phiên");
        assert.equal(await TaiKhoan.exists({ soDienThoai: "0900000002" }), null);
    });

    await t.test("yêu cầu xóa tài khoản nhân viên cần bàn giao phiếu", async () => {
        const loan = await admin.post("/api/muon-sach", {
            docGiaId: reader1Id, sachIds: [bookA._id], ngayMuon: dateOnly(), nhanVienId: staff2Id
        });
        assert.equal(loan.status, 201);

        const request = await staff2.post("/api/yeu-cau-xoa-tai-khoan", { matKhau: "staff2-password", lyDo: "Nghỉ việc" });
        assert.equal(request.status, 201);
        const needReplacement = await admin.put(`/api/yeu-cau-xoa-tai-khoan/${request.data._id}/duyet`);
        assert.equal(needReplacement.status, 409);
        assert.equal(needReplacement.data.code, "REPLACEMENT_REQUIRED");

        const done = await admin.put(`/api/yeu-cau-xoa-tai-khoan/${request.data._id}/duyet`, { replacementNhanVienId: staffId });
        assert.equal(done.status, 200);
        assert.equal(done.data.soPhieuBanGiao, 1);
        assert.equal(String((await ChiTietMuon.findById(loan.data._id)).nhanVienId), staffId);
        assert.equal((await staff2.get("/api/auth/me")).status, 401);
    });

    let reader1Avatar;
    await t.test("ảnh đại diện: tải lên, thay, gỡ, chỉ nhận ảnh thật", async () => {
        const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 3)]);
        const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 4)]);
        const onDisk = publicPath => path.join(UPLOAD_DIR, "avatars", path.basename(publicPath));

        assert.equal((await createClient(baseUrl).upload("PUT", "/api/auth/anh-dai-dien", [{ bytes: png, name: "a.png", type: "image/png" }])).status, 401);
        const fake = await reader1.upload("PUT", "/api/auth/anh-dai-dien", [{ bytes: Buffer.from("not an image at all"), name: "a.png", type: "image/png" }]);
        assert.equal(fake.status, 400);

        const first = await reader1.upload("PUT", "/api/auth/anh-dai-dien", [{ bytes: png, name: "a.png", type: "image/png" }]);
        assert.equal(first.status, 200);
        assert.match(first.data.anhDaiDien, /^\/uploads\/avatars\/.+\.png$/);
        assert.ok(fs.existsSync(onDisk(first.data.anhDaiDien)));
        assert.equal((await reader1.get("/api/auth/me")).data.account.anhDaiDien, first.data.anhDaiDien);
        assert.equal((await fetch(`${baseUrl}${first.data.anhDaiDien}`)).status, 200);

        const second = await reader1.upload("PUT", "/api/auth/anh-dai-dien", [{ bytes: jpg, name: "b.jpg", type: "image/jpeg" }]);
        assert.equal(second.status, 200);
        assert.ok(!fs.existsSync(onDisk(first.data.anhDaiDien)), "ảnh cũ phải bị xóa khi thay");
        const listed = (await admin.get("/api/tai-khoan?vaiTro=docgia")).data.find(item => item.email === "r1@test.local");
        assert.equal(listed.anhDaiDien, second.data.anhDaiDien);

        const removed = await reader1.del("/api/auth/anh-dai-dien");
        assert.equal(removed.status, 200);
        assert.equal(removed.data.anhDaiDien, null);
        assert.ok(!fs.existsSync(onDisk(second.data.anhDaiDien)));

        // Tải lại để kiểm tra ảnh bị dọn khi tài khoản bị xóa ở bước sau.
        reader1Avatar = (await reader1.upload("PUT", "/api/auth/anh-dai-dien", [{ bytes: png, name: "c.png", type: "image/png" }])).data.anhDaiDien;
        assert.ok(fs.existsSync(onDisk(reader1Avatar)));
    });

    await t.test("admin xóa tài khoản trực tiếp, không tự xóa mình", async () => {
        const me = (await admin.get("/api/tai-khoan")).data.find(item => item.laToi);
        assert.equal((await admin.del(`/api/tai-khoan/${me._id}`)).status, 409);
        // Nhân viên vừa nhận bàn giao phiếu: phải chọn người nhận trước khi xóa.
        const staff = (await admin.get("/api/tai-khoan?vaiTro=nhanvien")).data.find(item => item.email === "nv@test.local");
        const blocked = await admin.del(`/api/tai-khoan/${staff._id}`);
        assert.equal(blocked.status, 409);
        assert.equal(blocked.data.code, "REPLACEMENT_REQUIRED");

        // Độc giả không còn sách chưa trả / nợ phạt: xóa được; yêu cầu đang chờ bị hủy, hồ sơ có lịch sử được giữ.
        const reader = (await admin.get("/api/tai-khoan?vaiTro=docgia")).data.find(item => item.email === "r1@test.local");
        const removed = await admin.del(`/api/tai-khoan/${reader._id}`);
        assert.equal(removed.status, 200);
        assert.match(removed.data.message, /giữ lại/);
        assert.equal(await TaiKhoan.exists({ email: "r1@test.local" }), null);
        assert.ok(!fs.existsSync(path.join(UPLOAD_DIR, "avatars", path.basename(reader1Avatar))), "xóa tài khoản phải xóa ảnh đại diện");
        assert.equal(await ChiTietMuon.exists({ ngayNhan: null, ngayTra: null, trangThaiDuyet: "choDuyet" }), null);
    });

    const reader3 = createClient(baseUrl);
    let reader3Id;
    let reader3Books = [];
    let reader3Loans = [];

    await t.test("giới hạn 5 cuốn đang mở cho mỗi độc giả, tính cả yêu cầu đang chờ", async () => {
        const nxb = await admin.post("/api/nha-xuat-ban", { tenNXB: "NXB Giới Hạn" });
        for (let i = 1; i <= 6; i++) {
            const book = await admin.upload("POST", "/api/sach", [SAMPLE_COVER], {
                tenSach: `Sách giới hạn ${i}`, donGia: 30000, soQuyen: 2, nhaXuatBanId: nxb.data._id
            });
            assert.equal(book.status, 201);
            reader3Books.push(book.data._id);
        }
        assert.equal((await reader3.post("/api/auth/register", {
            hoLot: "Lê", ten: "Cường", email: "r3@test.local", password: "password3"
        })).status, 201);
        reader3Id = (await reader3.get("/api/auth/ho-so")).data.hoSo._id;

        const request = sachIds => reader3.post("/api/muon-sach", { sachIds, ngayMuon: dateOnly() });
        const tooMany = await request(reader3Books);
        assert.equal(tooMany.status, 409);
        assert.equal(tooMany.data.code, "BORROW_LIMIT");
        assert.match(tooMany.data.message, /chỉ gửi thêm được 5 cuốn/);

        const first = await request(reader3Books.slice(0, 3));
        assert.equal(first.status, 201);
        assert.equal((await request(reader3Books.slice(3, 6))).status, 409, "3 + 3 vượt giới hạn 5");
        const second = await request(reader3Books.slice(3, 5));
        assert.equal(second.status, 201);
        const full = await request([reader3Books[5]]);
        assert.equal(full.status, 409);
        assert.match(full.data.message, /đã đủ 5 cuốn/);
        reader3Loans = [...first.data.chiTietMuons, ...second.data.chiTietMuons].map(detail => detail._id);

        // Hủy một yêu cầu chờ duyệt là trả lại một suất.
        assert.equal((await reader3.del(`/api/muon-sach/${reader3Loans.pop()}`)).status, 200);
        assert.equal((await request([reader3Books[5]])).status, 201);
    });

    await t.test("khoản phạt quá 7 ngày chưa nộp tự khóa tài khoản, nộp đủ thì tự mở", async () => {
        // Biến một chi tiết thành sách đã trả trễ, còn nợ 30.000 đ; ngày trả cách đây đúng 7 ngày (hôm nay là hạn chót).
        const finedId = reader3Loans[0];
        const setReturnedDaysAgo = days => ChiTietMuon.updateOne({ _id: finedId }, {
            $set: {
                trangThaiDuyet: "daDuyet", ngayNhan: localMidnight(-days - 10), ngayHenTra: localMidnight(-days - 3),
                ngayTra: localMidnight(-days), tinhTrangSach: "tot", tienPhatTre: 30000, tongTienPhat: 30000,
                trangThaiPhat: "chuaThanhToan"
            }
        });
        await setReturnedDaysAgo(7);
        assert.equal((await reader3.get("/api/auth/me")).status, 200, "còn trong hạn nộp thì chưa khóa");
        const listed = (await admin.get("/api/muon-sach")).data.find(item => item._id === finedId);
        assert.equal(new Date(listed.hanNopPhat).getTime(), localMidnight(0).getTime());

        // Quá hạn nộp một ngày: phiên đang mở bị hủy, đăng nhập lại bị chặn.
        await setReturnedDaysAgo(8);
        const kicked = await reader3.get("/api/auth/me");
        assert.equal(kicked.status, 401);
        assert.match(kicked.data.message, /30.000 đ tiền phạt quá 7 ngày/);
        const login = await reader3.login("r3@test.local", "password3");
        assert.equal(login.status, 403);
        assert.equal(login.data.code, "FINE_LOCKED");

        // Thủ thư/admin không lập phiếu, duyệt hay giao sách cho độc giả đang bị khóa.
        const byStaff = await admin.post("/api/muon-sach", { docGiaId: reader3Id, sachIds: [reader3Books[5]], ngayMuon: dateOnly() });
        assert.equal(byStaff.status, 403);
        assert.equal(byStaff.data.code, "FINE_LOCKED");
        const approve = await admin.put(`/api/muon-sach/${reader3Loans[1]}/duyet`);
        assert.equal(approve.status, 409);
        assert.equal(approve.data.code, "FINE_LOCKED");

        // Trang quản lý thấy khóa do nợ phạt; admin không gỡ tay được.
        const account = (await admin.get("/api/tai-khoan?trangThai=khoa")).data.find(item => item.email === "r3@test.local");
        assert.ok(account, "bộ lọc Đã khóa phải gồm độc giả bị khóa do nợ phạt");
        assert.equal(account.active, true);
        assert.equal(account.khoaDoNoPhat, true);
        assert.equal(account.tienPhatQuaHan, 30000);
        assert.equal((await admin.get("/api/tai-khoan?trangThai=hoatDong")).data.some(item => item.email === "r3@test.local"), false);
        assert.equal((await admin.put(`/api/tai-khoan/${account._id}/trang-thai`, { active: true })).status, 409);
        const summary = (await admin.get("/api/doc-gia")).data.find(item => item._id === reader3Id);
        assert.equal(summary.khoaDoNoPhat, true);
        assert.equal(summary.tienPhatQuaHan, 30000);

        // Nộp phạt: tài khoản tự mở, duyệt được lại.
        assert.equal((await admin.put(`/api/muon-sach/${finedId}/thanh-toan-phat`)).status, 200);
        assert.equal((await reader3.login("r3@test.local", "password3")).status, 200);
        assert.equal((await admin.put(`/api/muon-sach/${reader3Loans[1]}/duyet`)).status, 200);
    });
});
