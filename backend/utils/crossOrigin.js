// Cho phép giao diện chạy ở tên miền khác (vd. GitHub Pages) gọi API kèm cookie phiên.
// Bật bằng biến môi trường CORS_ORIGINS: danh sách origin cách nhau dấu phẩy,
// vd. CORS_ORIGINS=https://tranthientoan123.github.io (không có dấu / ở cuối, không kèm đường dẫn).
// Không đặt biến này thì backend chỉ phục vụ giao diện cùng địa chỉ như trước.

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Danh sách origin được phép, đọc từ CORS_ORIGINS (bỏ khoảng trắng và dấu / thừa ở cuối).
function allowedOrigins() {
    return String(process.env.CORS_ORIGINS || "")
        .split(",")
        .map(origin => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean);
}

// Tùy chọn cookie phiên. Khi giao diện ở tên miền khác, trình duyệt chỉ gửi cookie
// nếu cookie có SameSite=None, và SameSite=None bắt buộc đi kèm Secure (chỉ gửi qua HTTPS).
function sessionCookieOptions() {
    const crossSite = allowedOrigins().length > 0;
    return {
        httpOnly: true,
        sameSite: crossSite ? "none" : "lax",
        secure: crossSite || process.env.NODE_ENV === "production"
    };
}

// Middleware CORS: chỉ trả header cho phép với các origin trong danh sách,
// và trả lời ngay các request kiểm tra trước (preflight, phương thức OPTIONS).
function corsMiddleware(origins = allowedOrigins()) {
    return (req, res, next) => {
        const origin = req.get("Origin");
        if (!origin || !origins.includes(origin)) return next();
        res.set("Access-Control-Allow-Origin", origin);
        res.set("Access-Control-Allow-Credentials", "true");
        res.vary("Origin");
        if (req.method === "OPTIONS") {
            res.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE");
            res.set("Access-Control-Allow-Headers", "Content-Type");
            res.set("Access-Control-Max-Age", "600");
            return res.status(204).end();
        }
        return next();
    };
}

// Host (tên miền + cổng) của một origin; null nếu origin không đọc được (vd. "null" từ iframe sandbox).
function hostOf(origin) {
    try {
        return new URL(origin).host;
    } catch {
        return null;
    }
}

// Chống giả mạo request (CSRF): trang web lạ có thể tự gửi form POST tới API kèm cookie đăng nhập của nạn nhân.
// Trình duyệt luôn gửi header Origin với request POST/PUT/PATCH/DELETE và trang web không tự sửa được header này,
// nên request ghi dữ liệu chỉ được xử lý khi Origin trùng địa chỉ của chính backend hoặc nằm trong CORS_ORIGINS.
// So sánh theo host (không so giao thức) vì sau proxy HTTPS, backend có thể thấy kết nối là http.
// Request không có Origin (công cụ dòng lệnh, Postman, test) không đến từ trình duyệt nên không mang cookie nạn nhân.
function rejectForeignOrigin(origins = allowedOrigins()) {
    return (req, res, next) => {
        const origin = req.get("Origin");
        if (!UNSAFE_METHODS.has(req.method) || !origin) return next();
        if (hostOf(origin) === req.get("host") || origins.includes(origin)) return next();
        return res.status(403).json({ message: "Nguồn gửi yêu cầu không được phép" });
    };
}

module.exports = { allowedOrigins, sessionCookieOptions, corsMiddleware, rejectForeignOrigin };
