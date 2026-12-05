// Nạp cấu hình từ backend/.env, cố định múi giờ và dựng chuỗi kết nối MongoDB.
const path = require("path");

const ENV_FILE = path.join(__dirname, "../.env");

// Múi giờ mặc định của thư viện. Mọi phép tính theo ngày (hạn trả, quá hạn, tiền phạt, giữ chỗ)
// dùng giờ máy chủ, nên chạy trên máy chủ đặt giờ UTC sẽ lệch 7 tiếng nếu không cố định múi giờ.
const DEFAULT_TIME_ZONE = "Asia/Ho_Chi_Minh";

// Nạp biến môi trường từ backend/.env nếu có (biến đã đặt sẵn trong shell được ưu tiên),
// rồi đặt múi giờ mặc định khi chưa cấu hình TZ.
function loadEnv() {
    try {
        process.loadEnvFile(ENV_FILE);
    } catch (error) {
        if (error.code !== "ENOENT") throw error;
    }
    if (!process.env.TZ) process.env.TZ = DEFAULT_TIME_ZONE;
}

// Chuỗi kết nối MongoDB từ MONGODB_URI, mặc định là database QLTV trên máy.
function mongoUri() {
    return process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/QLTV";
}

module.exports = { loadEnv, mongoUri };
