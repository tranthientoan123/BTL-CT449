const mongoose = require("mongoose");
const ChiTietMuon = require("../models/ChiTietMuon");
const PhieuMuon = require("../models/PhieuMuon");
const Sach = require("../models/Sach");
const DocGia = require("../models/DocGia");
const NhanVien = require("../models/NhanVien");
const generateBusinessCode = require("../utils/generateBusinessCode");
const { countReservations } = require("../utils/bookAvailability");
const { notifyReader, notifyStaff } = require("../utils/notifications");

const MAX_LOAN_DAYS = 14;
const LATE_FEE_PER_DAY = 10000;
const REPAIRABLE_DAMAGE_FEE = 15000;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function formatDate(date) {
    return new Date(date).toLocaleDateString("vi-VN");
}

function formatMoney(value) {
    return `${Number(value || 0).toLocaleString("vi-VN")} đ`;
}

async function bookTitle(sachId) {
    const sach = await Sach.findById(sachId).select("tenSach").lean();
    return sach ? sach.tenSach : "sách";
}

async function readerIdOf(detail) {
    const header = await PhieuMuon.findById(detail.phieuMuonId).select("docGiaId").lean();
    return header ? header.docGiaId : null;
}

// Trạng thái tổng hợp của một chi tiết mượn để hiển thị và thống kê.
function getLoanStatus(detail, today = startOfToday()) {
    const trangThaiDuyet = detail.trangThaiDuyet ||
        (detail.legacyMuonSachId ? "daDuyet" : "choDuyet");
    if (detail.ngayTra) return "daTra";
    if (trangThaiDuyet === "tuChoi") return "tuChoi";
    if (trangThaiDuyet === "choDuyet") return "choDuyet";
    if (!detail.ngayNhan) return "choNhanSach";
    if (detail.ngayHenTra) {
        const due = new Date(detail.ngayHenTra);
        due.setHours(0, 0, 0, 0);
        if (due < today) return "quaHan";
    }
    return "dangMuon";
}

function parseDateOnly(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return null;
    }

    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    if (
        date.getFullYear() !== year ||
        date.getMonth() !== month - 1 ||
        date.getDate() !== day
    ) {
        return null;
    }

    date.setHours(0, 0, 0, 0);
    return date;
}

function normalizeRequestedBookIds(body) {
    const rawIds = Array.isArray(body && body.sachIds)
        ? body.sachIds
        : body && body.sachId
            ? [body.sachId]
            : [];
    if (!rawIds.length || rawIds.some(id => !mongoose.isValidObjectId(id))) {
        return null;
    }

    const ids = rawIds.map(String);
    return new Set(ids).size === ids.length ? ids : null;
}

function toLoanResponse(detail, header) {
    const detailData = typeof detail.toObject === "function"
        ? detail.toObject()
        : detail;
    const headerData = typeof header.toObject === "function"
        ? header.toObject()
        : header;

    return {
        ...detailData,
        phieuMuonId: headerData._id,
        maPhieu: headerData.maPhieu || null,
        docGiaId: headerData.docGiaId || null,
        trangThaiDuyet: detailData.trangThaiDuyet ||
            (detailData.legacyMuonSachId ? "daDuyet" : "choDuyet"),
        soLanGiaHan: detailData.soLanGiaHan || 0,
        trangThai: getLoanStatus(detailData)
    };
}

function startOfToday() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
}

