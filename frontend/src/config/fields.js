export const nhaXuatBanFields = [
  { key: "tenNXB", label: "Tên nhà xuất bản", required: true },
  { key: "diaChi", label: "Địa chỉ" }
];

export const sachFields = [
  {
    key: "anhBia", label: "Ảnh bìa", type: "image", required: true, col: 12, previewTitleKey: "tenSach",
    hint: "JPEG, PNG, WebP hoặc GIF, tối đa 2 MB. Nên dùng ảnh dọc (tỉ lệ 2:3)."
  },
  { key: "tenSach", label: "Tên sách", required: true, col: 12 },
  { key: "nguonGocTacGia", label: "Tác giả / nguồn gốc" },
  { key: "nhaXuatBanId", label: "Nhà xuất bản", type: "select", optionsKey: "nhaXuatBan", required: true },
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
