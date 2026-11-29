const { loadEnv, mongoUri } = require("./utils/env");
loadEnv();

const mongoose = require("mongoose");
const createApp = require("./app");
const { startLoanReminderScheduler } = require("./utils/loanReminders");
const { startPickupHoldScheduler } = require("./utils/pickupHolds");

const MONGODB_URI = mongoUri();

const app = createApp({
    mongoUrl: MONGODB_URI,
    sessionSecret: process.env.SESSION_SECRET
});

mongoose.connect(MONGODB_URI)
    .then(() => {
        console.log("Đã kết nối MongoDB");
        startLoanReminderScheduler();
        startPickupHoldScheduler();
    })
    .catch((error) => {
        console.log("Lỗi kết nối MongoDB:", error);
    });

const PORT = process.env.PORT || 3000;
// Express 5 gọi callback cả khi lỗi (vd. cổng đã bị chiếm), nên phải kiểm tra error trước khi báo chạy.
app.listen(PORT, error => {
    if (error) {
        console.error(error.code === "EADDRINUSE"
            ? `Cổng ${PORT} đang được chương trình khác dùng. Tắt chương trình đó hoặc đổi PORT trong .env.`
            : `Không thể khởi động server: ${error.message}`);
        process.exit(1);
    }
    console.log(`Server đang chạy tại http://localhost:${PORT}`);
});