function addCalendarDays(date, days) {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

function getRenewalDate(detail, today = startOfToday()) {
    if (
        detail.trangThaiDuyet !== "daDuyet" ||
        !detail.ngayNhan ||
        detail.ngayTra ||
        !detail.ngayHenTra ||
        Number(detail.soLanGiaHan || 0) >= 1
    ) {
        return null;
    }

    const currentDueDate = new Date(detail.ngayHenTra);
    currentDueDate.setHours(0, 0, 0, 0);
    if (currentDueDate < today) {
        return null;
    }
    return addCalendarDays(currentDueDate, MAX_LOAN_DAYS);
}

function calendarDayDistance(startDate, endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const startDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
    const endDay = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
    return Math.floor((endDay - startDay) / MILLISECONDS_PER_DAY);
}

async function getAll(req, res) {
    try {
        if (req.account.vaiTro === "docgia" && !req.account.docGiaId) {
            return res.status(403).json({
                message: "Tài khoản chưa liên kết hồ sơ độc giả"
            });
        }

        const filter = req.account.vaiTro === "docgia"
            ? { docGiaId: req.account.docGiaId }
            : {};
        const headers = await PhieuMuon.find(filter)
            .populate("docGiaId", "maDocGia hoLot ten")
            .lean();
        if (!headers.length) {
            return res.json([]);
        }

        const headersById = new Map(
            headers.map(header => [String(header._id), header])
        );
        const details = await ChiTietMuon.find({
            phieuMuonId: { $in: headers.map(header => header._id) }
        })
            .populate("sachId", "maSach tenSach anhBia")
            .populate("nhanVienId", "msnv hoTenNV chucVu")
            .sort({ createdAt: -1, _id: -1 })
            .lean();

        return res.json(details.flatMap(detail => {
            const header = headersById.get(String(detail.phieuMuonId));
            return header ? [toLoanResponse(detail, header)] : [];
        }));
    } catch (error) {
        return res.status(500).json({
            message: "Lỗi lấy danh sách mượn sách",
            error: error.message
        });
    }
}

async function getById(req, res) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({
                message: "Không tìm thấy thông tin mượn sách"
            });
        }

        const detail = await ChiTietMuon.findById(req.params.id)
            .populate("sachId", "maSach tenSach anhBia")
            .populate("nhanVienId", "msnv hoTenNV chucVu")
            .lean();
        if (!detail) {
            return res.status(404).json({
                message: "Không tìm thấy thông tin mượn sách"
            });
        }

        const header = await PhieuMuon.findById(detail.phieuMuonId)
            .populate("docGiaId", "maDocGia hoLot ten")
            .lean();
        if (!header) {
            return res.status(404).json({
                message: "Không tìm thấy thông tin mượn sách"
            });
        }

        const docGiaId = header.docGiaId && header.docGiaId._id
            ? header.docGiaId._id
            : header.docGiaId;
        if (
            req.account.vaiTro === "docgia" &&
            String(docGiaId) !== String(req.account.docGiaId)
        ) {
            return res.status(404).json({
                message: "Không tìm thấy thông tin mượn sách"
            });
        }

        return res.json(toLoanResponse(detail, header));
    } catch (error) {
        return res.status(500).json({
            message: "Lỗi tìm thông tin mượn sách",
            error: error.message
        });
    }
}

