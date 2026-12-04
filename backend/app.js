const fs = require("fs");
const express = require("express");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const path = require("path");

const authRoutes = require("./routes/auth.routes");
const docGiaRoutes = require("./routes/docGia.routes");
const nhanVienRoutes = require("./routes/nhanVien.routes");
const sachRoutes = require("./routes/sach.routes");
const nhaXuatBanRoutes = require("./routes/nhaXuatBan.routes");
const muonSachRoutes = require("./routes/muonSach.routes");
const thongBaoRoutes = require("./routes/thongBao.routes");
const thongKeRoutes = require("./routes/thongKe.routes");
const taiKhoanRoutes = require("./routes/taiKhoan.routes");
const yeuCauXoaTaiKhoanRoutes = require("./routes/yeuCauXoaTaiKhoan.routes");
const lienHeRoutes = require("./routes/lienHe.routes");
const danhGiaRoutes = require("./routes/danhGia.routes");
const trichDanRoutes = require("./routes/trichDan.routes");
const tuSachRoutes = require("./routes/tuSach.routes");
const { stripMongoOperators } = require("./utils/sanitize");
const { UPLOAD_ROOT } = require("./utils/upload");
const { allowedOrigins, sessionCookieOptions, corsMiddleware, rejectForeignOrigin } = require("./utils/crossOrigin");
const { securityHeaders } = require("./utils/securityHeaders");
const { createRequestLimiter } = require("./utils/rateLimit");

// Bản build frontend (tùy chọn). Mặc định ../frontend/dist khi đặt backend cạnh frontend.
const FRONTEND_DIST = path.resolve(process.env.FRONTEND_DIST || path.join(__dirname, "../frontend/dist"));

// Mọi phản hồi lỗi 5xx: ghi chi tiết vào log server; khi chạy production
// thì bỏ trường "error" để không lộ thông tin nội bộ (tên collection, câu lệnh...) ra client.
function hideServerErrorDetails(req, res, next) {
    const json = res.json.bind(res);
    res.json = body => {
        if (res.statusCode >= 500 && body && typeof body === "object" && "error" in body) {
            console.error(`[${req.method} ${req.originalUrl}] ${body.message}:`, body.error);
            if (process.env.NODE_ENV === "production") {
                const safeBody = { ...body };
                delete safeBody.error;
                return json(safeBody);
            }
        }
        return json(body);
    };
    next();
}

