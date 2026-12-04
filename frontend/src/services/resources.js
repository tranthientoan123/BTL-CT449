import api from "./api";

// Tạo bộ hàm CRUD cho một tài nguyên REST. Mọi URL dùng _id của bản ghi.
function crud(path) {
  return {
    list: params => api.get(path, { params }).then(r => r.data),
    get: id => api.get(`${path}/${id}`).then(r => r.data),
    create: data => api.post(path, data).then(r => r.data),
    update: (id, data) => api.put(`${path}/${id}`, data).then(r => r.data),
    remove: id => api.delete(`${path}/${id}`).then(r => r.data)
  };
}

export const authService = {
  login: (identifier, password, ghiNho = false) =>
    api.post("/auth/login", { identifier, password, ghiNho }).then(r => r.data.account),
  // { hoLot, ten, email?, soDienThoai?, password, ngaySinh?, phai?, diaChi? } — tạo tài khoản độc giả và đăng nhập luôn
  register: data => api.post("/auth/register", data).then(r => r.data.account),
  logout: () => api.post("/auth/logout").then(r => r.data),
  me: () => api.get("/auth/me").then(r => r.data.account),
  profile: () => api.get("/auth/ho-so").then(r => r.data),
  updateProfile: data => api.put("/auth/ho-so", data).then(r => r.data),
  changePassword: (matKhauCu, matKhauMoi) => api.put("/auth/doi-mat-khau", { matKhauCu, matKhauMoi }).then(r => r.data),
  // Ảnh đại diện: gửi multipart (header riêng để axios không chuyển FormData thành JSON)
  setAvatar: file => {
    const form = new FormData();
    form.append("anh", file);
    return api.put("/auth/anh-dai-dien", form, { headers: { "Content-Type": "multipart/form-data" } }).then(r => r.data);
  },
  removeAvatar: () => api.delete("/auth/anh-dai-dien").then(r => r.data),
  forgotPassword: email => api.post("/auth/quen-mat-khau", { email }).then(r => r.data),
  checkResetToken: token => api.get("/auth/dat-lai-mat-khau/kiem-tra", { params: { token } }).then(r => r.data),
  resetPassword: (token, matKhauMoi) => api.post("/auth/dat-lai-mat-khau", { token, matKhauMoi }).then(r => r.data)
};

// Quản lý tài khoản (chỉ admin)
export const taiKhoanService = {
  list: params => api.get("/tai-khoan", { params }).then(r => r.data),
  setStatus: (id, active) => api.put(`/tai-khoan/${id}/trang-thai`, { active }).then(r => r.data),
  resetPassword: (id, matKhauMoi) => api.put(`/tai-khoan/${id}/mat-khau`, { matKhauMoi }).then(r => r.data),
  // Nhân viên còn phụ trách phiếu: backend trả 409 REPLACEMENT_REQUIRED, gọi lại kèm replacementNhanVienId
  remove: (id, replacementNhanVienId) =>
    api.delete(`/tai-khoan/${id}`, replacementNhanVienId ? { data: { replacementNhanVienId } } : undefined).then(r => r.data)
};

// Yêu cầu xóa tài khoản: độc giả / nhân viên gửi, admin duyệt
export const yeuCauXoaTaiKhoanService = {
  create: (matKhau, lyDo) => api.post("/yeu-cau-xoa-tai-khoan", { matKhau, lyDo }).then(r => r.data),
  mine: () => api.get("/yeu-cau-xoa-tai-khoan/cua-toi").then(r => r.data),
  cancelMine: () => api.delete("/yeu-cau-xoa-tai-khoan/cua-toi").then(r => r.data),
  list: params => api.get("/yeu-cau-xoa-tai-khoan", { params }).then(r => r.data),
  approve: (id, replacementNhanVienId) =>
    api.put(`/yeu-cau-xoa-tai-khoan/${id}/duyet`, replacementNhanVienId ? { replacementNhanVienId } : {}).then(r => r.data),
  reject: (id, lyDo) => api.put(`/yeu-cau-xoa-tai-khoan/${id}/tu-choi`, { lyDo }).then(r => r.data)
};

// Liên hệ: độc giả gửi, thủ thư / admin phản hồi, admin xóa
export const lienHeService = {
  create: data => api.post("/lien-he", data).then(r => r.data),
  mine: () => api.get("/lien-he/cua-toi").then(r => r.data),
  list: params => api.get("/lien-he", { params }).then(r => r.data),
  reply: (id, phanHoi) => api.put(`/lien-he/${id}/phan-hoi`, { phanHoi }).then(r => r.data),
  remove: id => api.delete(`/lien-he/${id}`).then(r => r.data)
};

export const thongBaoService = {
  list: params => api.get("/thong-bao", { params }).then(r => r.data),
  markRead: id => api.put(`/thong-bao/${id}/da-doc`).then(r => r.data),
  markAllRead: () => api.put("/thong-bao/da-doc-tat-ca").then(r => r.data)
};

