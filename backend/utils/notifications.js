const ThongBao = require("../models/ThongBao");
const TaiKhoan = require("../models/TaiKhoan");

const STAFF_ROLES = ["admin", "nhanvien"];

// Gửi thông báo không được làm hỏng thao tác nghiệp vụ chính:
// lỗi chỉ được ghi log, không ném ra ngoài.
async function notifyAccounts(accountIds, payload) {
    const ids = [...new Set(accountIds.map(String))];
    if (!ids.length) return 0;
    try {
        const docs = await ThongBao.insertMany(
            ids.map(taiKhoanId => ({ ...payload, taiKhoanId })),
            { ordered: false }
        );
        return docs.length;
    } catch (error) {
        if (error.code === 11000 || error.writeErrors) {
            return error.insertedDocs ? error.insertedDocs.length : 0;
        }
        console.error("Không thể tạo thông báo:", error);
        return 0;
    }
}

async function accountIdsOf(filter) {
    const accounts = await TaiKhoan.find({ ...filter, active: true }).select("_id").lean();
    return accounts.map(account => account._id);
}

async function notifyReader(docGiaId, payload) {
    if (!docGiaId) return 0;
    try {
        return notifyAccounts(await accountIdsOf({ docGiaId }), payload);
    } catch (error) {
        console.error("Không thể gửi thông báo cho độc giả:", error);
        return 0;
    }
}

async function notifyStaff(payload) {
    try {
        return notifyAccounts(await accountIdsOf({ vaiTro: { $in: STAFF_ROLES } }), payload);
    } catch (error) {
        console.error("Không thể gửi thông báo cho nhân viên:", error);
        return 0;
    }
}

async function notifyAdmins(payload) {
    try {
        return notifyAccounts(await accountIdsOf({ vaiTro: "admin" }), payload);
    } catch (error) {
        console.error("Không thể gửi thông báo cho admin:", error);
        return 0;
    }
}

const GROUP_FILTERS = {
    docgia: { vaiTro: "docgia" },
    nhanvien: { vaiTro: { $in: STAFF_ROLES } },
    tatca: {}
};

async function notifyGroup(group, payload) {
    const filter = GROUP_FILTERS[group];
    if (!filter) throw new Error("Nhóm nhận thông báo không hợp lệ");
    return notifyAccounts(await accountIdsOf(filter), payload);
}

module.exports = {
    notifyAccounts,
    notifyReader,
    notifyStaff,
    notifyAdmins,
    notifyGroup,
    GROUPS: Object.keys(GROUP_FILTERS)
};