// Tạo ứng dụng Express: cấu hình bảo mật, phiên đăng nhập lưu trong MongoDB, các route API,
// thư mục ảnh tải lên và (nếu có) giao diện frontend đã build.
// apiRateLimit: số request tối đa mỗi IP trong 15 phút cho /api (mặc định lấy API_RATE_LIMIT hoặc 1000).
function createApp({ mongoUrl, sessionSecret, sessionStore, apiRateLimit }) {
    if (typeof sessionSecret !== "string" || sessionSecret.length < 32) {
        throw new Error("SESSION_SECRET phải có ít nhất 32 ký tự ngẫu nhiên");
    }

    const app = express();

    // Giao diện ở tên miền khác (CORS_ORIGINS) chỉ hoạt động khi backend chạy HTTPS.
    const origins = allowedOrigins();

    // Chạy sau proxy HTTPS (Render, Railway...): tin header X-Forwarded-Proto để biết kết nối là HTTPS,
    // nếu không express-session sẽ không gửi cookie Secure và đăng nhập không giữ được phiên.
    if (process.env.NODE_ENV === "production" || origins.length) {
        app.set("trust proxy", 1);
    }

    app.use(hideServerErrorDetails);
    // Header bảo mật (CSP, chống nhúng iframe, nosniff, HSTS...) cho mọi phản hồi.
    app.use(securityHeaders);
    // Cho phép giao diện ở tên miền khác (nếu có cấu hình) gọi API.
    if (origins.length) app.use(corsMiddleware(origins));
    // Chống CSRF: chặn request ghi dữ liệu gửi từ trang web khác.
    app.use(rejectForeignOrigin(origins));
    // Giới hạn chung số request mỗi IP cho API.
    app.use("/api", createRequestLimiter({
        max: apiRateLimit || Number(process.env.API_RATE_LIMIT) || 1000
    }));
    app.use(express.json({ limit: "20kb" }));
    app.use(stripMongoOperators);
    app.use(session({
        name: "qtlv.sid",
        secret: sessionSecret,
        store: sessionStore || MongoStore.create({
            mongoUrl,
            collectionName: "sessions",
            // Phiên không chọn "ghi nhớ" (cookie hết khi đóng trình duyệt) bị xóa ở server sau 1 ngày.
            ttl: 24 * 60 * 60
        }),
        resave: false,
        saveUninitialized: false,
        cookie: {
            ...sessionCookieOptions(),
            maxAge: 8 * 60 * 60 * 1000
        }
    }));

    const frontendIndex = path.join(FRONTEND_DIST, "index.html");
    const hasFrontend = fs.existsSync(frontendIndex);

    app.get("/", (req, res, next) => {
        if (!hasFrontend) {
            return res.json({ message: "API quản lý mượn sách đang chạy", api: "/api" });
        }
        return res.sendFile(frontendIndex, error => {
            if (error) next(error);
        });
    });

    app.use("/api/auth", authRoutes);
    app.use("/api/doc-gia", docGiaRoutes);
    app.use("/api/nhan-vien", nhanVienRoutes);
    app.use("/api/sach", sachRoutes);
    app.use("/api/nha-xuat-ban", nhaXuatBanRoutes);
    app.use("/api/muon-sach", muonSachRoutes);
    app.use("/api/thong-bao", thongBaoRoutes);
    app.use("/api/thong-ke", thongKeRoutes);
    app.use("/api/tai-khoan", taiKhoanRoutes);
    app.use("/api/yeu-cau-xoa-tai-khoan", yeuCauXoaTaiKhoanRoutes);
    app.use("/api/lien-he", lienHeRoutes);
    app.use("/api/danh-gia", danhGiaRoutes);
    app.use("/api/trich-dan", trichDanRoutes);
    app.use("/api/tu-sach", tuSachRoutes);

    // Ảnh do người dùng tải lên: chỉ phục vụ file tĩnh, cấm trình duyệt đoán kiểu nội dung.
    app.use("/uploads", express.static(UPLOAD_ROOT, {
        index: false,
        setHeaders: res => res.set("X-Content-Type-Options", "nosniff")
    }));

    if (hasFrontend) app.use(express.static(FRONTEND_DIST));

    app.use((req, res, next) => {
        if (
            !hasFrontend ||
            req.method !== "GET" ||
            req.path === "/api" ||
            req.path.startsWith("/api/") ||
            path.extname(req.path)
        ) {
            return next();
        }

        return res.sendFile(path.join(FRONTEND_DIST, "index.html"), error => {
            if (error) next(error);
        });
    });

    app.use((req, res) => {
        res.status(404).json({ message: "Không tìm thấy API hoặc tài nguyên" });
    });

    // Express nhận diện middleware xử lý lỗi qua đủ 4 tham số, kể cả khi không dùng _next.
    app.use((error, req, res, _next) => {
        if (error.type === "entity.parse.failed") {
            return res.status(400).json({ message: "Dữ liệu JSON không hợp lệ" });
        }
        // Lỗi phía client do Express/body-parser gắn sẵn mã 4xx (URL sai mã hóa, body quá lớn...).
        const status = error.status || error.statusCode;
        if (status >= 400 && status < 500) {
            return res.status(status).json({
                message: status === 413 ? "Dữ liệu gửi lên quá lớn" : "Yêu cầu không hợp lệ"
            });
        }
        console.error(error);
        return res.status(500).json({ message: "Lỗi máy chủ" });
    });

    return app;
}

module.exports = createApp;
module.exports.hideServerErrorDetails = hideServerErrorDetails;
