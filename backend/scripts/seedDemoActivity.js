// Tạo dữ liệu hoạt động mẫu trải đều 6 tháng gần nhất để các biểu đồ và danh sách có số liệu (chụp ảnh báo cáo):
// độc giả mẫu, phiếu mượn ở đủ trạng thái (đã trả, đang mượn, quá hạn, chờ duyệt, chờ nhận, từ chối, quá hạn nhận),
// tiền phạt và đánh giá sách. Dùng sách, độc giả, nhân viên có sẵn trong database.
//   npm run seed:demo        thêm dữ liệu mẫu (dừng lại nếu đã có)
//   npm run seed:demo:xoa    gỡ toàn bộ dữ liệu mẫu, trả lại số sách trong kho
// Mọi bản ghi tạo ra đều có trường demo: true để gỡ được mà không đụng tới dữ liệu thật.
// Nên chạy npm run db:backup trước.
const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

const mongoose = require("mongoose");
const Sach = require("../models/Sach");
const DocGia = require("../models/DocGia");
const NhanVien = require("../models/NhanVien");
const TaiKhoan = require("../models/TaiKhoan");
const PhieuMuon = require("../models/PhieuMuon");
const ChiTietMuon = require("../models/ChiTietMuon");
const DanhGia = require("../models/DanhGia");
const ThongBao = require("../models/ThongBao");
const generateBusinessCode = require("../utils/generateBusinessCode");
const { refreshBookRating } = require("../utils/reviews");
const { holdDeadline, NO_SHOW_FEE } = require("../utils/pickupHolds");
const { LATE_FEE_PER_DAY } = require("../controllers/muonSachController");
const { MAX_OPEN_BOOKS } = require("../utils/borrowRules");

const DAY = 24 * 60 * 60 * 1000;
const MONTHS_BACK = 6;
const REPAIRABLE_DAMAGE_FEE = 15000;
const removeMode = process.argv.includes("--xoa");

// Bộ sinh số ngẫu nhiên có hạt giống: chạy lại cho ra cùng một bộ dữ liệu.
let seed = 20261205;
function random() {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randInt = (min, max) => min + Math.floor(random() * (max - min + 1));
const pick = list => list[Math.floor(random() * list.length)];
// Chọn theo trọng số: weights[i] càng lớn thì list[i] càng hay được chọn.
function pickWeighted(list, weights) {
    const total = weights.reduce((a, b) => a + b, 0);
    let r = random() * total;
    for (let i = 0; i < list.length; i++) {
        r -= weights[i];
        if (r <= 0) return list[i];
    }
    return list[list.length - 1];
}

// Mốc 0 giờ của ngày; cộng ngày; đặt giờ phút trong ngày làm việc.
const startOfDay = date => { const d = new Date(date); d.setHours(0, 0, 0, 0); return d; };
const addDays = (date, days) => { const d = new Date(date); d.setDate(d.getDate() + days); return d; };
const atHour = (date, hour, minute = randInt(0, 59)) => { const d = new Date(date); d.setHours(hour, minute, randInt(0, 59), 0); return d; };
// Thư viện nghỉ Chủ nhật: lùi ngày giao/nhận trả sang thứ Hai.
const skipSunday = date => (date.getDay() === 0 ? addDays(date, 1) : date);
const dayDiff = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);

const HO = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Võ", "Đặng", "Bùi", "Đỗ", "Ngô", "Dương", "Lý", "Trương"];
const TEN_NAM = ["An", "Bình", "Cường", "Dũng", "Huy", "Khoa", "Long", "Nam", "Phúc", "Quang", "Sơn", "Tài", "Thịnh", "Vinh"];
const TEN_NU = ["Anh", "Châu", "Diệp", "Hà", "Hân", "Lan", "Linh", "My", "Ngân", "Nhi", "Quyên", "Thảo", "Trang", "Vy"];
const DIA_CHI = ["Ninh Kiều, Cần Thơ", "Cái Răng, Cần Thơ", "Bình Thủy, Cần Thơ", "Ô Môn, Cần Thơ", "Long Xuyên, An Giang", "Vĩnh Long", "Sóc Trăng", "Hậu Giang"];
const LY_DO_TU_CHOI = [
    "Sách đang được sửa chữa, vui lòng đặt lại sau",
    "Độc giả còn sách quá hạn chưa trả",
    "Sách đã được độc giả khác đặt trước hết",
    "Thông tin hồ sơ độc giả chưa đầy đủ"
];
const BINH_LUAN = [
    "Sách hay, nội dung dễ hiểu.", "Đọc một mạch hết luôn, rất cuốn.", "Bản in đẹp, giấy tốt.",
    "Phù hợp cho sinh viên mới bắt đầu.", "Nội dung ổn nhưng hơi dài.", "Rất đáng đọc, sẽ giới thiệu cho bạn bè.",
    "Cách viết nhẹ nhàng, cảm động.", "Kiến thức thực tế, áp dụng được ngay.", "Hơi khó đọc ở vài chương đầu.",
    "Câu chuyện ý nghĩa, đọc xong thấy vui.", "", "", ""
];

