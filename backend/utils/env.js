const path = require("path");

const ENV_FILE = path.join(__dirname, "../.env");

// Nạp biến môi trường từ backend/.env nếu có (biến đã đặt sẵn trong shell được ưu tiên).
function loadEnv() {
    try {
        process.loadEnvFile(ENV_FILE);
    } catch (error) {
        if (error.code !== "ENOENT") throw error;
    }
}

// Chuỗi kết nối MongoDB từ MONGODB_URI, mặc định là database QLTV trên máy.
function mongoUri() {
    return process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/QLTV";
}

module.exports = { loadEnv, mongoUri };
