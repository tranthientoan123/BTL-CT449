// Các trường giữ nguyên ký tự gốc: mật khẩu và token được băm/so khớp chứ không hiển thị,
// nên không được sửa (người dùng có thể đặt mật khẩu chứa "<" hoặc ">").
const RAW_KEYS = /^(password|passwordConfirm|matKhau\w*|token)$/i;
const HTML_TAG = /<\/?[a-z!][^>]*>/gi;

// Xóa thẻ HTML trong chuỗi (lặp đến khi hết để chặn kiểu lồng "<scr<script>ipt>").
// Chuỗi như "a < b" hay "5 > 3" không phải thẻ nên được giữ nguyên.
function stripHtml(text) {
    let previous;
    do {
        previous = text;
        text = text.replace(HTML_TAG, "");
    } while (text !== previous);
    return text;
}

// Làm sạch dữ liệu đầu vào theo đệ quy:
// - bỏ các khóa bắt đầu bằng "$" hoặc chứa "." để chặn NoSQL injection kiểu { "email": { "$gt": "" } };
// - xóa thẻ HTML/script trong mọi giá trị chuỗi (trừ mật khẩu, token) để chặn XSS lưu trữ.
function removeOperatorKeys(value, key = "") {
    if (typeof value === "string") {
        return RAW_KEYS.test(key) ? value : stripHtml(value);
    }
    if (Array.isArray(value)) {
        return value.map(item => removeOperatorKeys(item, key));
    }
    if (value && typeof value === "object") {
        const clean = {};
        for (const [childKey, child] of Object.entries(value)) {
            if (childKey.startsWith("$") || childKey.includes(".")) continue;
            clean[childKey] = removeOperatorKeys(child, childKey);
        }
        return clean;
    }
    return value;
}

// Middleware làm sạch body: chống chèn toán tử MongoDB và loại bỏ mã HTML/script.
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

module.exports = { removeOperatorKeys, stripMongoOperators, stripHtml, escapeRegex };
