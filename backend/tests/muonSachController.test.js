const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const {
    parseDateOnly,
    normalizeRequestedBookIds,
    toLoanResponse,
    getRenewalDate
} = require("../controllers/muonSachController");

test("parseDateOnly rejects impossible calendar dates", () => {
    assert.equal(parseDateOnly("2026-02-29"), null);
    assert.equal(parseDateOnly("2024-02-29").getDate(), 29);
});

test("normalizeRequestedBookIds supports one or many books and rejects duplicates", () => {
    const firstId = new mongoose.Types.ObjectId().toString();
    const secondId = new mongoose.Types.ObjectId().toString();

    assert.deepEqual(normalizeRequestedBookIds({ sachId: firstId }), [firstId]);
    assert.deepEqual(
        normalizeRequestedBookIds({ sachIds: [firstId, secondId] }),
        [firstId, secondId]
    );
    assert.equal(normalizeRequestedBookIds({ sachIds: [firstId, firstId] }), null);
    assert.equal(normalizeRequestedBookIds({ sachIds: [] }), null);
});

test("toLoanResponse keeps the existing flattened loan shape", () => {
    const headerId = new mongoose.Types.ObjectId();
    const reader = { _id: new mongoose.Types.ObjectId(), hoLot: "Nguyen", ten: "An" };
    const detail = {
        _id: new mongoose.Types.ObjectId(),
        phieuMuonId: headerId,
        sachId: { _id: new mongoose.Types.ObjectId(), tenSach: "Book" },
        ngayMuon: new Date("2026-11-28T00:00:00.000Z")
    };

    const response = toLoanResponse(detail, { _id: headerId, docGiaId: reader });

    assert.equal(response._id, detail._id);
    assert.equal(response.phieuMuonId, headerId);
    assert.equal(response.docGiaId, reader);
    assert.equal(response.sachId, detail.sachId);
    assert.equal(response.trangThaiDuyet, "choDuyet");
    assert.equal(response.soLanGiaHan, 0);

    const legacyResponse = toLoanResponse(
        { ...detail, legacyMuonSachId: detail._id },
        { _id: headerId, docGiaId: reader }
    );
    assert.equal(legacyResponse.trangThaiDuyet, "daDuyet");
});

test("getRenewalDate adds 14 days only to an eligible, not-overdue loan", () => {
    const today = new Date(2026, 10, 28);
    const loan = {
        trangThaiDuyet: "daDuyet",
        ngayNhan: new Date(2026, 10, 20),
        ngayTra: null,
        ngayHenTra: new Date(2026, 10, 30),
        soLanGiaHan: 0
    };

    assert.equal(
        getRenewalDate(loan, today).getTime(),
        new Date(2026, 11, 14).getTime()
    );
    assert.equal(
        getRenewalDate({ ...loan, soLanGiaHan: 1 }, today),
        null
    );
    assert.equal(
        getRenewalDate({ ...loan, ngayHenTra: new Date(2026, 10, 27) }, today),
        null
    );
    assert.equal(
        getRenewalDate({ ...loan, trangThaiDuyet: "choDuyet" }, today),
        null
    );
});
