// Các header bảo mật cho mọi phản hồi (tương đương những gì thư viện Helmet đặt), tự viết để không thêm thư viện.

// Content-Security-Policy: trang chỉ được tải script, style, font và ảnh từ chính địa chỉ của nó,
// nên dù kẻ xấu chèn được thẻ <script src="trang-la"> thì trình duyệt cũng không chạy.
// - style 'unsafe-inline': Vue gán style trực tiếp cho phần tử (vd. màu bìa sách, kích thước ảnh đại diện).
// - img data: / blob:: ảnh trang trí nhúng dạng data URI và ảnh xem trước khi chọn file.
const CSP = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
].join("; ");

// Middleware đặt header bảo mật. HSTS chỉ gửi khi kết nối là HTTPS (gửi qua HTTP thì trình duyệt bỏ qua).
function securityHeaders(req, res, next) {
    res.set({
        "Content-Security-Policy": CSP,
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Cross-Origin-Opener-Policy": "same-origin",
        "X-DNS-Prefetch-Control": "off",
        "X-Permitted-Cross-Domain-Policies": "none"
    });
    if (req.secure) {
        res.set("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
    }
    next();
}

module.exports = { securityHeaders, CSP };