async function create(req, res) {
    const ngayMuon = parseDateOnly(req.body && req.body.ngayMuon);
    if (!ngayMuon) {
        return res.status(400).json({
            message: "Ngày hẹn mượn không hợp lệ"
        });
    }
    if (ngayMuon < startOfToday()) {
        return res.status(400).json({
            message: "Ngày hẹn mượn không được trước ngày hiện tại"
        });
    }

    const sachIds = normalizeRequestedBookIds(req.body);
    if (!sachIds) {
        return res.status(400).json({
            message: "Danh sách sách không hợp lệ hoặc có sách bị lặp"
        });
    }

    try {
        const docGiaId = req.account.vaiTro === "docgia"
            ? req.account.docGiaId
            : req.body.docGiaId;
        if (!docGiaId) {
            return res.status(403).json({
                message: "Tài khoản chưa liên kết hồ sơ độc giả"
            });
        }
        if (!mongoose.isValidObjectId(docGiaId)) {
            return res.status(400).json({ message: "Mã độc giả không hợp lệ" });
        }

        let nhanVienId = null;
        if (req.account.vaiTro === "nhanvien") {
            nhanVienId = req.account.nhanVienId;
            if (!nhanVienId) {
                return res.status(403).json({
                    message: "Tài khoản chưa liên kết hồ sơ nhân viên"
                });
            }
        } else if (req.account.vaiTro === "admin") {
            nhanVienId = req.body.nhanVienId || null;
        }
        if (nhanVienId && !mongoose.isValidObjectId(nhanVienId)) {
            return res.status(400).json({
                message: "Mã nhân viên phụ trách không hợp lệ"
            });
        }

        if (!await DocGia.findById(docGiaId)) {
            return res.status(400).json({ message: "Mã độc giả không tồn tại" });
        }
        if (nhanVienId && !await NhanVien.findById(nhanVienId)) {
            return res.status(400).json({
                message: "Nhân viên lập phiếu không tồn tại"
            });
        }

        const books = await Sach.find({ _id: { $in: sachIds } })
            .select("_id tenSach soQuyen")
            .lean();
        if (books.length !== sachIds.length) {
            return res.status(400).json({
                message: "Một hoặc nhiều mã sách không tồn tại"
            });
        }

        const reservations = await countReservations(sachIds);
        const outOfStock = books.filter(book =>
            (book.soQuyen || 0) - (reservations.get(String(book._id)) || 0) <= 0
        );
        if (outOfStock.length) {
            return res.status(409).json({
                message: `Sách hiện đã hết, không thể mượn: ${outOfStock.map(book => book.tenSach).join(", ")}`,
                sachHetHang: outOfStock.map(book => book._id)
            });
        }

        const readerHeaders = await PhieuMuon.find({ docGiaId }).select("_id").lean();
        const openDetails = readerHeaders.length
            ? await ChiTietMuon.find({
                phieuMuonId: { $in: readerHeaders.map(header => header._id) },
                sachId: { $in: sachIds },
                ngayTra: null,
                trangThaiDuyet: { $ne: "tuChoi" }
            }).select("sachId").lean()
            : [];
        if (openDetails.length) {
            const openIds = new Set(openDetails.map(detail => String(detail.sachId)));
            return res.status(409).json({
                message: `Độc giả đang có yêu cầu hoặc đang mượn: ${books.filter(book => openIds.has(String(book._id))).map(book => book.tenSach).join(", ")}`
            });
        }

        let header;
        try {
            header = await PhieuMuon.create({
                maPhieu: await generateBusinessCode("phieuMuon", "PM"),
                docGiaId,
                nguonDuLieu: "app"
            });
            const details = await ChiTietMuon.insertMany(
                sachIds.map(sachId => ({
                    phieuMuonId: header._id,
                    sachId,
                    nhanVienId,
                    ngayMuon,
                    ngayNhan: null,
                    ngayHenTra: null,
                    ngayTra: null,
                    trangThaiDuyet: "choDuyet"
                }))
            );
            const response = toLoanResponse(details[0], header);
            response.chiTietMuons = details.map(detail =>
                toLoanResponse(detail, header)
            );

            const titles = books.map(book => book.tenSach).join(", ");
            if (req.account.vaiTro === "docgia") {
                await notifyStaff({
                    loai: "yeuCauMoi",
                    tieuDe: "Có yêu cầu mượn sách mới",
                    noiDung: `Độc giả gửi yêu cầu mượn ${details.length} cuốn: ${titles}. Hẹn nhận ngày ${formatDate(ngayMuon)}.`,
                    chiTietMuonId: details[0]._id
                });
            }
            await notifyReader(docGiaId, {
                loai: "yeuCauMoi",
                tieuDe: "Đã gửi yêu cầu mượn sách",
                noiDung: `Yêu cầu mượn ${details.length} cuốn (${titles}) đang chờ thư viện duyệt.`,
                chiTietMuonId: details[0]._id
            });
            return res.status(201).json(response);
        } catch (error) {
            if (header) {
                try {
                    await ChiTietMuon.deleteMany({ phieuMuonId: header._id });
                    await PhieuMuon.deleteOne({ _id: header._id });
                } catch (cleanupError) {
                    return res.status(500).json({
                        message: "Không tạo được phiếu và không thể hoàn tác dữ liệu dở dang",
                        error: cleanupError.message
                    });
                }
            }
            return res.status(400).json({
                message: "Không thể tạo phiếu mượn",
                error: error.message
            });
        }
    } catch (error) {
        return res.status(400).json({
            message: "Không thể tạo phiếu mượn",
            error: error.message
        });
    }
}

