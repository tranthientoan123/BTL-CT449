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

// Giới hạn chung số request mỗi IP (mặc định 1000 request trong 15 phút) để hạn chế spam/tấn công từ chối dịch vụ.
// Đếm theo khung thời gian cố định: khung bắt đầu ở request đầu tiên, hết khung thì đếm lại từ 0.
// Vượt giới hạn trả 429 kèm Retry-After (số giây phải chờ) và các header RateLimit-* để client biết còn bao nhiêu lượt.
function createRequestLimiter({ max = 1000, windowMs = 15 * 60 * 1000, now = Date.now } = {}) {
    const hits = new Map();
    let lastSweep = now();

    // Dọn các IP đã hết khung để bộ nhớ không phình ra khi có nhiều IP khác nhau.
    function sweep(current) {
        if (current - lastSweep < windowMs) return;
        lastSweep = current;
        for (const [ip, entry] of hits) {
            if (current - entry.startAt >= windowMs) hits.delete(ip);
        }
    }

    return (req, res, next) => {
        const current = now();
        sweep(current);
        let entry = hits.get(req.ip);
        if (!entry || current - entry.startAt >= windowMs) {
            entry = { count: 0, startAt: current };
            hits.set(req.ip, entry);
        }
        entry.count += 1;

        const resetSeconds = Math.ceil((entry.startAt + windowMs - current) / 1000);
        res.set({
            "RateLimit-Limit": String(max),
            "RateLimit-Remaining": String(Math.max(0, max - entry.count)),
            "RateLimit-Reset": String(resetSeconds)
        });
        if (entry.count > max) {
            res.set("Retry-After", String(resetSeconds));
            return res.status(429).json({ message: "Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút." });
        }
        return next();
    };
}

module.exports = { createLoginLimiter, createRequestLimiter };
