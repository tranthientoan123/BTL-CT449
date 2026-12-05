// Nạp dữ liệu mẫu từ thư mục seed-data vào database theo mô hình hiện tại.
//   npm run seed              -> chỉ nạp khi database chưa có dữ liệu nghiệp vụ
//   npm run seed -- --reset   -> xóa dữ liệu nghiệp vụ cũ (giữ tài khoản admin) rồi nạp lại
// Biến SEED_DEMO_PASSWORD (tùy chọn): mật khẩu chung để tạo tài khoản demo cho độc giả/nhân viên mẫu.
const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const NhaXuatBan = require("../models/NhaXuatBan");
const Sach = require("../models/Sach");
const DocGia = require("../models/DocGia");
const NhanVien = require("../models/NhanVien");
const TaiKhoan = require("../models/TaiKhoan");
const PhieuMuon = require("../models/PhieuMuon");
const ChiTietMuon = require("../models/ChiTietMuon");
const ThongBao = require("../models/ThongBao");
const Counter = require("../models/Counter");
const DanhGia = require("../models/DanhGia");
const TrichDan = require("../models/TrichDan");
const { normalizeEmail, normalizePhone } = require("../utils/auth");
const { LATE_FEE_PER_DAY } = require("../controllers/muonSachController");
const { placeholderCover } = require("./lib/placeholderCover");

const DATA_DIR = path.join(__dirname, "../seed-data");
const LOAN_DAYS = 14;
const reset = process.argv.includes("--reset");
// --chi-trich-dan: chỉ nạp trích dẫn mẫu vào database đang có dữ liệu (bỏ qua nếu đã có trích dẫn).
const quotesOnly = process.argv.includes("--chi-trich-dan");
const { EJSON } = mongoose.mongo.BSON;

// Đọc một file JSON dữ liệu mẫu (định dạng Extended JSON của MongoDB).
function readData(fileName) {
    return EJSON.parse(fs.readFileSync(path.join(DATA_DIR, fileName), "utf8"));
}

// Cộng thêm số ngày theo giờ UTC.
function addDays(date, days) {
    const result = new Date(date);
    result.setUTCDate(result.getUTCDate() + days);
    return result;
}

// Số ngày trọn vẹn giữa hai mốc thời gian.
function daysBetween(from, to) {
    return Math.floor((to - from) / (24 * 60 * 60 * 1000));
}

// Số thứ tự lớn nhất trong các mã (vd. S012 → 12), để bộ đếm mã cấp tiếp không bị trùng.
function maxSequence(codes, prefix) {
    return codes.reduce((max, code) => {
        const value = Number.parseInt(String(code || "").slice(prefix.length), 10);
        return Number.isFinite(value) ? Math.max(max, value) : max;
    }, 0);
}

// Xóa toàn bộ dữ liệu nghiệp vụ (dùng với tùy chọn --reset).
async function clearBusinessData() {
    await Promise.all([
        ChiTietMuon.deleteMany({}),
        PhieuMuon.deleteMany({}),
        ThongBao.deleteMany({}),
        Sach.deleteMany({}),
        NhaXuatBan.deleteMany({}),
        DocGia.deleteMany({}),
        NhanVien.deleteMany({}),
        DanhGia.deleteMany({}),
        TrichDan.deleteMany({}),
        // Giữ lại tài khoản admin không gắn hồ sơ (tạo bằng bootstrap:admin).
        TaiKhoan.deleteMany({ $or: [{ docGiaId: { $ne: null } }, { nhanVienId: { $ne: null } }] })
    ]);
}

// Dữ liệu mẫu TheoDoiMuonSach.json ghi mỗi lượt mượn một dòng; tách thành phiếu mượn + chi tiết mượn.
function buildLoans(sampleLoans) {
    const headers = [];
    const details = [];
    for (const [index, loan] of sampleLoans.entries()) {
        const sachId = new mongoose.Types.ObjectId(String(loan.sachId));
        const ngayHenTra = addDays(loan.ngayMuon, LOAN_DAYS);
        const soNgayTre = loan.ngayTra ? Math.max(0, daysBetween(ngayHenTra, loan.ngayTra)) : 0;
        const tienPhatTre = soNgayTre * LATE_FEE_PER_DAY;

        headers.push({
            _id: loan._id,
            maPhieu: `PM${String(701 + index).padStart(3, "0")}`,
            docGiaId: loan.docGiaId
        });
        details.push({
            _id: loan._id,
            phieuMuonId: loan._id,
            sachId,
            nhanVienId: loan.nhanVienId || null,
            ngayMuon: loan.ngayMuon,
            ngayNhan: loan.ngayMuon,
            ngayHenTra,
            ngayTra: loan.ngayTra || null,
            tinhTrangSach: loan.ngayTra ? "tot" : null,
            tienPhatTre,
            tienPhatHuHai: 0,
            tongTienPhat: tienPhatTre,
            trangThaiPhat: tienPhatTre > 0 ? "chuaThanhToan" : "khongCo",
            trangThaiDuyet: "daDuyet",
            soLanGiaHan: 0
        });
    }
    return { headers, details };
}

