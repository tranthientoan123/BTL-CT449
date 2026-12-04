// Cấu hình trường cho các form thêm/sửa. EntityForm.vue đọc cấu hình này để sinh form.
// type "select" lấy lựa chọn từ prop options (tải từ API thật) theo khóa optionsKey.

export const nhaXuatBanFields = [
  { key: "tenNXB", label: "Tên nhà xuất bản", required: true },
  { key: "diaChi", label: "Địa chỉ" }
];

export const trichDanFields = [
  { key: "noiDung", label: "Nội dung trích dẫn", type: "textarea", required: true, col: 12, hint: "Tối đa 500 ký tự" },
  { key: "tacGia", label: "Tác giả", hint: "Để trống nếu khuyết danh" },
  { key: "nguon", label: "Nguồn", hint: "Tên sách, bài viết… (không bắt buộc)" },
  {
    key: "hienThi", label: "Trạng thái", type: "select",
    staticOptions: [{ value: "true", label: "Hiển thị" }, { value: "false", label: "Ẩn" }],
    hint: "Bỏ trống thì trích dẫn được hiển thị"
  }
];

export const sachFields = [
  // Ảnh bìa bắt buộc: thêm sách phải chọn ảnh; khi sửa, chọn ảnh mới để thay.
  {
    key: "anhBia", label: "Ảnh bìa", type: "image", required: true, col: 12, previewTitleKey: "tenSach",
    hint: "JPEG, PNG, WebP hoặc GIF, tối đa 2 MB. Nên dùng ảnh dọc (tỉ lệ 2:3)."
  },
  { key: "tenSach", label: "Tên sách", required: true, col: 12 },
  { key: "nguonGocTacGia", label: "Tác giả / nguồn gốc" },
  // Gửi _id của nhà xuất bản theo đúng tên trường backend: nhaXuatBanId
  { key: "nhaXuatBanId", label: "Nhà xuất bản", type: "select", optionsKey: "nhaXuatBan", required: true },
  // Chọn từ danh sách thể loại của thư viện (GET /api/sach/the-loai)
  { key: "theLoai", label: "Thể loại", type: "select", optionsKey: "theLoai" },
  { key: "namXuatBan", label: "Năm xuất bản", type: "number", min: 0 },
  { key: "donGia", label: "Đơn giá (VND)", type: "number", min: 0, required: true },
  { key: "soQuyen", label: "Số quyển trong kho", type: "number", min: 0, step: 1, required: true },
  { key: "isbn", label: "ISBN", hint: "10 hoặc 13 chữ số" },
  { key: "soTrang", label: "Số trang", type: "number", min: 1 },
  { key: "ngonNgu", label: "Ngôn ngữ" },
  {
    key: "hinhThuc", label: "Hình thức", type: "select",
    staticOptions: ["Bìa mềm", "Bìa cứng", "Ebook", "Khác"].map(v => ({ value: v, label: v }))
  },
  { key: "viTri", label: "Vị trí trên kệ" },
  { key: "moTa", label: "Mô tả", type: "textarea", col: 12 }
];

export const docGiaFields = [
  { key: "hoLot", label: "Họ lót", required: true },
  { key: "ten", label: "Tên", required: true },
  { key: "ngaySinh", label: "Ngày sinh", type: "date" },
  {
    key: "phai", label: "Giới tính", type: "select",
    staticOptions: ["Nam", "Nữ", "Khác"].map(v => ({ value: v, label: v }))
  },
  { key: "dienThoai", label: "Điện thoại", type: "tel" },
  { key: "email", label: "Email", type: "email" },
  { key: "diaChi", label: "Địa chỉ", col: 12 }
];

// Không bao giờ điền sẵn mật khẩu khi sửa; để trống nghĩa là giữ mật khẩu cũ.
export function nhanVienFields(isEdit) {
  return [
    { key: "hoTenNV", label: "Họ tên", required: true },
    { key: "chucVu", label: "Chức vụ" },
    { key: "soDienThoai", label: "Số điện thoại", type: "tel", hint: "Dùng để đăng nhập (cần email hoặc số điện thoại)" },
    { key: "email", label: "Email", type: "email" },
    { key: "diaChi", label: "Địa chỉ", col: 12 },
    {
      key: "password", label: isEdit ? "Mật khẩu mới" : "Mật khẩu", type: "password", required: !isEdit,
      autocomplete: "new-password",
      hint: isEdit ? "Để trống nếu không đổi. 8–128 ký tự." : "8–128 ký tự."
    }
  ];
}