async function confirmPickup(req, res) {
    try {
        const detail = await ChiTietMuon.findById(req.params.id);
        if (!detail) {
            return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
        }
        if (detail.ngayNhan || detail.ngayTra) {
            return res.status(409).json({
                message: "Phiếu này không còn ở trạng thái chờ nhận sách"
            });
        }
        if (detail.trangThaiDuyet !== "daDuyet" && !detail.legacyMuonSachId) {
            return res.status(409).json({
                message: "Phiếu chưa được duyệt"
            });
        }
        if (detail.ngayMuon > startOfToday()) {
            return res.status(409).json({
                message: "Chưa đến ngày hẹn nhận sách"
            });
        }

        let nhanVienId = detail.nhanVienId;
        if (req.account.vaiTro === "nhanvien") {
            nhanVienId = req.account.nhanVienId;
        } else if (req.account.vaiTro === "admin" && req.body && req.body.nhanVienId) {
            nhanVienId = req.body.nhanVienId;
        }
        if (!nhanVienId) {
            return res.status(400).json({
                message: "Cần chọn nhân viên chịu trách nhiệm giao sách"
            });
        }
        if (!mongoose.isValidObjectId(nhanVienId) || !await NhanVien.findById(nhanVienId)) {
            return res.status(400).json({
                message: "Nhân viên giao sách không tồn tại"
            });
        }

        const ngayHenTra = parseDateOnly(req.body && req.body.ngayHenTra);
        const ngayNhan = startOfToday();
        const hanTraToiDa = addCalendarDays(ngayNhan, MAX_LOAN_DAYS);
        if (!ngayHenTra || ngayHenTra <= ngayNhan || ngayHenTra > hanTraToiDa) {
            return res.status(400).json({
                message: "Hạn trả phải là ngày trong tương lai, tối đa 14 ngày kể từ ngày nhận"
            });
        }

        const sachConHang = await Sach.findOneAndUpdate(
            { _id: detail.sachId, soQuyen: { $gt: 0 } },
            { $inc: { soQuyen: -1 } },
            { returnDocument: "after" }
        );
        if (!sachConHang) {
            return res.status(409).json({
                message: "Sách hiện không còn quyển để giao"
            });
        }

        const detailDaNhan = await ChiTietMuon.findOneAndUpdate(
            {
                _id: detail._id,
                ngayNhan: null,
                ngayTra: null,
                $or: [
                    { trangThaiDuyet: "daDuyet" },
                    { trangThaiDuyet: { $exists: false }, legacyMuonSachId: { $ne: null } }
                ]
            },
            { $set: { ngayNhan, ngayHenTra, nhanVienId } },
            { returnDocument: "after", runValidators: true }
        );
        if (!detailDaNhan) {
            const rollback = await Sach.updateOne(
                { _id: detail.sachId },
                { $inc: { soQuyen: 1 } }
            );
            if (rollback.matchedCount !== 1) {
                throw new Error("Không thể hoàn tác số lượng sách");
            }
            return res.status(409).json({
                message: "Phiếu đã được xử lý bởi một thao tác khác"
            });
        }

        await notifyReader(await readerIdOf(detailDaNhan), {
            loai: "daNhanSach",
            tieuDe: "Đã nhận sách",
            noiDung: `Bạn đã nhận "${sachConHang.tenSach}". Hạn trả: ${formatDate(ngayHenTra)}.`,
            chiTietMuonId: detailDaNhan._id
        });
        return res.json(detailDaNhan);
    } catch (error) {
        return res.status(500).json({
            message: "Không thể xác nhận nhận sách",
            error: error.message
        });
    }
}

async function approve(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({
            message: "Yêu cầu không tồn tại hoặc đã được xử lý"
        });
    }

    try {
        const pending = await ChiTietMuon.findOne({
            _id: req.params.id,
            trangThaiDuyet: "choDuyet"
        }).select("sachId").lean();
        if (!pending) {
            return res.status(409).json({
                message: "Yêu cầu không tồn tại hoặc đã được xử lý"
            });
        }

        // Số quyển trong kho phải còn dư sau khi trừ các phiếu đã duyệt chưa nhận sách.
        const sach = await Sach.findById(pending.sachId).select("tenSach soQuyen").lean();
        if (!sach) {
            return res.status(409).json({ message: "Sách của yêu cầu không còn tồn tại" });
        }
        const reserved = (await countReservations([pending.sachId], {
            excludeDetailId: pending._id
        })).get(String(pending.sachId)) || 0;
        if ((sach.soQuyen || 0) - reserved <= 0) {
            return res.status(409).json({
                code: "OUT_OF_STOCK",
                message: `"${sach.tenSach}" không còn quyển để duyệt; hãy từ chối kèm lý do hoặc chờ sách được trả`
            });
        }

        const detail = await ChiTietMuon.findOneAndUpdate(
            { _id: req.params.id, trangThaiDuyet: "choDuyet" },
            { $set: { trangThaiDuyet: "daDuyet", lyDoTuChoi: null } },
            { returnDocument: "after", runValidators: true }
        );
        if (!detail) {
            return res.status(409).json({
                message: "Yêu cầu không tồn tại hoặc đã được xử lý"
            });
        }

        await notifyReader(await readerIdOf(detail), {
            loai: "daDuyet",
            tieuDe: "Yêu cầu mượn đã được duyệt",
            noiDung: `Yêu cầu mượn "${sach.tenSach}" đã được duyệt. Mời bạn đến thư viện nhận sách từ ngày ${formatDate(detail.ngayMuon)}.`,
            chiTietMuonId: detail._id
        });
        return res.json(detail);
    } catch (error) {
        return res.status(500).json({
            message: "Không thể duyệt yêu cầu mượn",
            error: error.message
        });
    }
}

