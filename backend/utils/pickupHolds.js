// Giữ chỗ sách đã duyệt: độc giả có 24 giờ để đến nhận. Quá hạn thì phiếu tự hủy (trạng thái
// "quaHanNhan"), quyển sách được nhả cho người khác mượn và độc giả bị phạt NO_SHOW_FEE.
const ChiTietMuon = require("../models/ChiTietMuon");
const PhieuMuon = require("../models/PhieuMuon");
const ThongBao = require("../models/ThongBao");
const TaiKhoan = require("../models/TaiKhoan");
const { notifyReader, notifyStaff } = require("./notifications");

const HOLD_HOURS = 24;
const NO_SHOW_FEE = 5000;
// Nhắc độc giả khi thời gian giữ chỗ còn lại không quá số giờ này.
const REMIND_BEFORE_HOURS = 6;
const HOUR_MS = 60 * 60 * 1000;
const DEFAULT_INTERVAL_MS = 15 * 60 * 1000;

// Phiếu đang giữ chỗ: đã duyệt, chưa nhận, chưa trả.
const HOLDING = { trangThaiDuyet: "daDuyet", ngayNhan: null, ngayTra: null };

// Hạn chót nhận sách: 24 giờ kể từ lúc được nhận sách, tức là từ 0 giờ ngày hẹn nhận,
// hoặc từ lúc duyệt nếu duyệt muộn hơn (để độc giả luôn có đủ 24 giờ sau khi được báo).
function holdDeadline(ngayMuon, approvedAt = new Date()) {
    const start = new Date(ngayMuon);
    start.setHours(0, 0, 0, 0);
    const from = Math.max(start.getTime(), new Date(approvedAt).getTime());
    return new Date(from + HOLD_HOURS * HOUR_MS);
}

// "14:30 30/11/2026" — giờ và ngày theo kiểu Việt Nam cho nội dung thông báo.
function formatDateTime(date) {
    const d = new Date(date);
    const time = d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", hour12: false });
    return `${time} ${d.toLocaleDateString("vi-VN")}`;
}

// Id độc giả sở hữu phiếu (lấy qua đầu phiếu).
async function readerOf(detail) {
    const header = await PhieuMuon.findById(detail.phieuMuonId).select("docGiaId").lean();
    return header ? header.docGiaId : null;
}

// Hủy một phiếu quá hạn giữ chỗ và ghi phạt. Điều kiện cập nhật kiểm tra lại trạng thái nên nếu
// nhân viên vừa giao sách hoặc tác vụ khác đã hủy trước thì không làm gì (trả về null).
async function expireHold(detailId, now = new Date()) {
    const expired = await ChiTietMuon.findOneAndUpdate(
        { _id: detailId, ...HOLDING, hanGiuCho: { $ne: null, $lte: now } },
        {
            $set: {
                trangThaiDuyet: "quaHanNhan",
                tienPhatKhongNhan: NO_SHOW_FEE,
                tongTienPhat: NO_SHOW_FEE,
                trangThaiPhat: "chuaThanhToan"
            }
        },
        { returnDocument: "after", runValidators: true }
    ).populate("sachId", "tenSach");
    if (!expired) return null;

    const tenSach = expired.sachId?.tenSach || "sách đã đặt";
    const fee = NO_SHOW_FEE.toLocaleString("vi-VN");
    await notifyReader(await readerOf(expired), {
        loai: "quaHanNhan",
        tieuDe: "Phiếu đặt trước đã bị hủy",
        noiDung: `Bạn không đến nhận "${tenSach}" trước ${formatDateTime(expired.hanGiuCho)} nên phiếu đã tự hủy. Tiền phạt: ${fee} đ, vui lòng thanh toán tại thư viện.`,
        chiTietMuonId: expired._id
    });
    await notifyStaff({
        loai: "quaHanNhan",
        tieuDe: "Phiếu quá hạn nhận sách",
        noiDung: `Phiếu đặt "${tenSach}" quá hạn nhận và đã tự hủy; quyển sách đã được nhả. Độc giả bị phạt ${fee} đ.`,
        chiTietMuonId: expired._id
    });
    return expired;
}

// Nhắc độc giả có phiếu sắp hết thời gian giữ chỗ (mỗi phiếu chỉ nhắc một lần).
async function remindExpiringHolds(now) {
    const soon = await ChiTietMuon.find({
        ...HOLDING,
        hanGiuCho: { $gt: now, $lte: new Date(now.getTime() + REMIND_BEFORE_HOURS * HOUR_MS) }
    }).populate("sachId", "tenSach").lean();

    let sent = 0;
    for (const detail of soon) {
        const docGiaId = await readerOf(detail);
        if (!docGiaId) continue;
        const accounts = await TaiKhoan.find({ docGiaId, active: true }).select("_id").lean();
        const fresh = [];
        for (const account of accounts) {
            if (!await ThongBao.exists({ taiKhoanId: account._id, chiTietMuonId: detail._id, loai: "sapHetGiuCho" })) {
                fresh.push(account._id);
            }
        }
        if (!fresh.length) continue;
        await ThongBao.insertMany(fresh.map(taiKhoanId => ({
            taiKhoanId,
            loai: "sapHetGiuCho",
            tieuDe: "Sắp hết thời gian giữ sách",
            noiDung: `Hãy đến nhận "${detail.sachId?.tenSach || "sách đã đặt"}" trước ${formatDateTime(detail.hanGiuCho)}. Quá hạn phiếu sẽ tự hủy và bị phạt ${NO_SHOW_FEE.toLocaleString("vi-VN")} đ.`,
            chiTietMuonId: detail._id
        })));
        sent += 1;
    }
    return sent;
}

// Một lượt xử lý giữ chỗ: gán hạn cho phiếu đã duyệt từ trước khi có tính năng này,
// nhắc phiếu sắp hết hạn, rồi hủy và phạt các phiếu đã quá hạn.
async function runPickupHolds({ now = new Date() } = {}) {
    // Phiếu cũ chưa có hạn giữ chỗ: cho thêm 24 giờ kể từ bây giờ thay vì hủy và phạt ngay.
    await ChiTietMuon.updateMany(
        { ...HOLDING, hanGiuCho: null },
        { $set: { hanGiuCho: new Date(now.getTime() + HOLD_HOURS * HOUR_MS) } }
    );

    const nhacNho = await remindExpiringHolds(now);
    const overdue = await ChiTietMuon.find({ ...HOLDING, hanGiuCho: { $lte: now } }).select("_id").lean();
    let daHuy = 0;
    for (const { _id } of overdue) {
        if (await expireHold(_id, now)) daHuy += 1;
    }
    return { nhacNho, daHuy };
}

// Chạy ngay khi server khởi động rồi lặp lại mỗi 15 phút.
function startPickupHoldScheduler({ intervalMs = DEFAULT_INTERVAL_MS } = {}) {
    const run = () => runPickupHolds()
        .then(({ nhacNho, daHuy }) => {
            if (nhacNho || daHuy) console.log(`Giữ chỗ: nhắc ${nhacNho} phiếu, hủy ${daHuy} phiếu quá hạn nhận`);
        })
        .catch(error => console.error("Không thể xử lý phiếu giữ chỗ:", error));

    run();
    const timer = setInterval(run, intervalMs);
    timer.unref();
    return timer;
}

module.exports = {
    HOLD_HOURS,
    NO_SHOW_FEE,
    holdDeadline,
    formatDateTime,
    expireHold,
    runPickupHolds,
    startPickupHoldScheduler
};
