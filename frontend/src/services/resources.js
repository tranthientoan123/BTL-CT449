import api from "./api";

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
  register: data => api.post("/auth/register", data).then(r => r.data.account),
  logout: () => api.post("/auth/logout").then(r => r.data),
  me: () => api.get("/auth/me").then(r => r.data.account),
  profile: () => api.get("/auth/ho-so").then(r => r.data),
  updateProfile: data => api.put("/auth/ho-so", data).then(r => r.data),
  changePassword: (matKhauCu, matKhauMoi) => api.put("/auth/doi-mat-khau", { matKhauCu, matKhauMoi }).then(r => r.data),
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

export const taiKhoanService = {
  list: params => api.get("/tai-khoan", { params }).then(r => r.data),
  setStatus: (id, active) => api.put(`/tai-khoan/${id}/trang-thai`, { active }).then(r => r.data),
  resetPassword: (id, matKhauMoi) => api.put(`/tai-khoan/${id}/mat-khau`, { matKhauMoi }).then(r => r.data),
  remove: (id, replacementNhanVienId) =>
    api.delete(`/tai-khoan/${id}`, replacementNhanVienId ? { data: { replacementNhanVienId } } : undefined).then(r => r.data)
};

export const yeuCauXoaTaiKhoanService = {
  create: (matKhau, lyDo) => api.post("/yeu-cau-xoa-tai-khoan", { matKhau, lyDo }).then(r => r.data),
  mine: () => api.get("/yeu-cau-xoa-tai-khoan/cua-toi").then(r => r.data),
  cancelMine: () => api.delete("/yeu-cau-xoa-tai-khoan/cua-toi").then(r => r.data),
  list: params => api.get("/yeu-cau-xoa-tai-khoan", { params }).then(r => r.data),
  approve: (id, replacementNhanVienId) =>
    api.put(`/yeu-cau-xoa-tai-khoan/${id}/duyet`, replacementNhanVienId ? { replacementNhanVienId } : {}).then(r => r.data),
  reject: (id, lyDo) => api.put(`/yeu-cau-xoa-tai-khoan/${id}/tu-choi`, { lyDo }).then(r => r.data)
};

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

const multipart = { headers: { "Content-Type": "multipart/form-data" } };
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
  create: (data, cover) => api.post("/sach", bookForm(data, cover), multipart).then(r => r.data),
  setCover: (id, cover) => api.put(`/sach/${id}/anh-bia`, bookForm({}, cover), multipart).then(r => r.data),
  categories: () => api.get("/sach/the-loai").then(r => r.data)
};
export const docGiaService = crud("/doc-gia");
export const nhaXuatBanService = crud("/nha-xuat-ban");

export const nhanVienService = {
  ...crud("/nhan-vien"),
  remove: (id, replacementNhanVienId) =>
    api
      .delete(`/nhan-vien/${id}`, replacementNhanVienId ? { data: { replacementNhanVienId } } : undefined)
      .then(r => r.data)
};

export const muonSachService = {
  list: () => api.get("/muon-sach").then(r => r.data),
  get: id => api.get(`/muon-sach/${id}`).then(r => r.data),
  create: data => api.post("/muon-sach", data).then(r => r.data),
  approve: id => api.put(`/muon-sach/${id}/duyet`).then(r => r.data),
  reject: (id, lyDoTuChoi) => api.put(`/muon-sach/${id}/tu-choi`, { lyDoTuChoi }).then(r => r.data),
  confirmPickup: (id, data) => api.put(`/muon-sach/${id}/nhan`, data).then(r => r.data),
  returnBook: (id, data) => api.put(`/muon-sach/${id}/tra`, data).then(r => r.data),
  payFine: id => api.put(`/muon-sach/${id}/thanh-toan-phat`).then(r => r.data),
  renew: id => api.put(`/muon-sach/${id}/gia-han`).then(r => r.data),
  remove: id => api.delete(`/muon-sach/${id}`).then(r => r.data)
};

export const thongKeService = {
  get: () => api.get("/thong-ke").then(r => r.data)
};
