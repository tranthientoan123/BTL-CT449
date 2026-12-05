// Nghiệp vụ mượn trả: lập phiếu, duyệt/từ chối, giao sách, gia hạn, trả sách, tính và thu tiền phạt.
const mongoose = require("mongoose");
const ChiTietMuon = require("../models/ChiTietMuon");
const PhieuMuon = require("../models/PhieuMuon");
const Sach = require("../models/Sach");
const DocGia = require("../models/DocGia");
const NhanVien = require("../models/NhanVien");
const generateBusinessCode = require("../utils/generateBusinessCode");
const { countReservations } = require("../utils/bookAvailability");
const { notifyReader, notifyStaff, readerIdOf } = require("../utils/notifications");
const { NO_SHOW_FEE, holdDeadline, expireHold } = require("../utils/pickupHolds");
const { startOfDay, formatDate, formatDateTime, formatMoney } = require("../utils/format");
const {
    MAX_OPEN_BOOKS,
    countOpenBooks,
    borrowLimitMessage,
    fineDeadline,
    fineStatus,
    fineLockMessage,
    fineDeadlineNote
} = require("../utils/borrowRules");

// Phiếu đã kết thúc mà không mượn: bị từ chối hoặc quá hạn nhận. Không tính là phiếu đang mở.
const CLOSED_WITHOUT_LOAN = ["tuChoi", "quaHanNhan"];

const MAX_LOAN_DAYS = 14;
// Ngày hẹn nhận xa nhất (tính từ hôm nay). Phiếu đã duyệt giữ chỗ một quyển đến hết ngày hẹn nhận,
// nên không giới hạn thì một yêu cầu hẹn quá xa sẽ chiếm sách của người khác rất lâu.
const MAX_PICKUP_DAYS_AHEAD = 7;
const LATE_FEE_PER_DAY = 10000;
const REPAIRABLE_DAMAGE_FEE = 15000;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

// Lấy tên sách theo id, dùng khi soạn thông báo.
async function bookTitle(sachId) {
    const sach = await Sach.findById(sachId).select("tenSach").lean();
    return sach ? sach.tenSach : "sách";
}

// Trạng thái tổng hợp của một chi tiết mượn để hiển thị và thống kê.
function getLoanStatus(detail, today = startOfDay()) {
    const trangThaiDuyet = detail.trangThaiDuyet || "choDuyet";
    if (detail.ngayTra) return "daTra";
    if (trangThaiDuyet === "tuChoi") return "tuChoi";
    if (trangThaiDuyet === "quaHanNhan") return "quaHanNhan";
    if (trangThaiDuyet === "choDuyet") return "choDuyet";
    if (!detail.ngayNhan) return "choNhanSach";
    if (detail.ngayHenTra && startOfDay(detail.ngayHenTra) < today) return "quaHan";
    return "dangMuon";
}

// Đọc chuỗi "yyyy-mm-dd" thành Date lúc 0 giờ theo giờ máy chủ; trả về null nếu sai định dạng hoặc ngày không tồn tại.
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

// Lấy danh sách id sách cần mượn từ body (sachIds hoặc sachId); trả về null nếu id sai hoặc bị lặp.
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

// Gộp chi tiết mượn với thông tin phiếu (mã phiếu, độc giả) và thêm trạng thái tổng hợp để trả về cho client.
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
        trangThaiDuyet: detailData.trangThaiDuyet || "choDuyet",
        soLanGiaHan: detailData.soLanGiaHan || 0,
        trangThai: getLoanStatus(detailData),
        hanNopPhat: fineDeadline(detailData)
    };
}

