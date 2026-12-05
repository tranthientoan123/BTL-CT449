// Quy tắc mượn theo từng độc giả:
// - Giới hạn số cuốn đang mở (chờ duyệt, chờ nhận, đang mượn, quá hạn) để một người không giữ quá nhiều sách.
// - Khóa tài khoản khi có khoản phạt quá hạn nộp. Trạng thái khóa này được tính từ chính các khoản phạt
//   (không ghi vào tài khoản), nên nộp đủ là tự mở, và dữ liệu cũ không phải sửa gì.
const PhieuMuon = require("../models/PhieuMuon");
const ChiTietMuon = require("../models/ChiTietMuon");
const { startOfDay, formatDate, formatMoney } = require("./format");

// 5 = số cuốn đang mở nhiều nhất của một độc giả trong dữ liệu có sẵn, nên không độc giả nào bị vượt giới hạn.
const MAX_OPEN_BOOKS = 5;
// Số ngày được nộp phạt kể từ ngày phát sinh (ngày trả sách, hoặc ngày hết giữ chỗ nếu không đến nhận).
const FINE_GRACE_DAYS = 7;
const OPEN_STATES = ["choDuyet", "daDuyet"];

async function readerHeaderIds(docGiaId) {
    const headers = await PhieuMuon.find({ docGiaId }).select("_id").lean();
    return headers.map(header => header._id);
}

// Số cuốn độc giả đang chiếm suất mượn: yêu cầu chờ duyệt, phiếu chờ nhận và sách chưa trả.
async function countOpenBooks(docGiaId) {
    const headerIds = await readerHeaderIds(docGiaId);
    if (!headerIds.length) return 0;
    return ChiTietMuon.countDocuments({
        phieuMuonId: { $in: headerIds },
        ngayTra: null,
        trangThaiDuyet: { $in: OPEN_STATES }
    });
}

// Thông báo khi vượt giới hạn; openCount là số cuốn đang mở trước khi gửi yêu cầu này.
function borrowLimitMessage(openCount) {
    const remaining = Math.max(0, MAX_OPEN_BOOKS - openCount);
    return remaining > 0
        ? `Mỗi độc giả được mượn tối đa ${MAX_OPEN_BOOKS} cuốn cùng lúc (tính cả yêu cầu đang chờ). Hiện đang có ${openCount} cuốn nên chỉ gửi thêm được ${remaining} cuốn.`
        : `Mỗi độc giả được mượn tối đa ${MAX_OPEN_BOOKS} cuốn cùng lúc (tính cả yêu cầu đang chờ). Hiện đã đủ ${openCount} cuốn; hãy trả sách hoặc hủy bớt yêu cầu trước.`;
}

// Ngày cuối cùng được nộp một khoản phạt (0 giờ của ngày đó); null nếu không có khoản phạt chưa nộp.
function fineDeadline(detail) {
    if (!detail || detail.trangThaiPhat !== "chuaThanhToan") return null;
    const issuedAt = detail.ngayTra || detail.hanGiuCho;
    if (!issuedAt) return null;
    const deadline = startOfDay(issuedAt);
    deadline.setDate(deadline.getDate() + FINE_GRACE_DAYS);
    return deadline;
}

// Gộp các khoản phạt chưa nộp của một độc giả: tổng nợ, phần đã quá hạn nộp, hạn nộp gần nhất còn lại.
function summarizeFines(fines, today = startOfDay()) {
    const status = { tongNo: 0, noQuaHan: 0, hanNopGanNhat: null, locked: false };
    for (const fine of fines) {
        const amount = fine.tongTienPhat || 0;
        status.tongNo += amount;
        const deadline = fineDeadline({ ...fine, trangThaiPhat: "chuaThanhToan" });
        if (deadline && deadline < today) {
            status.noQuaHan += amount;
            status.locked = true;
        } else if (deadline && (!status.hanNopGanNhat || deadline < status.hanNopGanNhat)) {
            status.hanNopGanNhat = deadline;
        }
    }
    return status;
}

const FINE_FIELDS = "phieuMuonId tongTienPhat ngayTra hanGiuCho";

// Tình trạng nợ phạt của một độc giả (locked = true thì tài khoản đang bị khóa).
async function fineStatus(docGiaId, now = new Date()) {
    const headerIds = await readerHeaderIds(docGiaId);
    const fines = headerIds.length
        ? await ChiTietMuon.find({ phieuMuonId: { $in: headerIds }, trangThaiPhat: "chuaThanhToan" })
            .select(FINE_FIELDS).lean()
        : [];
    return summarizeFines(fines, startOfDay(now));
}

// Tình trạng nợ phạt của mọi độc giả đang nợ: Map docGiaId (chuỗi) -> tình trạng. Dùng cho các trang danh sách.
async function fineStatusByReader(now = new Date()) {
    const fines = await ChiTietMuon.find({ trangThaiPhat: "chuaThanhToan" }).select(FINE_FIELDS).lean();
    const headers = await PhieuMuon.find({ _id: { $in: [...new Set(fines.map(fine => String(fine.phieuMuonId)))] } })
        .select("docGiaId").lean();
    const readerOf = new Map(headers.map(header => [String(header._id), String(header.docGiaId)]));
    const grouped = new Map();
    for (const fine of fines) {
        const docGiaId = readerOf.get(String(fine.phieuMuonId));
        if (!docGiaId) continue;
        if (!grouped.has(docGiaId)) grouped.set(docGiaId, []);
        grouped.get(docGiaId).push(fine);
    }
    const today = startOfDay(now);
    return new Map([...grouped].map(([docGiaId, list]) => [docGiaId, summarizeFines(list, today)]));
}

// Thông báo khóa: forStaff = true khi người đọc là thủ thư/admin đang thao tác hộ độc giả.
function fineLockMessage(status, { forStaff = false } = {}) {
    const amount = formatMoney(status.noQuaHan);
    return forStaff
        ? `Tài khoản độc giả đang bị khóa vì còn ${amount} tiền phạt quá ${FINE_GRACE_DAYS} ngày chưa nộp. Hãy thu phạt trước.`
        : `Tài khoản bị khóa vì còn ${amount} tiền phạt quá ${FINE_GRACE_DAYS} ngày chưa nộp. Vui lòng nộp phạt tại thư viện, tài khoản sẽ tự mở khóa.`;
}

// Câu nhắc hạn nộp kèm theo thông báo phát sinh phạt.
function fineDeadlineNote(deadline) {
    return `Hạn nộp: hết ngày ${formatDate(deadline)}; quá hạn tài khoản sẽ bị khóa đến khi nộp đủ.`;
}

module.exports = {
    MAX_OPEN_BOOKS,
    FINE_GRACE_DAYS,
    countOpenBooks,
    borrowLimitMessage,
    fineDeadline,
    summarizeFines,
    fineStatus,
    fineStatusByReader,
    fineLockMessage,
    fineDeadlineNote
};