// Nạp trích dẫn mẫu nếu collection trích dẫn đang trống; trả về số câu đã thêm.
async function seedQuotes() {
    if (await TrichDan.estimatedDocumentCount() > 0) return 0;
    const quotes = readData("TrichDan.json");
    await TrichDan.insertMany(quotes);
    return quotes.length;
}

// Nạp dữ liệu mẫu; dừng lại nếu database đã có dữ liệu (trừ khi chạy với --reset).
async function seed() {
    await mongoose.connect(mongoUri());

    if (quotesOnly) {
        const added = await seedQuotes();
        console.log(added ? `Đã thêm ${added} trích dẫn mẫu.` : "Database đã có trích dẫn, không thêm.");
        return;
    }

    const existing = await Promise.all([Sach, DocGia, NhanVien, NhaXuatBan, ChiTietMuon]
        .map(model => model.estimatedDocumentCount()));
    if (existing.some(count => count > 0)) {
        if (!reset) {
            throw new Error("Database đã có dữ liệu. Chạy lại với --reset để xóa dữ liệu nghiệp vụ và nạp dữ liệu mẫu.");
        }
        await clearBusinessData();
        console.log("Đã xóa dữ liệu nghiệp vụ cũ (giữ tài khoản admin).");
    }

    const publishers = readData("NhaXuatBan.json");
    const books = readData("Sach.json");
    const readers = readData("DocGia.json");
    const employees = readData("NhanVien.json");
    const { headers, details } = buildLoans(readData("TheoDoiMuonSach.json"));

    await NhaXuatBan.insertMany(publishers);
    // Sách bắt buộc có ảnh bìa: sách mẫu chưa có ảnh thì tạo một ảnh bìa màu.
    // Nạp utils/upload sau khi đã đọc .env để dùng đúng UPLOAD_DIR.
    const { saveBookImage } = require("../utils/upload");
    for (const [index, book] of books.entries()) {
        if (!book.anhBia) book.anhBia = await saveBookImage({ buffer: placeholderCover(index) });
    }
    await Sach.insertMany(books);
    await DocGia.insertMany(readers);
    await NhanVien.insertMany(employees.map(({ password: _password, ...employee }) => employee));
    await PhieuMuon.insertMany(headers);
    await ChiTietMuon.insertMany(details);
    const trichDan = await seedQuotes();

    const demoPassword = process.env.SEED_DEMO_PASSWORD;
    if (demoPassword && demoPassword.length < 8) {
        throw new Error("SEED_DEMO_PASSWORD phải có ít nhất 8 ký tự");
    }
    const demoHash = demoPassword ? await bcrypt.hash(demoPassword, 12) : null;

    const accounts = employees
        .filter(employee => (normalizeEmail(employee.email) || normalizePhone(employee.soDienThoai)) &&
            (demoHash || employee.password))
        .map(employee => ({
            email: normalizeEmail(employee.email) || undefined,
            soDienThoai: normalizePhone(employee.soDienThoai) || undefined,
            passwordHash: demoHash || employee.password,
            vaiTro: "nhanvien",
            nhanVienId: employee._id
        }));
    if (demoHash) {
        accounts.push(...readers
            .filter(reader => normalizeEmail(reader.email) || normalizePhone(reader.dienThoai))
            .map(reader => ({
                email: normalizeEmail(reader.email) || undefined,
                soDienThoai: normalizePhone(reader.dienThoai) || undefined,
                passwordHash: demoHash,
                vaiTro: "docgia",
                docGiaId: reader._id
            })));
    }
    await TaiKhoan.insertMany(accounts);

    // Đặt bộ đếm mã nghiệp vụ để mã mới không trùng với dữ liệu mẫu.
    const counters = [
        ["docGia", "DG", readers.map(item => item.maDocGia)],
        ["nhanVien", "NV", employees.map(item => item.msnv)],
        ["sach", "S", books.map(item => item.maSach)],
        ["nhaXuatBan", "NXB", publishers.map(item => item.maNXB)],
        ["phieuMuon", "PM", headers.map(item => item.maPhieu)]
    ];
    for (const [name, prefix, codes] of counters) {
        await Counter.updateOne(
            { _id: name },
            { $max: { seq: maxSequence(codes, prefix) } },
            { upsert: true }
        );
    }

    for (const model of [Sach, DocGia, NhanVien, NhaXuatBan, TaiKhoan, PhieuMuon, ChiTietMuon, ThongBao, DanhGia, TrichDan]) {
        await model.createIndexes();
    }

    console.log(JSON.stringify({
        nhaXuatBan: publishers.length,
        sach: books.length,
        docGia: readers.length,
        nhanVien: employees.length,
        phieuMuon: headers.length,
        trichDan,
        taiKhoan: accounts.length,
        taiKhoanDocGia: demoHash ? "đã tạo (mật khẩu SEED_DEMO_PASSWORD)" : "không tạo (chưa đặt SEED_DEMO_PASSWORD)"
    }, null, 2));
}

seed()
    .catch(error => {
        console.error("Không thể nạp dữ liệu mẫu:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
