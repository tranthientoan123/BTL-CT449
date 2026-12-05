// Điểm khởi động backend: nạp .env, kết nối MongoDB rồi mới mở cổng và chạy các tác vụ định kỳ.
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

const PORT = process.env.PORT || 3000;

// Chỉ mở cổng sau khi đã kết nối MongoDB: nếu database chưa sẵn sàng thì dừng hẳn kèm thông báo rõ ràng,
// thay vì nhận request rồi trả lỗi 500 cho mọi thao tác.
mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
    .then(() => {
        console.log("Đã kết nối MongoDB");
        // Express 5 gọi callback cả khi lỗi (vd. cổng đã bị chiếm), nên phải kiểm tra error trước khi báo chạy.
        app.listen(PORT, error => {
            if (error) {
                console.error(error.code === "EADDRINUSE"
                    ? `Cổng ${PORT} đang được chương trình khác dùng. Tắt chương trình đó hoặc đổi PORT trong .env.`
                    : `Không thể khởi động server: ${error.message}`);
                process.exit(1);
            }
            console.log(`Server đang chạy tại http://localhost:${PORT}`);
            startLoanReminderScheduler();
            startPickupHoldScheduler();
        });
    })
    .catch(error => {
        console.error(`Không kết nối được MongoDB (${MONGODB_URI}): ${error.message}`);
        console.error("Hãy bật MongoDB hoặc kiểm tra MONGODB_URI trong .env rồi chạy lại.");
        process.exit(1);
    });