// Gỡ toàn bộ dữ liệu mẫu (demo: true): trả quyển đang mượn về kho, xóa phiếu, đánh giá, thông báo, độc giả mẫu.
async function removeDemo() {
    const demoDetails = await ChiTietMuon.collection.find({ demo: true }).project({ _id: 1, sachId: 1, ngayNhan: 1, ngayTra: 1, tinhTrangSach: 1 }).toArray();
    // Quyển đang mượn (đã nhận, chưa trả) đã bị trừ khỏi kho lúc tạo: cộng lại.
    const onLoan = new Map();
    for (const d of demoDetails) {
        if (d.ngayNhan && !d.ngayTra) onLoan.set(String(d.sachId), (onLoan.get(String(d.sachId)) || 0) + 1);
    }
    for (const [sachId, count] of onLoan) {
        await Sach.updateOne({ _id: sachId }, { $inc: { soQuyen: count } });
    }
    const reviewBooks = await DanhGia.collection.distinct("sachId", { demo: true });
    const thongBao = await ThongBao.deleteMany({ chiTietMuonId: { $in: demoDetails.map(d => d._id) } });
    const chiTiet = await ChiTietMuon.collection.deleteMany({ demo: true });
    const phieu = await PhieuMuon.collection.deleteMany({ demo: true });
    const danhGia = await DanhGia.collection.deleteMany({ demo: true });
    // Độc giả mẫu chỉ bị xóa nếu không còn phiếu thật nào (ví dụ thủ thư đã lập phiếu cho họ sau này).
    const demoReaders = await DocGia.collection.find({ demo: true }).project({ _id: 1 }).toArray();
    const keep = new Set((await PhieuMuon.distinct("docGiaId", { docGiaId: { $in: demoReaders.map(r => r._id) } })).map(String));
    const docGia = await DocGia.collection.deleteMany({ _id: { $in: demoReaders.filter(r => !keep.has(String(r._id))).map(r => r._id) } });
    for (const sachId of reviewBooks) await refreshBookRating(sachId);
    console.log(JSON.stringify({
        daXoa: { chiTietMuon: chiTiet.deletedCount, phieuMuon: phieu.deletedCount, danhGia: danhGia.deletedCount, thongBao: thongBao.deletedCount, docGia: docGia.deletedCount },
        traLaiKho: [...onLoan.values()].reduce((a, b) => a + b, 0),
        docGiaGiuLai: keep.size
    }, null, 2));
}

// Độc giả mẫu với ngày tạo trải đều (lấy từ thời điểm trong ObjectId) để mục "Độc giả mới" có số liệu.
async function createReaders(count, from, now) {
    const readers = [];
    const usedSeconds = new Set();
    for (let i = 0; i < count; i++) {
        const nam = random() < 0.48;
        let sec;
        do { sec = Math.floor((from.getTime() + random() * (now - from)) / 1000); } while (usedSeconds.has(sec));
        usedSeconds.add(sec);
        readers.push({
            _id: mongoose.Types.ObjectId.createFromTime(sec),
            maDocGia: await generateBusinessCode("docGia", "DG"),
            hoLot: `${pick(HO)} ${nam ? pick(["Văn", "Minh", "Quốc", "Đức", "Gia", "Hoài"]) : pick(["Thị", "Ngọc", "Thanh", "Thu", "Khánh", "Phương"])}`,
            ten: nam ? pick(TEN_NAM) : pick(TEN_NU),
            phai: nam ? "Nam" : "Nữ",
            ngaySinh: new Date(randInt(1985, 2007), randInt(0, 11), randInt(1, 28)),
            diaChi: pick(DIA_CHI),
            dienThoai: `09${randInt(10000000, 99999999)}`,
            tuSach: [],
            demo: true
        });
    }
    readers.sort((a, b) => a._id.getTimestamp() - b._id.getTimestamp());
    // Mã độc giả tăng theo ngày tạo cho hợp lý.
    const codes = readers.map(r => r.maDocGia).sort();
    readers.forEach((r, i) => { r.maDocGia = codes[i]; });
    await DocGia.collection.insertMany(readers);
    return readers;
}

