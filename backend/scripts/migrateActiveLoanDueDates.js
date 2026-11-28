const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

const mongoose = require("mongoose");
const ChiTietMuon = require("../models/ChiTietMuon");

const execute = process.argv.includes("--execute");
const missingDueDateFilter = {
    trangThaiDuyet: "daDuyet",
    ngayNhan: { $type: "date" },
    ngayTra: null,
    $or: [
        { ngayHenTra: { $exists: false } },
        { ngayHenTra: null }
    ]
};

// Cộng thêm số ngày theo lịch.
function addCalendarDays(date, days) {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

// Bổ sung hạn trả cho các phiếu cũ đang mượn nhưng chưa có ngày hẹn trả.
async function migrateActiveLoanDueDates() {
    await mongoose.connect(
        mongoUri()
    );

    const loans = await ChiTietMuon.collection
        .find(missingDueDateFilter)
        .project({ _id: 1, ngayNhan: 1 })
        .toArray();
    console.log(JSON.stringify({
        mode: execute ? "execute" : "dry-run",
        activeLoansMissingDueDate: loans.length,
        dueDateRule: "14 calendar days after pickup",
        returnedLoansWillBeChanged: false
    }, null, 2));

    if (!execute) {
        return;
    }

    for (const loan of loans) {
        const result = await ChiTietMuon.collection.updateOne(
            {
                _id: loan._id,
                trangThaiDuyet: "daDuyet",
                ngayNhan: loan.ngayNhan,
                ngayTra: null,
                $or: [
                    { ngayHenTra: { $exists: false } },
                    { ngayHenTra: null }
                ]
            },
            { $set: { ngayHenTra: addCalendarDays(loan.ngayNhan, 14) } }
        );
        if (result.matchedCount !== 1) {
            throw new Error(
                "Một phiếu đã thay đổi trong lúc cập nhật; hãy chạy lại chế độ xem trước."
            );
        }
    }

    const remaining = await ChiTietMuon.collection.countDocuments(
        missingDueDateFilter
    );
    if (remaining) {
        throw new Error(
            `Vẫn còn ${remaining} phiếu đang mượn thiếu hạn trả sau khi cập nhật.`
        );
    }
    console.log(`Đã bổ sung hạn trả cho ${loans.length} phiếu đang mượn.`);
}

migrateActiveLoanDueDates()
    .catch(error => {
        console.error("Không thể bổ sung hạn trả:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
