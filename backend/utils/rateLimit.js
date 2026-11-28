// Giới hạn số lần đăng nhập sai (mặc định 5 lần trong 15 phút) theo IP + định danh.
// Lưu trong bộ nhớ: đủ cho một tiến trình server; khi chạy nhiều instance cần store dùng chung.
function createLoginLimiter({ maxAttempts = 5, windowMs = 15 * 60 * 1000, now = Date.now } = {}) {
    const attempts = new Map();

    // Khóa đếm theo cặp IP + định danh (không phân biệt hoa thường).
    function keyOf(ip, identifier) {
        const normalized = typeof identifier === "string" ? identifier.trim().toLowerCase() : "";
        return `${ip}|${normalized}`;
    }

    // Bỏ bản ghi đếm đã hết khung thời gian; trả về bản ghi còn hiệu lực hoặc null.
    function prune(key) {
        const entry = attempts.get(key);
        if (entry && now() - entry.firstAt >= windowMs) {
            attempts.delete(key);
            return null;
        }
        return entry || null;
    }

    return {
        // Trả về số giây còn bị khóa, hoặc 0 nếu được phép thử.
        retryAfter(ip, identifier) {
            const key = keyOf(ip, identifier);
            const entry = prune(key);
            if (!entry || entry.count < maxAttempts) return 0;
            return Math.ceil((entry.firstAt + windowMs - now()) / 1000);
        },
        recordFailure(ip, identifier) {
            const key = keyOf(ip, identifier);
            const entry = prune(key);
            if (entry) entry.count += 1;
            else attempts.set(key, { count: 1, firstAt: now() });
        },
        reset(ip, identifier) {
            attempts.delete(keyOf(ip, identifier));
        }
    };
}

module.exports = { createLoginLimiter };
