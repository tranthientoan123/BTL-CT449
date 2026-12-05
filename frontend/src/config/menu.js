// Menu theo vai trò, dùng chung cho sidebar (thủ thư/admin), menu ngang và thanh tab dưới đáy (độc giả).
// exact: chỉ sáng khi đúng đường dẫn (dùng cho trang chủ "/"). short: nhãn ngắn cho menu ngang / thanh tab.

// Menu thủ thư/admin chia nhóm theo công việc để sidebar có bố cục rõ ràng.
export const staffMenuGroups = [
  {
    label: "Nghiệp vụ",
    items: [
      { to: "/", label: "Tổng quan", icon: "bi-house-door", exact: true },
      { to: "/phieu-muon", label: "Phiếu mượn", icon: "bi-file-earmark-text" }
    ]
  },
  {
    label: "Danh mục",
    items: [
      { to: "/sach", label: "Sách", icon: "bi-book" },
      { to: "/doc-gia", label: "Độc giả", icon: "bi-people-fill" },
      { to: "/nha-xuat-ban", label: "Nhà xuất bản", icon: "bi-bank" }
    ]
  },
  {
    label: "Tương tác",
    items: [
      { to: "/lien-he-doc-gia", label: "Liên hệ độc giả", icon: "bi-chat-left-dots" },
      { to: "/quan-ly-danh-gia", label: "Đánh giá sách", icon: "bi-star" },
      { to: "/quan-ly-trich-dan", label: "Trích dẫn", icon: "bi-quote" }
    ]
  }
];

export const adminMenu = [
  { to: "/nhan-vien", label: "Nhân viên", icon: "bi-gear-fill" },
  { to: "/quan-ly-tai-khoan", label: "Quản lý tài khoản", icon: "bi-shield-lock" },
  { to: "/yeu-cau-xoa-tai-khoan", label: "Yêu cầu xóa", icon: "bi-person-x" }
];

// tab: true — mục hiện thẳng trên thanh tab dưới đáy (điện thoại); các mục còn lại nằm trong nút "Thêm".
export const readerMenu = [
  { to: "/trang-chu", label: "Trang chủ", short: "Trang chủ", icon: "bi-house-door", tab: true },
  { to: "/tra-cuu", label: "Tra cứu sách", short: "Tra cứu", icon: "bi-search", tab: true },
  { to: "/tu-sach", label: "Tủ sách của tôi", short: "Tủ sách", icon: "bi-heart", tab: true },
  { to: "/phieu-cua-toi", label: "Phiếu mượn của tôi", short: "Phiếu mượn", icon: "bi-journal-bookmark", tab: true },
  { to: "/trich-dan", label: "Trích dẫn", short: "Trích dẫn", icon: "bi-quote" },
  { to: "/lien-he", label: "Liên hệ", short: "Liên hệ", icon: "bi-chat-dots" }
];
