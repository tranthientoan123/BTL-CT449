const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Sach = require("../models/Sach");

// Tạo một sách hợp lệ để kiểm thử; `overrides` dùng để thay từng trường.
function buildBook(overrides = {}) {
    return new Sach({
        maSach: "S999",
        tenSach: "Sách kiểm thử",
        donGia: 50000,
        soQuyen: 3,
        nhaXuatBanId: new mongoose.Types.ObjectId(),
        ...overrides
    });
}

// Chạy validate() (bất đồng bộ, thay cho validateSync đã bị Mongoose đánh dấu sắp bỏ);
// trả về lỗi validate hoặc undefined nếu dữ liệu hợp lệ.
async function validationError(book) {
    try {
        await book.validate();
        return undefined;
    } catch (error) {
        return error;
    }
}

test("Sach accepts valid price and quantity, including zero", async () => {
    assert.equal(await validationError(buildBook()), undefined);
    assert.equal(await validationError(buildBook({ donGia: 0, soQuyen: 0 })), undefined);
});

test("Sach rejects a negative price", async () => {
    const error = await validationError(buildBook({ donGia: -1 }));
    assert.ok(error?.errors.donGia);
    assert.equal(error.errors.donGia.message, "Đơn giá không được âm");
});

test("Sach rejects a negative quantity", async () => {
    const error = await validationError(buildBook({ soQuyen: -2 }));
    assert.ok(error?.errors.soQuyen);
    assert.equal(error.errors.soQuyen.message, "Số quyển không được âm");
});

test("Sach rejects a fractional quantity", async () => {
    const error = await validationError(buildBook({ soQuyen: 2.5 }));
    assert.ok(error?.errors.soQuyen);
    assert.equal(error.errors.soQuyen.message, "Số quyển phải là số nguyên");
});
