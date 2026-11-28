// Tác vụ nền: nhắc độc giả khi sách sắp đến hạn trả hoặc đã quá hạn.
const ChiTietMuon = require("../models/ChiTietMuon");
const PhieuMuon = require("../models/PhieuMuon");
const ThongBao = require("../models/ThongBao");
const TaiKhoan = require("../models/TaiKhoan");

const REMIND_DAYS_BEFORE = 2;
const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000;

// Mốc 0 giờ của một ngày.
function startOfDay(date) {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);
    return result;
}

// Định dạng ngày theo kiểu Việt Nam cho nội dung thông báo.
function formatDate(date) {
    return new Date(date).toLocaleDateString("vi-VN");
}

// Trả về "quaHan", "sapDenHan" hoặc null cho một hạn trả so với ngày hiện tại.
function classifyDueDate(ngayHenTra, now = new Date(), daysBefore = REMIND_DAYS_BEFORE) {
    if (!ngayHenTra) return null;
    const today = startOfDay(now);
    const due = startOfDay(ngayHenTra);
    if (due < today) return "quaHan";
    const limit = new Date(today);
    limit.setDate(limit.getDate() + daysBefore);
    return due <= limit ? "sapDenHan" : null;
}

// Gửi thông báo nhắc cho độc giả có sách sắp đến hạn hoặc đã quá hạn.
// Mỗi phiếu chỉ được nhắc một lần cho mỗi loại nhắc ứng với một hạn trả (kiểm tra thông báo đã gửi trước khi tạo).
async function runLoanReminders({ now = new Date(), daysBefore = REMIND_DAYS_BEFORE } = {}) {
    const limit = startOfDay(now);
    limit.setDate(limit.getDate() + daysBefore + 1);

    const loans = await ChiTietMuon.find({
        ngayNhan: { $ne: null },
        ngayTra: null,
        ngayHenTra: { $ne: null, $lt: limit }
    })
        .populate("sachId", "tenSach")
        .lean();

    const result = { sapDenHan: 0, quaHan: 0 };
    if (!loans.length) return result;

    const headers = await PhieuMuon.find({
        _id: { $in: loans.map(loan => loan.phieuMuonId) }
    }).select("docGiaId").lean();
    const readerByHeader = new Map(headers.map(header => [String(header._id), header.docGiaId]));

    const readerIds = [...new Set(headers.map(header => String(header.docGiaId)))];
    const accounts = await TaiKhoan.find({ docGiaId: { $in: readerIds }, active: true })
        .select("_id docGiaId").lean();
    const accountsByReader = new Map();
    for (const account of accounts) {
        const key = String(account.docGiaId);
        if (!accountsByReader.has(key)) accountsByReader.set(key, []);
        accountsByReader.get(key).push(account._id);
    }

    for (const loan of loans) {
        const loai = classifyDueDate(loan.ngayHenTra, now, daysBefore);
        if (!loai) continue;
        const readerId = readerByHeader.get(String(loan.phieuMuonId));
        const accountIds = accountsByReader.get(String(readerId)) || [];
        const tenSach = loan.sachId?.tenSach || "sách đang mượn";

        for (const taiKhoanId of accountIds) {
            const key = { taiKhoanId, chiTietMuonId: loan._id, loai, hanTra: loan.ngayHenTra };
            if (await ThongBao.exists(key)) continue;
            try {
                await ThongBao.create({
                    ...key,
                    tieuDe: loai === "quaHan" ? "Sách đã quá hạn trả" : "Sách sắp đến hạn trả",
                    noiDung: loai === "quaHan"
                        ? `"${tenSach}" đã quá hạn trả từ ngày ${formatDate(loan.ngayHenTra)}. Vui lòng trả sách sớm để hạn chế tiền phạt.`
                        : `"${tenSach}" cần được trả trước hết ngày ${formatDate(loan.ngayHenTra)}.`
                });
                result[loai] += 1;
            } catch (error) {
                if (error.code !== 11000) throw error;
            }
        }
    }
    return result;
}

// Chạy nhắc hạn trả ngay khi server khởi động rồi lặp lại theo chu kỳ intervalMs.
function startLoanReminderScheduler({ intervalMs = DEFAULT_INTERVAL_MS } = {}) {
    const run = () => runLoanReminders()
        .then(result => {
            if (result.sapDenHan || result.quaHan) {
                console.log(`Đã gửi nhắc hạn trả: ${result.sapDenHan} sắp đến hạn, ${result.quaHan} quá hạn`);
            }
        })
        .catch(error => console.error("Không thể chạy tác vụ nhắc hạn trả:", error));

    run();
    const timer = setInterval(run, intervalMs);
    timer.unref();
    return timer;
}

module.exports = {
    classifyDueDate,
    runLoanReminders,
    startLoanReminderScheduler,
    REMIND_DAYS_BEFORE
};
