// Cấp mã nghiệp vụ tăng dần cho sách, độc giả, nhân viên, nhà xuất bản, phiếu mượn.
const Counter = require("../models/Counter");

const STARTING_SEQUENCE = 710;

// Cấp mã nghiệp vụ tăng dần (vd. S001, PM012) từ bộ đếm trong collection counters.
// Bước 1 tạo bộ đếm nếu chưa có (lỗi trùng 11000 khi hai request cùng tạo thì bỏ qua);
// bước 2 tăng bộ đếm bằng $inc nên hai request đồng thời không nhận trùng mã.
async function generateBusinessCode(sequenceName, prefix) {
    try {
        await Counter.updateOne(
            { _id: sequenceName },
            { $setOnInsert: { seq: STARTING_SEQUENCE } },
            { upsert: true }
        );
    } catch (error) {
        if (error.code !== 11000) {
            throw error;
        }
    }

    const counter = await Counter.findOneAndUpdate(
        { _id: sequenceName },
        { $inc: { seq: 1 } },
        { returnDocument: "after" }
    );

    if (!counter) {
        throw new Error(`Không thể cấp mã cho ${sequenceName}`);
    }

    return `${prefix}${String(counter.seq).padStart(3, "0")}`;
}

module.exports = generateBusinessCode;