// Gửi multipart (header riêng để axios không chuyển FormData thành JSON).
const multipart = { headers: { "Content-Type": "multipart/form-data" } };
// Đóng gói thông tin sách và ảnh bìa thành FormData; bỏ các trường rỗng (undefined/null).
function bookForm(data, cover) {
  const form = new FormData();
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined && value !== null) form.append(key, value);
  }
  if (cover) form.append("anh", cover);
  return form;
}

export const sachService = {
  ...crud("/sach"),
  // Thêm sách: thông tin + ảnh bìa bắt buộc trong cùng một request.
  create: (data, cover) => api.post("/sach", bookForm(data, cover), multipart).then(r => r.data),
  setCover: (id, cover) => api.put(`/sach/${id}/anh-bia`, bookForm({}, cover), multipart).then(r => r.data),
  categories: () => api.get("/sach/the-loai").then(r => r.data)
};
export const docGiaService = crud("/doc-gia");
export const nhaXuatBanService = crud("/nha-xuat-ban");

export const nhanVienService = {
  ...crud("/nhan-vien"),
  // Lần 1: body rỗng. Lần 2 (khi backend trả 409 REPLACEMENT_REQUIRED): gửi nhân viên thay thế.
  // Với axios.delete, body phải đặt trong thuộc tính data của config.
  remove: (id, replacementNhanVienId) =>
    api
      .delete(`/nhan-vien/${id}`, replacementNhanVienId ? { data: { replacementNhanVienId } } : undefined)
      .then(r => r.data)
};

export const muonSachService = {
  list: () => api.get("/muon-sach").then(r => r.data),
  get: id => api.get(`/muon-sach/${id}`).then(r => r.data),
  // { docGiaId, sachIds: [...], ngayMuon: "YYYY-MM-DD", nhanVienId? (chỉ admin) }
  create: data => api.post("/muon-sach", data).then(r => r.data),
  approve: id => api.put(`/muon-sach/${id}/duyet`).then(r => r.data),
  reject: (id, lyDoTuChoi) => api.put(`/muon-sach/${id}/tu-choi`, { lyDoTuChoi }).then(r => r.data),
  // { ngayHenTra, nhanVienId? } — admin bắt buộc chỉ định nhanVienId
  confirmPickup: (id, data) => api.put(`/muon-sach/${id}/nhan`, data).then(r => r.data),
  // { ngayTra, tinhTrangSach: "tot" | "huHaiNhe" | "rach" }
  returnBook: (id, data) => api.put(`/muon-sach/${id}/tra`, data).then(r => r.data),
  payFine: id => api.put(`/muon-sach/${id}/thanh-toan-phat`).then(r => r.data),
  renew: id => api.put(`/muon-sach/${id}/gia-han`).then(r => r.data),
  remove: id => api.delete(`/muon-sach/${id}`).then(r => r.data)
};

// Đánh giá sách: ai cũng xem; độc giả đã mượn viết/sửa/xóa đánh giá của mình; thủ thư ẩn/hiện; admin xóa
export const danhGiaService = {
  // { diemTrungBinh, soDanhGia, items, total, page, totalPages, cuaToi, coTheDanhGia }
  forBook: (sachId, params) => api.get(`/sach/${sachId}/danh-gia`, { params }).then(r => r.data),
  // { soSao: 1–5, binhLuan? }
  saveMine: (sachId, data) => api.put(`/sach/${sachId}/danh-gia`, data).then(r => r.data),
  removeMine: sachId => api.delete(`/sach/${sachId}/danh-gia`).then(r => r.data),
  list: params => api.get("/danh-gia", { params }).then(r => r.data),
  setHidden: (id, an, lyDoAn) => api.put(`/danh-gia/${id}/an`, an ? { an, lyDoAn } : { an }).then(r => r.data),
  remove: id => api.delete(`/danh-gia/${id}`).then(r => r.data)
};

// Trích dẫn: ai cũng xem; thủ thư / admin thêm, sửa; admin xóa
export const trichDanService = {
  ...crud("/trich-dan"),
  // Trích dẫn hôm nay; random = true lấy ngẫu nhiên một câu. Chưa có trích dẫn thì trả về null.
  today: (random = false) => api.get("/trich-dan/hom-nay", { params: random ? { ngauNhien: "true" } : {} }).then(r => r.data)
};

// Tủ sách cá nhân (My Shelf) của độc giả
export const tuSachService = {
  list: () => api.get("/tu-sach").then(r => r.data),
  add: sachId => api.post(`/tu-sach/${sachId}`).then(r => r.data),
  remove: sachId => api.delete(`/tu-sach/${sachId}`).then(r => r.data)
};

export const thongKeService = {
  get: () => api.get("/thong-ke").then(r => r.data)
};
