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

test("Sach accepts valid price and quantity, including zero", () => {
    assert.equal(buildBook().validateSync(), undefined);
    assert.equal(buildBook({ donGia: 0, soQuyen: 0 }).validateSync(), undefined);
});

test("Sach rejects a negative price", () => {
    const error = buildBook({ donGia: -1 }).validateSync();
    assert.ok(error?.errors.donGia);
    assert.equal(error.errors.donGia.message, "Đơn giá không được âm");
});

test("Sach rejects a negative quantity", () => {
    const error = buildBook({ soQuyen: -2 }).validateSync();
    assert.ok(error?.errors.soQuyen);
    assert.equal(error.errors.soQuyen.message, "Số quyển không được âm");
});

test("Sach rejects a fractional quantity", () => {
    const error = buildBook({ soQuyen: 2.5 }).validateSync();
    assert.ok(error?.errors.soQuyen);
    assert.equal(error.errors.soQuyen.message, "Số quyển phải là số nguyên");
});
