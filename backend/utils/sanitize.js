// Loại bỏ các khóa bắt đầu bằng "$" hoặc chứa "." trong body
// để chặn NoSQL injection kiểu { "email": { "$gt": "" } }.
function removeOperatorKeys(value) {
    if (Array.isArray(value)) {
        return value.map(removeOperatorKeys);
    }
    if (value && typeof value === "object") {
        const clean = {};
        for (const [key, child] of Object.entries(value)) {
            if (key.startsWith("$") || key.includes(".")) continue;
            clean[key] = removeOperatorKeys(child);
        }
        return clean;
    }
    return value;
}

// Middleware xóa các khóa bắt đầu bằng "$" hoặc chứa "." trong body để chống chèn toán tử MongoDB.
function stripMongoOperators(req, res, next) {
    if (req.body && typeof req.body === "object") {
        req.body = removeOperatorKeys(req.body);
    }
    next();
}

// Thoát các ký tự đặc biệt để dùng chuỗi người dùng nhập trong biểu thức chính quy tìm kiếm.
function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = { removeOperatorKeys, stripMongoOperators, escapeRegex };