// Cộng thêm số ngày theo lịch (tự xử lý chuyển tháng, chuyển năm).
function addCalendarDays(date, days) {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

// Hạn trả đề xuất khi giao sách: giữ nguyên số ngày mượn độc giả đã chọn (hanTraDuKien − ngayMuon),
// tính lại từ ngày nhận thực tế để độc giả nhận muộn vẫn được mượn đủ số ngày; tối đa MAX_LOAN_DAYS.
// Phiếu cũ không có hạn trả dự kiến thì lấy tối đa MAX_LOAN_DAYS ngày.
function getProposedDueDate(detail, ngayNhan = startOfDay()) {
    let soNgay = MAX_LOAN_DAYS;
    if (detail.hanTraDuKien && detail.ngayMuon) {
        soNgay = calendarDayDistance(detail.ngayMuon, detail.hanTraDuKien);
    }
    soNgay = Math.min(Math.max(soNgay, 1), MAX_LOAN_DAYS);
    return addCalendarDays(ngayNhan, soNgay);
}

// Hạn trả mới nếu được gia hạn: chỉ khi sách đang mượn, chưa quá hạn và chưa gia hạn lần nào.
// Hạn mới = hạn cũ + MAX_LOAN_DAYS; trả về null nếu không được gia hạn.
function getRenewalDate(detail, today = startOfDay()) {
    if (
        detail.trangThaiDuyet !== "daDuyet" ||
        !detail.ngayNhan ||
        detail.ngayTra ||
        !detail.ngayHenTra ||
        Number(detail.soLanGiaHan || 0) >= 1
    ) {
        return null;
    }

    const currentDueDate = startOfDay(detail.ngayHenTra);
    if (currentDueDate < today) {
        return null;
    }
    return addCalendarDays(currentDueDate, MAX_LOAN_DAYS);
}

// Số ngày lịch giữa hai mốc. Quy về Date.UTC của ngày/tháng/năm để không bị lệch
// một ngày khi khoảng thời gian đi qua thời điểm đổi giờ.
function calendarDayDistance(startDate, endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const startDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
    const endDay = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
    return Math.floor((endDay - startDay) / MILLISECONDS_PER_DAY);
}

// GET /api/muon-sach: danh sách phiếu mượn. Độc giả chỉ thấy phiếu của mình; nhân viên thấy tất cả.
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

// GET /api/muon-sach/:id: chi tiết một phiếu mượn (độc giả chỉ xem được phiếu của mình).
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

// POST /api/muon-sach: tạo phiếu mượn gồm một hoặc nhiều sách, ở trạng thái chờ duyệt.
// Độc giả tự gửi yêu cầu; nhân viên/admin lập phiếu hộ độc giả.
async function create(req, res) {
    const ngayMuon = parseDateOnly(req.body && req.body.ngayMuon);
    if (!ngayMuon) {
        return res.status(400).json({
            message: "Ngày hẹn mượn không hợp lệ"
        });
    }
    if (ngayMuon < startOfDay()) {
        return res.status(400).json({
            message: "Ngày hẹn mượn không được trước ngày hiện tại"
        });
    }
    if (ngayMuon > addCalendarDays(startOfDay(), MAX_PICKUP_DAYS_AHEAD)) {
        return res.status(400).json({
            message: `Ngày hẹn mượn tối đa ${MAX_PICKUP_DAYS_AHEAD} ngày kể từ hôm nay`
        });
    }

    // Hạn trả dự kiến (không bắt buộc): sau ngày hẹn nhận, tối đa MAX_LOAN_DAYS ngày; bỏ trống thì lấy tối đa.
    const hanTraToiDa = addCalendarDays(ngayMuon, MAX_LOAN_DAYS);
    let hanTraDuKien = hanTraToiDa;
    if (req.body && req.body.hanTraDuKien) {
        hanTraDuKien = parseDateOnly(req.body.hanTraDuKien);
        if (!hanTraDuKien || hanTraDuKien <= ngayMuon || hanTraDuKien > hanTraToiDa) {
            return res.status(400).json({
                message: `Hạn trả dự kiến phải sau ngày hẹn nhận và tối đa ${MAX_LOAN_DAYS} ngày`
            });
        }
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
        const fines = await fineStatus(docGiaId);
        if (fines.locked) {
            return res.status(403).json({
                code: "FINE_LOCKED",
                message: fineLockMessage(fines, { forStaff: req.account.vaiTro !== "docgia" })
            });
        }
        const openCount = await countOpenBooks(docGiaId);
        if (openCount + sachIds.length > MAX_OPEN_BOOKS) {
            return res.status(409).json({ code: "BORROW_LIMIT", message: borrowLimitMessage(openCount) });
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

        // Sách còn cho mượn khi số quyển trong kho lớn hơn số phiếu đã duyệt nhưng chưa nhận (đang giữ chỗ).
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

        // Không cho một độc giả có hai yêu cầu/lượt mượn đang mở cho cùng một đầu sách.
        const readerHeaders = await PhieuMuon.find({ docGiaId }).select("_id").lean();
        const openDetails = readerHeaders.length
            ? await ChiTietMuon.find({
                phieuMuonId: { $in: readerHeaders.map(header => header._id) },
                sachId: { $in: sachIds },
                ngayTra: null,
                trangThaiDuyet: { $nin: CLOSED_WITHOUT_LOAN }
            }).select("sachId").lean()
            : [];
        if (openDetails.length) {
            const openIds = new Set(openDetails.map(detail => String(detail.sachId)));
            return res.status(409).json({
                message: `Độc giả đang có yêu cầu hoặc đang mượn: ${books.filter(book => openIds.has(String(book._id))).map(book => book.tenSach).join(", ")}`
            });
        }

        // Tạo phiếu rồi tạo các chi tiết. Nếu bước sau lỗi thì xóa phiếu vừa tạo
        // để không để lại phiếu rỗng (thay cho transaction).
        let header;
        try {
            header = await PhieuMuon.create({
                maPhieu: await generateBusinessCode("phieuMuon", "PM"),
                docGiaId
            });
            const details = await ChiTietMuon.insertMany(
                sachIds.map(sachId => ({
                    phieuMuonId: header._id,
                    sachId,
                    nhanVienId,
                    ngayMuon,
                    ngayNhan: null,
                    ngayHenTra: null,
                    hanTraDuKien,
                    ngayTra: null,
                    trangThaiDuyet: "choDuyet"
                }))
            );
            // Ghi trước, kiểm tra sau: hai yêu cầu gửi cùng lúc có thể cùng qua bước đếm ở trên.
            // Đếm lại sau khi ghi, nếu vượt giới hạn thì gỡ phiếu vừa tạo.
            if (await countOpenBooks(docGiaId) > MAX_OPEN_BOOKS) {
                await ChiTietMuon.deleteMany({ phieuMuonId: header._id });
                await PhieuMuon.deleteOne({ _id: header._id });
                return res.status(409).json({ code: "BORROW_LIMIT", message: borrowLimitMessage(openCount) });
            }
            const response = toLoanResponse(details[0], header);
            response.chiTietMuons = details.map(detail =>
                toLoanResponse(detail, header)
            );

            const titles = books.map(book => book.tenSach).join(", ");
            if (req.account.vaiTro === "docgia") {
                await notifyStaff({
                    loai: "yeuCauMoi",
                    tieuDe: "Có yêu cầu mượn sách mới",
                    noiDung: `Độc giả gửi yêu cầu mượn ${details.length} cuốn: ${titles}. Hẹn nhận ngày ${formatDate(ngayMuon)}, dự kiến trả ngày ${formatDate(hanTraDuKien)}.`,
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

// PUT /api/muon-sach/:id/nhan: nhân viên giao sách cho độc giả.
// Ghi ngày nhận, hạn trả (tối đa 14 ngày) và trừ một quyển trong kho.
async function confirmPickup(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
    }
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
        // Hết 24 giờ giữ chỗ: hủy phiếu ngay (không chờ tác vụ nền) và không giao sách.
        if (
            detail.trangThaiDuyet === "quaHanNhan" ||
            (detail.trangThaiDuyet === "daDuyet" && detail.hanGiuCho && detail.hanGiuCho <= new Date())
        ) {
            await expireHold(detail._id);
            return res.status(409).json({
                message: "Phiếu đã quá thời gian giữ chỗ 24 giờ và bị hủy; độc giả cần gửi yêu cầu mượn mới"
            });
        }
        if (detail.trangThaiDuyet !== "daDuyet") {
            return res.status(409).json({
                message: "Phiếu chưa được duyệt"
            });
        }
        if (detail.ngayMuon > startOfDay()) {
            return res.status(409).json({
                message: "Chưa đến ngày hẹn nhận sách"
            });
        }
        const fines = await fineStatus(await readerIdOf(detail));
        if (fines.locked) {
            return res.status(409).json({ code: "FINE_LOCKED", message: fineLockMessage(fines, { forStaff: true }) });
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

        const ngayNhan = startOfDay();
        const hanTraToiDa = addCalendarDays(ngayNhan, MAX_LOAN_DAYS);
        // Nhân viên không nhập hạn trả thì dùng hạn độc giả đề xuất (getProposedDueDate).
        const ngayHenTra = req.body && req.body.ngayHenTra
            ? parseDateOnly(req.body.ngayHenTra)
            : getProposedDueDate(detail, ngayNhan);
        if (!ngayHenTra || ngayHenTra <= ngayNhan || ngayHenTra > hanTraToiDa) {
            return res.status(400).json({
                message: "Hạn trả phải là ngày trong tương lai, tối đa 14 ngày kể từ ngày nhận"
            });
        }

        // Trừ kho bằng một lệnh có điều kiện soQuyen > 0: hai nhân viên giao cùng lúc cũng không làm kho bị âm.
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

        // Chỉ ghi nhận nếu phiếu vẫn đang chờ nhận. Nếu thao tác khác đã xử lý trước thì cộng lại quyển sách vừa trừ.
        const detailDaNhan = await ChiTietMuon.findOneAndUpdate(
            {
                _id: detail._id,
                ngayNhan: null,
                ngayTra: null,
                trangThaiDuyet: "daDuyet"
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

// Phiếu vừa duyệt có còn nằm trong số quyển trong kho không: xếp các phiếu đang giữ chỗ cùng sách theo
// thời điểm duyệt (phiếu cũ chưa có ngayDuyet xếp trước), phiếu đứng thứ n chỉ giữ được chỗ khi n ≤ soQuyen.
async function keepsReservation(detail) {
    const [sach, holders] = await Promise.all([
        Sach.findById(detail.sachId).select("soQuyen").lean(),
        ChiTietMuon.find({ sachId: detail.sachId, trangThaiDuyet: "daDuyet", ngayNhan: null, ngayTra: null })
            .select("_id ngayDuyet").sort({ ngayDuyet: 1, _id: 1 }).lean()
    ]);
    const position = holders.findIndex(holder => String(holder._id) === String(detail._id));
    return position >= 0 && position < ((sach && sach.soQuyen) || 0);
}

// PUT /api/muon-sach/:id/duyet: duyệt yêu cầu mượn nếu sách còn quyển để giữ chỗ, rồi báo cho độc giả.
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
        }).select("phieuMuonId sachId ngayMuon").lean();
        if (!pending) {
            return res.status(409).json({
                message: "Yêu cầu không tồn tại hoặc đã được xử lý"
            });
        }
        const fines = await fineStatus(await readerIdOf(pending));
        if (fines.locked) {
            return res.status(409).json({
                code: "FINE_LOCKED",
                message: `${fineLockMessage(fines, { forStaff: true })} Hoặc từ chối yêu cầu kèm lý do.`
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
            { $set: { trangThaiDuyet: "daDuyet", lyDoTuChoi: null, ngayDuyet: new Date(), hanGiuCho: holdDeadline(pending.ngayMuon) } },
            { returnDocument: "after", runValidators: true }
        );
        if (!detail) {
            return res.status(409).json({
                message: "Yêu cầu không tồn tại hoặc đã được xử lý"
            });
        }

        // Kiểm tra lại sau khi ghi (không có transaction): hai nhân viên duyệt cùng lúc quyển cuối cùng
        // thì cả hai đều qua bước kiểm tra phía trên. Xếp các phiếu đang giữ chỗ sách này theo thời điểm duyệt;
        // phiếu nằm ngoài số quyển trong kho bị trả về "chờ duyệt" ngay, để không có phiếu đã duyệt mà không có sách.
        if (!await keepsReservation(detail)) {
            await ChiTietMuon.updateOne(
                { _id: detail._id, trangThaiDuyet: "daDuyet", ngayNhan: null },
                { $set: { trangThaiDuyet: "choDuyet", ngayDuyet: null, hanGiuCho: null } }
            );
            return res.status(409).json({
                code: "OUT_OF_STOCK",
                message: `"${sach.tenSach}" vừa được duyệt cho độc giả khác và không còn quyển; hãy từ chối kèm lý do hoặc chờ sách được trả`
            });
        }

        await notifyReader(await readerIdOf(detail), {
            loai: "daDuyet",
            tieuDe: "Yêu cầu mượn đã được duyệt",
            noiDung: `Yêu cầu mượn "${sach.tenSach}" đã được duyệt. Mời bạn đến thư viện nhận sách từ ngày ${formatDate(detail.ngayMuon)}, chậm nhất trước ${formatDateTime(detail.hanGiuCho)}. Quá hạn phiếu sẽ tự hủy và bị phạt ${formatMoney(NO_SHOW_FEE)}.`,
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

// PUT /api/muon-sach/:id/tu-choi: từ chối yêu cầu mượn, bắt buộc kèm lý do để báo cho độc giả.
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

// PUT /api/muon-sach/:id/gia-han: độc giả tự gia hạn sách đang mượn (một lần, thêm 14 ngày).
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

        const today = startOfDay();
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

        // Điều kiện khớp đúng hạn trả cũ và soLanGiaHan = 0: nếu bấm gia hạn hai lần cùng lúc thì chỉ một lần thành công.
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
                    ngayGiaHanGanNhat: startOfDay()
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

// PUT /api/muon-sach/:id/tra: ghi nhận trả sách, tính tiền phạt và nhập sách lại kho.
async function returnBook(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
    }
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
        // So theo ngày (bỏ giờ phút của ngày nhận): trả ngay trong ngày nhận luôn hợp lệ,
        // kể cả khi ngày nhận được lưu kèm giờ (dữ liệu nhập từ nơi khác, dữ liệu mẫu).
        if (!ngayTra || ngayTra < startOfDay(detail.ngayNhan) || ngayTra > startOfDay()) {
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

        // Tiền phạt = số ngày trễ × LATE_FEE_PER_DAY + phí hư hại
        // (hư hại nhẹ: REPAIRABLE_DAMAGE_FEE; rách/mất: bằng đơn giá sách).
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

        // Sách rách không nhập lại kho. Nếu cộng kho thất bại thì hoàn tác ngày trả để dữ liệu không lệch nhau.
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
                ? `Đã ghi nhận trả "${sach.tenSach}". Tiền phạt: ${formatMoney(tongTienPhat)} (trễ ${soNgayTre} ngày: ${formatMoney(tienPhatTre)}, hư hại: ${formatMoney(tienPhatHuHai)}). ${fineDeadlineNote(fineDeadline(detailDaTra))}`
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

// DELETE /api/muon-sach/:id: độc giả hủy yêu cầu chưa nhận sách; admin xóa phiếu đã xong.
// Không xóa được phiếu đang mượn chưa trả.
async function remove(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Không tìm thấy phiếu mượn" });
    }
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

// PUT /api/muon-sach/:id/thanh-toan-phat: nhân viên ghi nhận độc giả đã nộp tiền phạt của một chi tiết mượn.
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
};
