// Sao lưu toàn bộ database ra thư mục backups/<tên database>-<thời điểm>/, mỗi collection một file JSON
// (định dạng Extended JSON của MongoDB nên giữ đúng ObjectId, ngày tháng). Dùng khi không có mongodump:
//   npm run db:backup
// Khôi phục một collection: đọc file bằng EJSON.parse rồi insertMany vào collection rỗng.
const { loadEnv, mongoUri } = require("../utils/env");
loadEnv();

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const { EJSON } = mongoose.mongo.BSON;
const BACKUP_ROOT = path.join(__dirname, "..", "backups");

// Thời điểm dạng 2026-12-05_04-30-00 để đặt tên thư mục.
function stamp(date = new Date()) {
    const pad = n => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

// Đọc lần lượt từng collection và ghi ra <tên collection>.json trong thư mục sao lưu mới.
async function backup() {
    await mongoose.connect(mongoUri());
    const db = mongoose.connection.db;
    const dir = path.join(BACKUP_ROOT, `${db.databaseName}-${stamp()}`);
    fs.mkdirSync(dir, { recursive: true });

    const collections = await db.listCollections({}, { nameOnly: true }).toArray();
    let total = 0;
    for (const { name } of collections) {
        const docs = await db.collection(name).find().toArray();
        fs.writeFileSync(path.join(dir, `${name}.json`), EJSON.stringify(docs, null, 2, { relaxed: false }));
        total += docs.length;
        console.log(`  ${name}: ${docs.length}`);
    }
    console.log(`Đã sao lưu ${collections.length} collection (${total} bản ghi) vào ${dir}`);
}

backup()
    .catch(error => {
        console.error("Không thể sao lưu:", error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
