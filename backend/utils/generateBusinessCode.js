const Counter = require("../models/Counter");

const STARTING_SEQUENCE = 710;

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
