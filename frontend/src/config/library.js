// Ngày hẹn nhận sách xa nhất tính từ hôm nay (khớp với MAX_PICKUP_DAYS_AHEAD ở backend).
export const MAX_PICKUP_DAYS_AHEAD = 7;
// Số cuốn đang mở tối đa của một độc giả (chờ duyệt, chờ nhận, đang mượn) – khớp MAX_OPEN_BOOKS ở backend.
export const MAX_OPEN_BOOKS = 5;
// Số ngày được nộp phạt trước khi tài khoản bị khóa – khớp FINE_GRACE_DAYS ở backend.
export const FINE_GRACE_DAYS = 7;

// Thông tin thư viện hiển thị ở Trang chủ và trang Liên hệ. Sửa tại đây khi có thông tin thật.
export const LIBRARY_INFO = {
  name: "Thư Viện",
  slogan: "Đọc nhiều hơn, hiểu sâu hơn",
  address: "Số 1, đường Sách, phường Ninh Kiều, TP. Cần Thơ",
  phone: "0292 3 000 000",
  email: "lienhe@thuvien.example",
  hours: [
    { days: "Thứ Hai – Thứ Sáu", time: "7:30 – 20:00" },
    { days: "Thứ Bảy", time: "8:00 – 17:00" },
    { days: "Chủ Nhật, ngày lễ", time: "Nghỉ" }
  ],
  rules: [
    "Mượn tối đa 14 ngày, gia hạn 1 lần thêm 14 ngày khi chưa quá hạn.",
    "Trả trễ phạt 10.000 đ/ngày; sách hư hỏng nhẹ phạt 15.000 đ, rách phạt bằng giá sách.",
    `Đặt mượn trực tuyến (hẹn nhận trong vòng ${MAX_PICKUP_DAYS_AHEAD} ngày), nhận sách tại quầy từ ngày hẹn sau khi yêu cầu được duyệt.`,
    `Mỗi độc giả mượn tối đa ${MAX_OPEN_BOOKS} cuốn cùng lúc, tính cả yêu cầu đang chờ duyệt và chờ nhận.`,
    `Tiền phạt nộp trong ${FINE_GRACE_DAYS} ngày; quá hạn chưa nộp, tài khoản bị khóa đến khi nộp đủ.`
  ]
};

export const CHU_DE_LIEN_HE = [
  { value: "hoiDap", label: "Hỏi đáp" },
  { value: "muonTra", label: "Mượn – trả sách" },
  { value: "taiKhoan", label: "Tài khoản" },
  { value: "gopY", label: "Góp ý" },
  { value: "khac", label: "Khác" }
];

// Nhãn tiếng Việt của chủ đề liên hệ.
export const chuDeLabel = value => CHU_DE_LIEN_HE.find(c => c.value === value)?.label || "Khác";
