// Xóa tài khoản kèm hồ sơ theo ràng buộc nghiệp vụ (dùng khi admin duyệt yêu cầu xóa tài khoản).
const mongoose = require("mongoose");
const TaiKhoan = require("../models/TaiKhoan");
const DocGia = require("../models/DocGia");
const NhanVien = require("../models/NhanVien");
const PhieuMuon = require("../models/PhieuMuon");
const ChiTietMuon = require("../models/ChiTietMuon");
const { removeAvatar } = require("./upload");
const { removeReaderReviews } = require("./reviews");

// Xóa bản ghi tài khoản và file ảnh đại diện của nó.
async function deleteAccountRecord(account) {
    await TaiKhoan.deleteOne({ _id: account._id });
    if (account.anhDaiDien) await removeAvatar(account.anhDaiDien);
}

// Tình trạng mượn của độc giả: số sách chưa trả và tiền phạt còn nợ.
async function readerObligations(docGiaId) {
    const headers = await PhieuMuon.find({ docGiaId }).select("_id").lean();
    const headerIds = headers.map(header => header._id);
    if (!headerIds.length) return { headerIds, dangMuon: 0, tienPhatNo: 0 };
    const [dangMuon, fines] = await Promise.all([
        ChiTietMuon.countDocuments({ phieuMuonId: { $in: headerIds }, ngayNhan: { $ne: null }, ngayTra: null }),
        ChiTietMuon.find({ phieuMuonId: { $in: headerIds }, trangThaiPhat: "chuaThanhToan" }).select("tongTienPhat").lean()
    ]);
    return {
        headerIds,
        dangMuon,
        tienPhatNo: fines.reduce((sum, item) => sum + (item.tongTienPhat || 0), 0)
    };
}

// Điều kiện tìm các phiếu chưa xong do nhân viên này phụ trách.
function openLoansFilter(nhanVienId) {
    return { nhanVienId, ngayTra: null, trangThaiDuyet: { $nin: ["tuChoi", "quaHanNhan"] } };
}

// Xóa tài khoản độc giả; không cho xóa khi còn sách chưa trả hoặc còn nợ phạt.
// Các yêu cầu đang chờ bị hủy; hồ sơ chỉ bị xóa khi độc giả không còn lịch sử mượn.
async function deleteReaderAccount(account) {
    const { headerIds, dangMuon, tienPhatNo } = await readerObligations(account.docGiaId);
    if (dangMuon > 0) {
        return { status: 409, message: `Độc giả còn ${dangMuon} cuốn sách chưa trả` };
    }
    if (tienPhatNo > 0) {
        return { status: 409, message: `Độc giả còn ${tienPhatNo.toLocaleString("vi-VN")} đ tiền phạt chưa thanh toán` };
    }

    // Hủy các yêu cầu còn đang chờ (chờ duyệt / chờ nhận sách), giữ lịch sử phiếu bị từ chối; bỏ đầu phiếu rỗng.
    if (headerIds.length) {
        await ChiTietMuon.deleteMany({
            phieuMuonId: { $in: headerIds },
            ngayNhan: null,
            ngayTra: null,
            trangThaiDuyet: { $in: ["choDuyet", "daDuyet"] }
        });
        const stillUsed = await ChiTietMuon.distinct("phieuMuonId", { phieuMuonId: { $in: headerIds } });
        const used = new Set(stillUsed.map(String));
        await PhieuMuon.deleteMany({ _id: { $in: headerIds.filter(id => !used.has(String(id))) } });
    }

    await deleteAccountRecord(account);
    // Hồ sơ độc giả có lịch sử mượn được giữ lại để đối chiếu; không có lịch sử thì xóa luôn.
    const coLichSu = await PhieuMuon.exists({ docGiaId: account.docGiaId });
    if (!coLichSu) {
        await DocGia.deleteOne({ _id: account.docGiaId });
        await removeReaderReviews(account.docGiaId);
    }
    return { ok: true, hoSoDaXoa: !coLichSu };
}

// Xóa tài khoản nhân viên. Phiếu đang phụ trách được chuyển cho nhân viên thay thế;
// không cho xóa admin cuối cùng.
async function deleteStaffAccount(account, replacementNhanVienId) {
    if (
        account.vaiTro === "admin" &&
        await TaiKhoan.countDocuments({ vaiTro: "admin", active: true, _id: { $ne: account._id } }) === 0
    ) {
        return { status: 409, message: "Không thể xóa admin duy nhất" };
    }

    const nhanVienId = account.nhanVienId;
    const openCount = await ChiTietMuon.countDocuments(openLoansFilter(nhanVienId));
    if (openCount > 0) {
        if (!replacementNhanVienId) {
            return {
                status: 409,
                code: "REPLACEMENT_REQUIRED",
                count: openCount,
                message: `Nhân viên đang phụ trách ${openCount} phiếu chưa hoàn tất; hãy chọn người nhận bàn giao`
            };
        }
        if (!mongoose.isValidObjectId(replacementNhanVienId) || String(replacementNhanVienId) === String(nhanVienId)) {
            return { status: 400, message: "Nhân viên nhận bàn giao không hợp lệ" };
        }
        if (!await NhanVien.exists({ _id: replacementNhanVienId })) {
            return { status: 404, message: "Không tìm thấy nhân viên nhận bàn giao" };
        }
        await ChiTietMuon.updateMany(openLoansFilter(nhanVienId), { $set: { nhanVienId: replacementNhanVienId } });
    }

    await deleteAccountRecord(account);
    await NhanVien.deleteOne({ _id: nhanVienId });
    return { ok: true, hoSoDaXoa: true, soPhieuBanGiao: openCount };
}

// Xóa tài khoản theo loại hồ sơ gắn với nó (độc giả hoặc nhân viên). Trả về { status, message } khi không xóa được.
async function deleteAccountWithProfile(account, { replacementNhanVienId } = {}) {
    if (account.docGiaId) return deleteReaderAccount(account);
    if (account.nhanVienId) return deleteStaffAccount(account, replacementNhanVienId);
    return { status: 409, message: "Tài khoản không gắn hồ sơ độc giả hoặc nhân viên" };
}

module.exports = { deleteAccountRecord, deleteAccountWithProfile, readerObligations, openLoansFilter };