async function reject(req, res) {
    const lyDoTuChoi = typeof (req.body && req.body.lyDoTuChoi) === "string"
        ? req.body.lyDoTuChoi.trim()
        : "";
    if (!lyDoTuChoi || lyDoTuChoi.length > 500) {
        return res.status(400).json({
            message: "Lý do từ chối là bắt buộc và không vượt quá 500 ký tự"
        });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({
            message: "Yêu cầu không tồn tại hoặc đã được xử lý"
        });
    }

    try {
        const detail = await ChiTietMuon.findOneAndUpdate(
            { _id: req.params.id, trangThaiDuyet: "choDuyet" },
            { $set: { trangThaiDuyet: "tuChoi", lyDoTuChoi } },
            { returnDocument: "after", runValidators: true }
        );
        if (!detail) {
            return res.status(409).json({
                message: "Yêu cầu không tồn tại hoặc đã được xử lý"
            });
        }

        await notifyReader(await readerIdOf(detail), {
            loai: "tuChoi",
            tieuDe: "Yêu cầu mượn bị từ chối",
            noiDung: `Yêu cầu mượn "${await bookTitle(detail.sachId)}" bị từ chối. Lý do: ${lyDoTuChoi}`,
            chiTietMuonId: detail._id
        });
        return res.json(detail);
    } catch (error) {
        return res.status(500).json({
            message: "Không thể từ chối yêu cầu mượn",
            error: error.message
        });
    }
}

async function renew(req, res) {
    try {
        if (req.account.vaiTro !== "docgia" || !req.account.docGiaId) {
            return res.status(403).json({
                message: "Chỉ độc giả được gia hạn sách"
            });
        }
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
        }

        const detail = await ChiTietMuon.findById(req.params.id);
        if (!detail) {
            return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
        }
        const header = await PhieuMuon.findById(detail.phieuMuonId).select("docGiaId");
        if (!header || String(header.docGiaId) !== String(req.account.docGiaId)) {
            return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
        }
        if (detail.trangThaiDuyet !== "daDuyet") {
            return res.status(409).json({
                message: "Chỉ phiếu đã được duyệt mới có thể gia hạn"
            });
        }
        if (!detail.ngayNhan || detail.ngayTra) {
            return res.status(409).json({
                message: "Chỉ sách đang được mượn mới có thể gia hạn"
            });
        }
        if (!detail.ngayHenTra) {
            return res.status(409).json({
                message: "Phiếu chưa có hạn trả để gia hạn"
            });
        }
        if (detail.soLanGiaHan >= 1) {
            return res.status(409).json({
                message: "Mỗi sách chỉ được gia hạn một lần"
            });
        }

        const today = startOfToday();
        const ngayHenTraMoi = getRenewalDate(detail, today);
        if (!ngayHenTraMoi) {
            return res.status(409).json({
                message: "Không thể gia hạn sách đã quá hạn"
            });
        }

        // Không gia hạn khi sách đang được độc giả khác chờ (yêu cầu chờ duyệt
        // hoặc đã duyệt chưa nhận) nhiều hơn số quyển còn trong kho.
        const sach = await Sach.findById(detail.sachId).select("tenSach soQuyen").lean();
        const dangCho = await ChiTietMuon.countDocuments({
            sachId: detail.sachId,
            ngayNhan: null,
            ngayTra: null,
            trangThaiDuyet: { $in: ["choDuyet", "daDuyet"] }
        });
        if (sach && dangCho > (sach.soQuyen || 0)) {
            return res.status(409).json({
                message: "Sách đang có độc giả khác đặt trước nên không thể gia hạn"
            });
        }

        const updatedDetail = await ChiTietMuon.findOneAndUpdate(
            {
                _id: detail._id,
                phieuMuonId: header._id,
                trangThaiDuyet: "daDuyet",
                ngayTra: null,
                ngayHenTra: detail.ngayHenTra,
                soLanGiaHan: 0
            },
            {
                $set: {
                    ngayHenTra: ngayHenTraMoi,
                    ngayGiaHanGanNhat: startOfToday()
                },
                $inc: { soLanGiaHan: 1 }
            },
            { returnDocument: "after", runValidators: true }
        );
        if (!updatedDetail) {
            return res.status(409).json({
                message: "Phiếu đã được thay đổi hoặc gia hạn bởi một thao tác khác"
            });
        }

        await notifyReader(header.docGiaId, {
            loai: "giaHan",
            tieuDe: "Gia hạn thành công",
            noiDung: `"${sach ? sach.tenSach : "Sách"}" đã được gia hạn. Hạn trả mới: ${formatDate(ngayHenTraMoi)}.`,
            chiTietMuonId: updatedDetail._id
        });
        return res.json(updatedDetail);
    } catch (error) {
        return res.status(500).json({
            message: "Không thể gia hạn sách",
            error: error.message
        });
    }
}