// Thêm toàn bộ dữ liệu mẫu: độc giả mẫu, phiếu mượn theo từng ngày trong 6 tháng, tiền phạt và đánh giá.
async function addDemo() {
    if (await ChiTietMuon.collection.countDocuments({ demo: true })) {
        throw new Error("Database đã có dữ liệu mẫu. Chạy npm run seed:demo:xoa trước nếu muốn tạo lại.");
    }
    const now = new Date();
    const today = startOfDay(now);
    const from = startOfDay(addDays(new Date(now.getFullYear(), now.getMonth() - MONTHS_BACK + 1, 1), 0));

    const books = await Sach.find().select("_id tenSach soQuyen donGia theLoai").lean();
    const staff = await NhanVien.find().select("_id").lean();
    const admin = await TaiKhoan.findOne({ vaiTro: "admin" }).select("_id").lean();
    if (!books.length || !staff.length) throw new Error("Cần có sách và nhân viên trong database trước.");

    const existingReaders = await DocGia.find().select("_id").lean();
    const demoReaders = await createReaders(24, from, now);
    const readers = [...existingReaders, ...demoReaders];
    // Mỗi độc giả có "độ chăm đọc" khác nhau; mỗi sách có độ phổ biến khác nhau (vài sách rất hay được mượn).
    const readerWeight = readers.map(() => 0.3 + random() ** 2 * 3);
    const bookWeight = books.map(() => 0.15 + random() ** 3 * 6);

    // Phiếu đang mở (chưa trả, chưa bị từ chối) của dữ liệu thật: không tạo trùng độc giả + sách đang mở.
    const openKey = (r, s) => `${r}|${s}`;
    const openPairs = new Set();
    const realOpen = await ChiTietMuon.find({ ngayTra: null, trangThaiDuyet: { $in: ["choDuyet", "daDuyet"] } }).select("phieuMuonId sachId").lean();
    const realHeaders = new Map((await PhieuMuon.find({ _id: { $in: realOpen.map(d => d.phieuMuonId) } }).select("docGiaId").lean()).map(h => [String(h._id), h.docGiaId]));
    // Đếm số cuốn đang mở của từng độc giả để dữ liệu mẫu không vượt giới hạn MAX_OPEN_BOOKS.
    const openCount = new Map();
    for (const d of realOpen) {
        const readerId = realHeaders.get(String(d.phieuMuonId));
        openPairs.add(openKey(readerId, d.sachId));
        openCount.set(String(readerId), (openCount.get(String(readerId)) || 0) + 1);
    }
    // Số quyển còn trong kho có thể dùng cho phiếu đang mượn / giữ chỗ của dữ liệu mẫu.
    const stockLeft = new Map(books.map(b => [String(b._id), Math.max(0, (b.soQuyen || 0) - 2)]));

    const loans = []; // mỗi phần tử: { header, detail }
    const reviewCandidates = [];

    // Chọn độc giả + sách cho một phiếu; phiếu còn mở thì tránh trùng và cần kho còn quyển.
    function choose(open) {
        for (let tries = 0; tries < 40; tries++) {
            const reader = pickWeighted(readers, readerWeight);
            const book = pickWeighted(books, bookWeight);
            if (!open) return { reader, book };
            const key = openKey(reader._id, book._id);
            if (openPairs.has(key) || (stockLeft.get(String(book._id)) || 0) <= 0) continue;
            if ((openCount.get(String(reader._id)) || 0) >= MAX_OPEN_BOOKS) continue;
            openPairs.add(key);
            openCount.set(String(reader._id), (openCount.get(String(reader._id)) || 0) + 1);
            stockLeft.set(String(book._id), stockLeft.get(String(book._id)) - 1);
            return { reader, book };
        }
        return null;
    }

    function pushLoan(reader, createdAt, detail) {
        loans.push({
            header: { docGiaId: reader._id, createdAt, updatedAt: createdAt, demo: true },
            detail: {
                nhanVienId: null, ngayNhan: null, ngayHenTra: null, hanGiuCho: null, ngayTra: null, tinhTrangSach: null,
                tienPhatTre: 0, tienPhatHuHai: 0, tienPhatKhongNhan: 0, tongTienPhat: 0, trangThaiPhat: "khongCo",
                ngayThanhToanPhat: null, nguoiThuPhatId: null, lyDoTuChoi: null, soLanGiaHan: 0, ngayGiaHanGanNhat: null,
                createdAt, updatedAt: createdAt, demo: true, ...detail
            }
        });
    }

    // 1) Lượt mượn đã giao sách: số lượt mỗi ngày tăng dần theo thời gian, không có Chủ nhật.
    const totalDays = dayDiff(from, today);
    for (let offset = 0; offset <= totalDays; offset++) {
        const day = addDays(from, offset);
        if (day.getDay() === 0) continue;
        const progress = offset / totalDays;
        let count = Math.round(random() * (1.2 + progress * 2.4) + (day.getDay() === 6 ? 0.6 : 0));
        if (offset > totalDays - 7) count = Math.max(count, 2); // tuần gần nhất luôn có lượt mượn (biểu đồ tuần)
        for (let k = 0; k < count; k++) {
            const span = pick([7, 10, 14, 14, 14]);
            // Ngày nhận lưu lúc 0 giờ giống khi thủ thư giao sách trên giao diện; giờ giao thật chỉ ghi vào updatedAt.
            const pickedAt = atHour(day, randInt(8, 18));
            const ngayNhan = startOfDay(day);
            const ngayHenTra = addDays(startOfDay(day), span);
            // Ngày trả: phần lớn trả đúng hoặc sớm, khoảng 18% trả trễ 1–9 ngày.
            const late = random() < 0.18;
            let returnDay = skipSunday(addDays(startOfDay(day), late ? span + randInt(1, 9) : randInt(3, span)));
            const returned = returnDay <= today && !(offset > totalDays - 4 && random() < 0.85);
            const choice = choose(!returned);
            if (!choice) continue;
            const { reader, book } = choice;
            const requestAt = atHour(addDays(day, -randInt(0, 3)), randInt(7, 21));
            const detail = {
                sachId: book._id,
                nhanVienId: pick(staff)._id,
                ngayMuon: startOfDay(day),
                hanTraDuKien: addDays(startOfDay(day), span),
                trangThaiDuyet: "daDuyet",
                hanGiuCho: holdDeadline(startOfDay(day), requestAt),
                ngayNhan,
                ngayHenTra
            };
            // Một số lượt đang mượn đã gia hạn thêm 14 ngày.
            if (!returned && random() < 0.15 && ngayHenTra >= today) {
                detail.ngayHenTra = addDays(ngayHenTra, 14);
                detail.soLanGiaHan = 1;
                detail.ngayGiaHanGanNhat = addDays(startOfDay(day), randInt(2, 5));
            }
            let updatedAt = pickedAt;
            if (returned) {
                const daysLate = Math.max(0, dayDiff(ngayHenTra, returnDay));
                const damaged = random() < 0.05;
                const tienPhatTre = daysLate * LATE_FEE_PER_DAY;
                const tienPhatHuHai = damaged ? REPAIRABLE_DAMAGE_FEE : 0;
                const tong = tienPhatTre + tienPhatHuHai;
                // Ngày trả cũng lưu lúc 0 giờ (giao diện gửi ngày dạng yyyy-mm-dd); giờ trả thật chỉ ghi vào updatedAt.
                const returnedAt = new Date(Math.min(now.getTime(), atHour(returnDay, randInt(8, 19)).getTime()));
                const ngayTra = startOfDay(returnDay);
                updatedAt = returnedAt;
                Object.assign(detail, {
                    ngayTra,
                    tinhTrangSach: damaged ? "huHaiNhe" : "tot",
                    tienPhatTre, tienPhatHuHai, tongTienPhat: tong,
                    // Phạt cũ phần lớn đã nộp; phạt trong 3 tuần gần đây còn một nửa chưa nộp.
                    trangThaiPhat: tong === 0 ? "khongCo" : (dayDiff(returnDay, today) > 21 || random() < 0.5 ? "daThanhToan" : "chuaThanhToan")
                });
                if (detail.trangThaiPhat === "daThanhToan") {
                    // Nộp phạt trong vài ngày sau khi trả, không muộn hơn hôm nay.
                    const payDay = addDays(returnDay, randInt(0, 4));
                    detail.ngayThanhToanPhat = atHour(payDay > today ? returnDay : payDay, randInt(8, 19));
                    detail.nguoiThuPhatId = admin ? admin._id : null;
                }
                reviewCandidates.push({ readerId: reader._id, sachId: book._id, after: returnedAt });
            }
            detail.updatedAt = updatedAt;
            pushLoan(reader, requestAt, detail);
        }
    }

    // 1b) Vài cuốn đang mượn đã quá hạn trả (nhận 18–30 ngày trước, mượn 7–14 ngày, chưa trả) cho ô "Quá hạn".
    for (let i = 0; i < 6; i++) {
        const day = skipSunday(addDays(today, -randInt(18, 30)));
        const span = pick([7, 10, 14]);
        const choice = choose(true);
        if (!choice) continue;
        const requestAt = atHour(addDays(day, -randInt(0, 2)), randInt(7, 21));
        pushLoan(choice.reader, requestAt, {
            sachId: choice.book._id, nhanVienId: pick(staff)._id, ngayMuon: startOfDay(day), hanTraDuKien: addDays(startOfDay(day), span),
            trangThaiDuyet: "daDuyet", hanGiuCho: holdDeadline(startOfDay(day), requestAt),
            ngayNhan: startOfDay(day), ngayHenTra: addDays(startOfDay(day), span), updatedAt: atHour(day, randInt(8, 18))
        });
    }

    // 2) Phiếu bị từ chối và phiếu quá hạn nhận (đã nộp phạt), rải rác trong 6 tháng.
    for (let i = 0; i < 9; i++) {
        const day = skipSunday(addDays(from, randInt(5, totalDays - 3)));
        const choice = choose(false);
        const requestAt = atHour(addDays(day, -1), randInt(8, 21));
        pushLoan(choice.reader, requestAt, {
            sachId: choice.book._id, ngayMuon: startOfDay(day), hanTraDuKien: addDays(startOfDay(day), 14),
            trangThaiDuyet: "tuChoi", lyDoTuChoi: pick(LY_DO_TU_CHOI), updatedAt: atHour(day, randInt(8, 11))
        });
    }
    for (let i = 0; i < 5; i++) {
        const day = skipSunday(addDays(from, randInt(10, totalDays - 5)));
        const choice = choose(false);
        const requestAt = atHour(addDays(day, -1), randInt(8, 21));
        const paid = random() < 0.7;
        pushLoan(choice.reader, requestAt, {
            sachId: choice.book._id, nhanVienId: pick(staff)._id, ngayMuon: startOfDay(day), hanTraDuKien: addDays(startOfDay(day), 14),
            trangThaiDuyet: "quaHanNhan", hanGiuCho: holdDeadline(startOfDay(day), requestAt),
            tienPhatKhongNhan: NO_SHOW_FEE, tongTienPhat: NO_SHOW_FEE,
            trangThaiPhat: paid ? "daThanhToan" : "chuaThanhToan",
            ngayThanhToanPhat: paid ? atHour(addDays(day, randInt(2, 6)), 10) : null,
            nguoiThuPhatId: paid && admin ? admin._id : null,
            updatedAt: atHour(addDays(day, 1), 1)
        });
    }

    // 3) Việc đang chờ thủ thư: yêu cầu chờ duyệt (hẹn nhận từ hôm nay) và phiếu đã duyệt đang giữ chỗ 24 giờ.
    for (let i = 0; i < 7; i++) {
        const choice = choose(true);
        if (!choice) continue;
        const requestAt = new Date(now.getTime() - randInt(1, 36) * 60 * 60 * 1000);
        const ngayMuon = skipSunday(addDays(today, randInt(0, 3)));
        pushLoan(choice.reader, requestAt, {
            sachId: choice.book._id, ngayMuon, hanTraDuKien: addDays(ngayMuon, pick([7, 10, 14])), trangThaiDuyet: "choDuyet"
        });
    }
    for (let i = 0; i < 4; i++) {
        const choice = choose(true);
        if (!choice) continue;
        const requestAt = new Date(now.getTime() - randInt(6, 30) * 60 * 60 * 1000);
        const ngayMuon = i < 2 ? today : skipSunday(addDays(today, 1));
        pushLoan(choice.reader, requestAt, {
            sachId: choice.book._id, nhanVienId: pick(staff)._id, ngayMuon, hanTraDuKien: addDays(ngayMuon, 14),
            trangThaiDuyet: "daDuyet", hanGiuCho: holdDeadline(ngayMuon, now), updatedAt: now
        });
    }

    // Cấp mã phiếu theo thứ tự thời gian gửi yêu cầu rồi ghi vào database.
    loans.sort((a, b) => a.header.createdAt - b.header.createdAt);
    for (const loan of loans) {
        loan.header._id = new mongoose.Types.ObjectId();
        loan.header.maPhieu = await generateBusinessCode("phieuMuon", "PM");
        loan.detail.phieuMuonId = loan.header._id;
    }
    await PhieuMuon.collection.insertMany(loans.map(l => l.header));
    await ChiTietMuon.collection.insertMany(loans.map(l => l.detail));

    // Sách đang được mượn (đã nhận, chưa trả) rời khỏi kho.
    const onLoan = new Map();
    for (const { detail } of loans) {
        if (detail.ngayNhan && !detail.ngayTra) onLoan.set(String(detail.sachId), (onLoan.get(String(detail.sachId)) || 0) + 1);
    }
    for (const [sachId, count] of onLoan) await Sach.updateOne({ _id: sachId }, { $inc: { soQuyen: -count } });

    // 4) Đánh giá: khoảng 55% lượt đã trả có đánh giá (mỗi độc giả một đánh giá cho mỗi sách), phần lớn 4–5 sao.
    const reviewed = new Set();
    const existingReviews = await DanhGia.find().select("docGiaId sachId").lean();
    for (const r of existingReviews) reviewed.add(`${r.docGiaId}|${r.sachId}`);
    const reviews = [];
    for (const c of reviewCandidates) {
        const key = `${c.readerId}|${c.sachId}`;
        if (reviewed.has(key) || random() > 0.55) continue;
        reviewed.add(key);
        const at = new Date(Math.min(now.getTime(), c.after.getTime() + randInt(1, 72) * 60 * 60 * 1000));
        reviews.push({
            sachId: c.sachId, docGiaId: c.readerId, soSao: pickWeighted([5, 4, 3, 2], [46, 36, 14, 4]),
            binhLuan: pick(BINH_LUAN), an: false, lyDoAn: null, nguoiAnId: null, createdAt: at, updatedAt: at, demo: true
        });
    }
    if (reviews.length) await DanhGia.collection.insertMany(reviews);
    for (const sachId of new Set(reviews.map(r => String(r.sachId)))) await refreshBookRating(sachId);

    const count = status => loans.filter(l => status(l.detail)).length;
    console.log(JSON.stringify({
        docGiaMau: demoReaders.length,
        phieuMuon: loans.length,
        daTra: count(d => d.ngayTra),
        dangMuon: count(d => d.ngayNhan && !d.ngayTra),
        quaHan: count(d => d.ngayNhan && !d.ngayTra && d.ngayHenTra < today),
        choDuyet: count(d => d.trangThaiDuyet === "choDuyet"),
        choNhanSach: count(d => d.trangThaiDuyet === "daDuyet" && !d.ngayNhan),
        tuChoi: count(d => d.trangThaiDuyet === "tuChoi"),
        quaHanNhan: count(d => d.trangThaiDuyet === "quaHanNhan"),
        danhGia: reviews.length,
        tuNgay: from.toLocaleDateString("vi-VN")
    }, null, 2));
}

mongoose.connect(mongoUri())
    .then(() => (removeMode ? removeDemo() : addDemo()))
    .catch(error => {
        console.error("Không thể xử lý dữ liệu mẫu:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
