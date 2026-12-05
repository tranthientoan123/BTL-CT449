// Giữ chỗ sách đã duyệt: độc giả có 24 giờ để đến nhận. Quá hạn thì phiếu tự hủy (trạng thái
// "quaHanNhan"), quyển sách được nhả cho người khác mượn và độc giả bị phạt NO_SHOW_FEE.
const ChiTietMuon = require("../models/ChiTietMuon");
const ThongBao = require("../models/ThongBao");
const TaiKhoan = require("../models/TaiKhoan");
const { notifyReader, notifyStaff, readerIdOf } = require("./notifications");
const { startOfDay, formatDateTime } = require("./format");
const { fineDeadline, fineDeadlineNote } = require("./borrowRules");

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
    const from = Math.max(startOfDay(ngayMuon).getTime(), new Date(approvedAt).getTime());
    return new Date(from + HOLD_HOURS * HOUR_MS);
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
    await notifyReader(await readerIdOf(expired), {
        loai: "quaHanNhan",
        tieuDe: "Phiếu đặt trước đã bị hủy",
        noiDung: `Bạn không đến nhận "${tenSach}" trước ${formatDateTime(expired.hanGiuCho)} nên phiếu đã tự hủy. Tiền phạt: ${fee} đ, vui lòng thanh toán tại thư viện. ${fineDeadlineNote(fineDeadline(expired))}`,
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

const STALE_REQUEST_REASON = "Đã qua ngày hẹn nhận nhưng yêu cầu chưa được duyệt; vui lòng gửi yêu cầu mới";

// Yêu cầu chờ duyệt đã qua hết ngày hẹn nhận mà thư viện chưa duyệt thì tự từ chối (không phạt),
// để không nằm mãi trong danh sách chờ duyệt. Trả về số yêu cầu đã từ chối.
async function rejectStaleRequests(now) {
    const stale = await ChiTietMuon.find({
        trangThaiDuyet: "choDuyet",
        ngayTra: null,
        ngayMuon: { $lt: startOfDay(now) }
    }).select("_id").lean();

    let daTuChoi = 0;
    for (const { _id } of stale) {
        // Điều kiện kiểm tra lại "choDuyet": nếu nhân viên vừa duyệt/từ chối thì bỏ qua.
        const rejected = await ChiTietMuon.findOneAndUpdate(
            { _id, trangThaiDuyet: "choDuyet" },
            { $set: { trangThaiDuyet: "tuChoi", lyDoTuChoi: STALE_REQUEST_REASON } },
            { returnDocument: "after", runValidators: true }
        ).populate("sachId", "tenSach");
        if (!rejected) continue;
        daTuChoi += 1;
        await notifyReader(await readerIdOf(rejected), {
            loai: "tuChoi",
            tieuDe: "Yêu cầu mượn đã bị hủy",
            noiDung: `Yêu cầu mượn "${rejected.sachId?.tenSach || "sách"}" bị hủy. Lý do: ${STALE_REQUEST_REASON}.`,
            chiTietMuonId: rejected._id
        });
    }
    return daTuChoi;
}

// Nhắc độc giả có phiếu sắp hết thời gian giữ chỗ (mỗi phiếu chỉ nhắc một lần).
async function remindExpiringHolds(now) {
    const soon = await ChiTietMuon.find({
        ...HOLDING,
        hanGiuCho: { $gt: now, $lte: new Date(now.getTime() + REMIND_BEFORE_HOURS * HOUR_MS) }
    }).populate("sachId", "tenSach").lean();

    let sent = 0;
    for (const detail of soon) {
        const docGiaId = await readerIdOf(detail);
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
// nhắc phiếu sắp hết hạn, hủy và phạt các phiếu đã quá hạn, rồi từ chối yêu cầu chờ duyệt đã quá ngày hẹn.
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
    const daTuChoi = await rejectStaleRequests(now);
    return { nhacNho, daHuy, daTuChoi };
}

// Chạy ngay khi server khởi động rồi lặp lại mỗi 15 phút.
function startPickupHoldScheduler({ intervalMs = DEFAULT_INTERVAL_MS } = {}) {
    const run = () => runPickupHolds()
        .then(({ nhacNho, daHuy, daTuChoi }) => {
            if (nhacNho || daHuy || daTuChoi) {
                console.log(`Giữ chỗ: nhắc ${nhacNho} phiếu, hủy ${daHuy} phiếu quá hạn nhận, từ chối ${daTuChoi} yêu cầu quá ngày hẹn`);
            }
        })
        .catch(error => console.error("Không thể xử lý phiếu giữ chỗ:", error));

    run();
    const timer = setInterval(run, intervalMs);
    timer.unref();
    return timer;
}

module.exports = {
    NO_SHOW_FEE,
    holdDeadline,
    expireHold,
    runPickupHolds,
    startPickupHoldScheduler
};
