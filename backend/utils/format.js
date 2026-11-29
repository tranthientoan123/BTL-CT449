// Hàm dùng chung để xử lý ngày và định dạng nội dung thông báo theo kiểu Việt Nam.

// Mốc 0 giờ của một ngày (mặc định hôm nay), dùng để so sánh theo ngày, bỏ qua giờ phút.
function startOfDay(date = new Date()) {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);
    return result;
}

// "30/11/2026"
function formatDate(date) {
    return new Date(date).toLocaleDateString("vi-VN");
}

// "14:30 30/11/2026"
function formatDateTime(date) {
    const d = new Date(date);
    const time = d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", hour12: false });
    return `${time} ${formatDate(d)}`;
}

// "15.000 đ"
function formatMoney(value) {
    return `${Number(value || 0).toLocaleString("vi-VN")} đ`;
}

module.exports = { startOfDay, formatDate, formatDateTime, formatMoney };