async function returnBook(req, res) {
    try {
        const detail = await ChiTietMuon.findById(req.params.id);
        if (!detail) {
            return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
        }
        if (!detail.ngayNhan) {
            return res.status(409).json({
                message: "Phiếu chưa được xác nhận nhận sách"
            });
        }
        if (detail.ngayTra) {
            return res.status(400).json({ message: "Phiếu này đã được trả" });
        }
        if (!detail.ngayHenTra) {
            return res.status(409).json({
                message: "Phiếu chưa có hạn trả; hãy cập nhật dữ liệu phiếu cũ trước"
            });
        }

        const ngayTra = parseDateOnly(req.body && req.body.ngayTra);
        if (!ngayTra || ngayTra < detail.ngayNhan || ngayTra > startOfToday()) {
            return res.status(400).json({
                message: "Ngày trả phải hợp lệ, không trước ngày nhận và không ở tương lai"
            });
        }

        const tinhTrangSach = req.body && req.body.tinhTrangSach;
        if (!["tot", "huHaiNhe", "rach"].includes(tinhTrangSach)) {
            return res.status(400).json({ message: "Tình trạng sách không hợp lệ" });
        }

        const sach = await Sach.findById(detail.sachId);
        if (!sach) {
            return res.status(409).json({
                message: "Không tìm thấy sách của phiếu mượn"
            });
        }

        const soNgayTre = Math.max(
            0,
            calendarDayDistance(detail.ngayHenTra, ngayTra)
        );
        const tienPhatTre = soNgayTre * LATE_FEE_PER_DAY;
        const tienPhatHuHai = tinhTrangSach === "huHaiNhe"
            ? REPAIRABLE_DAMAGE_FEE
            : tinhTrangSach === "rach"
                ? sach.donGia
                : 0;
        const tongTienPhat = tienPhatTre + tienPhatHuHai;

        const detailDaTra = await ChiTietMuon.findOneAndUpdate(
            { _id: req.params.id, ngayNhan: { $ne: null }, ngayTra: null },
            {
                $set: {
                    ngayTra,
                    tinhTrangSach,
                    tienPhatTre,
                    tienPhatHuHai,
                    tongTienPhat,
                    trangThaiPhat: tongTienPhat > 0 ? "chuaThanhToan" : "khongCo"
                }
            },
            { returnDocument: "after", runValidators: true }
        );
        if (!detailDaTra) {
            return res.status(409).json({ message: "Phiếu mượn đã được xử lý" });
        }

        if (tinhTrangSach !== "rach") {
            try {
                const capNhatSach = await Sach.updateOne(
                    { _id: detailDaTra.sachId },
                    { $inc: { soQuyen: 1 } }
                );
                if (capNhatSach.matchedCount === 0) {
                    throw new Error("Không tìm thấy sách của phiếu mượn");
                }
            } catch (error) {
                const rollback = await ChiTietMuon.updateOne(
                    { _id: detailDaTra._id, ngayTra },
                    {
                        $set: {
                            ngayTra: null,
                            tinhTrangSach: null,
                            tienPhatTre: 0,
                            tienPhatHuHai: 0,
                            tongTienPhat: 0,
                            trangThaiPhat: "khongCo"
                        }
                    }
                );
                if (rollback.modifiedCount !== 1) {
                    throw new Error(`Không thể hoàn tác ngày trả: ${error.message}`);
                }
                if (error.message === "Không tìm thấy sách của phiếu mượn") {
                    return res.status(409).json({ message: error.message });
                }
                throw error;
            }
        }

        await notifyReader(await readerIdOf(detailDaTra), {
            loai: "traSach",
            tieuDe: "Đã trả sách",
            noiDung: tongTienPhat > 0
                ? `Đã ghi nhận trả "${sach.tenSach}". Tiền phạt: ${formatMoney(tongTienPhat)} (trễ ${soNgayTre} ngày: ${formatMoney(tienPhatTre)}, hư hại: ${formatMoney(tienPhatHuHai)}).`
                : `Đã ghi nhận trả "${sach.tenSach}". Cảm ơn bạn đã trả sách đúng quy định.`,
            chiTietMuonId: detailDaTra._id
        });
        return res.json(detailDaTra);
    } catch (error) {
        return res.status(500).json({
            message: "Không thể trả sách",
            error: error.message
        });
    }
}

