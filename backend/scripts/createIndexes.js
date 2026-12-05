// Tạo các index khai báo trong model (an toàn khi chạy lại; không xóa index có sẵn).
const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

const mongoose = require("mongoose");
const models = [
    require("../models/TaiKhoan"),
    require("../models/DocGia"),
    require("../models/NhanVien"),
    require("../models/NhaXuatBan"),
    require("../models/Sach"),
    require("../models/PhieuMuon"),
    require("../models/ChiTietMuon"),
    require("../models/ThongBao"),
    require("../models/DatLaiMatKhau"),
    require("../models/YeuCauXoaTaiKhoan"),
    require("../models/LienHe"),
    require("../models/DanhGia"),
    require("../models/TrichDan"),
    require("../models/Counter")
];

// Tạo đủ các index đã khai báo trong model (dùng khi triển khai database mới).
async function createIndexes() {
    await mongoose.connect(mongoUri(), { autoIndex: false });
    for (const model of models) {
        await model.createIndexes();
        console.log(`Đã tạo index cho ${model.collection.name}`);
    }
}

createIndexes()
    .catch(error => {
        console.error("Không thể tạo index:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