async function remove(req, res) {
    try {
        const detail = await ChiTietMuon.findById(req.params.id);
        if (!detail) {
            return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
        }
        const header = await PhieuMuon.findById(detail.phieuMuonId);
        if (!header) {
            return res.status(409).json({
                message: "Phiếu mượn không có thông tin đầu phiếu"
            });
        }

        if (req.account.vaiTro === "docgia") {
            if (String(header.docGiaId) !== String(req.account.docGiaId)) {
                return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
            }
            if (detail.ngayNhan || detail.ngayTra) {
                return res.status(409).json({
                    message: "Chỉ có thể hủy phiếu đặt trước chưa nhận sách"
                });
            }
        }
        if (detail.ngayNhan && !detail.ngayTra) {
            return res.status(409).json({
                message: "Không thể xóa phiếu mượn chưa trả sách"
            });
        }
        if (detail.trangThaiPhat === "chuaThanhToan") {
            return res.status(409).json({
                message: "Không thể xóa phiếu còn tiền phạt chưa thanh toán"
            });
        }

        const deleted = await ChiTietMuon.deleteOne({ _id: detail._id });
        if (deleted.deletedCount !== 1) {
            return res.status(409).json({
                message: "Phiếu đã được xử lý bởi một thao tác khác"
            });
        }
        if (!await ChiTietMuon.exists({ phieuMuonId: header._id })) {
            await PhieuMuon.deleteOne({ _id: header._id });
        }
        return res.json({ message: "Xóa phiếu mượn thành công" });
    } catch (error) {
        return res.status(500).json({
            message: "Không thể xóa phiếu mượn",
            error: error.message
        });
    }
}

// Nhân viên ghi nhận độc giả đã nộp tiền phạt của một chi tiết mượn.
async function payFine(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
    }
    try {
        const detail = await ChiTietMuon.findOneAndUpdate(
            { _id: req.params.id, trangThaiPhat: "chuaThanhToan" },
            {
                $set: {
                    trangThaiPhat: "daThanhToan",
                    ngayThanhToanPhat: new Date(),
                    nguoiThuPhatId: req.account._id
                }
            },
            { returnDocument: "after", runValidators: true }
        );
        if (!detail) {
            return res.status(409).json({
                message: "Phiếu không tồn tại hoặc không có tiền phạt chưa thanh toán"
            });
        }

        await notifyReader(await readerIdOf(detail), {
            loai: "thanhToanPhat",
            tieuDe: "Đã thanh toán tiền phạt",
            noiDung: `Thư viện đã ghi nhận khoản phạt ${formatMoney(detail.tongTienPhat)} cho "${await bookTitle(detail.sachId)}".`,
            chiTietMuonId: detail._id
        });
        return res.json(detail);
    } catch (error) {
        return res.status(500).json({
            message: "Không thể ghi nhận thanh toán tiền phạt",
            error: error.message
        });
    }
}

module.exports = {
    getAll,
    getById,
    create,
    confirmPickup,
    approve,
    reject,
    renew,
    returnBook,
    payFine,
    remove,
    parseDateOnly,
    normalizeRequestedBookIds,
    toLoanResponse,
    getRenewalDate,
    getLoanStatus,
    LATE_FEE_PER_DAY,
    REPAIRABLE_DAMAGE_FEE
};
