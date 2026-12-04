// Sinh file Postman collection (định dạng v2.1) cho toàn bộ API: npm run postman
// Kết quả: postman/QLTV-API.postman_collection.json — trong Postman chọn Import rồi chọn file này.
// Postman tự lưu cookie phiên (qtlv.sid) sau khi gọi "Đăng nhập", nên các request sau dùng được ngay.
// Các request tạo mới tự lưu id vào biến của collection ({{sachMoiId}}, {{phieuId}}...) để request sau dùng lại.
const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "..", "postman", "QLTV-API.postman_collection.json");

// Tạo một request. body: object JSON; form: [[tên, giá trị | null nếu là file]]; save: { biến: "đường dẫn trong JSON trả về" }.
function req(name, method, url, { body, form, query, save, expect = [200], description } = {}) {
    const [pathPart] = url.split("?");
    const request = {
        method,
        header: [],
        url: {
            raw: `{{baseUrl}}${url}`,
            host: ["{{baseUrl}}"],
            path: pathPart.split("/").filter(Boolean),
            ...(query ? { query: Object.entries(query).map(([key, value]) => ({ key, value: String(value) })) } : {})
        },
        ...(description ? { description } : {})
    };
    if (query) request.url.raw += `?${Object.entries(query).map(([k, v]) => `${k}=${v}`).join("&")}`;
    if (body) {
        request.header.push({ key: "Content-Type", value: "application/json" });
        request.body = { mode: "raw", raw: JSON.stringify(body, null, 2), options: { raw: { language: "json" } } };
    }
    if (form) {
        request.body = {
            mode: "formdata",
            formdata: form.map(([key, value]) => (value === null
                ? { key, type: "file", src: [], description: "Chọn một ảnh JPEG/PNG/WebP/GIF tối đa 2 MB" }
                : { key, type: "text", value: String(value) }))
        };
    }
    const exec = [
        `pm.test("Mã trạng thái ${expect.join(" hoặc ")}", () => pm.expect(pm.response.code).to.be.oneOf(${JSON.stringify(expect)}));`
    ];
    for (const [variable, jsonPath] of Object.entries(save || {})) {
        exec.push(
            "try {",
            `    const value = pm.response.json()${jsonPath};`,
            `    if (value) pm.collectionVariables.set("${variable}", value);`,
            "} catch (e) {}"
        );
    }
    return { name, event: [{ listen: "test", script: { type: "text/javascript", exec } }], request };
}
const folder = (name, description, item) => ({ name, description, item });
const today = "{{ngayHomNay}}";

const collection = {
    info: {
        name: "Thư Viện – API quản lý mượn sách",
        description: [
            "Bộ request cho toàn bộ API của backend (Express + MongoDB).",
            "",
            "Cách dùng:",
            "1. Chạy backend (`npm run dev`), kiểm tra biến `baseUrl` (mặc định http://localhost:3000/api).",
            "2. Điền `adminIdentifier` / `adminPassword` (tài khoản admin) trong tab Variables của collection.",
            "3. Chạy cả collection bằng Runner, hoặc chạy từng request theo thứ tự thư mục.",
            "   Postman tự lưu cookie phiên sau mỗi lần đăng nhập và gửi kèm các request sau.",
            "4. Request tạo mới tự lưu id vào biến (`sachMoiId`, `phieuId`...) để các request sau dùng lại.",
            "",
            "An toàn dữ liệu: collection chỉ sửa / xóa những gì nó tự tạo (sách, nhà xuất bản, độc giả, nhân viên thử",
            "và tài khoản độc giả thử `testReaderEmail`). Thư mục cuối dọn sạch dữ liệu thử; chạy lại nhiều lần được.",
            "",
            "Mô tả mỗi request ghi quyền gọi trong ngoặc vuông: [Công khai], [Đã đăng nhập], [Độc giả], [Nhân viên, admin], [Admin].",
            "Request có ảnh dùng form-data: chọn file ảnh ở trường `anh` (không chọn thì server trả 400)."
        ].join("\n"),
        schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
    },
    // Ngày hôm nay và hạn trả +14 ngày (yyyy-mm-dd), tính lại trước mỗi request.
    event: [{
        listen: "prerequest",
        script: {
            type: "text/javascript",
            exec: [
                "const d = new Date();",
                "const pad = n => String(n).padStart(2, \"0\");",
                "pm.collectionVariables.set(\"ngayHomNay\", `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);",
                "const due = new Date(d); due.setDate(due.getDate() + 14);",
                "pm.collectionVariables.set(\"hanTra14Ngay\", `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`);"
            ]
        }
    }],
    variable: [
        ["baseUrl", "http://localhost:3000/api"],
        ["adminIdentifier", "admin@example.com"],
        ["adminPassword", ""],
        ["testReaderEmail", "doc.gia.thu.postman@example.com"],
        ["testReaderPassword", "MatKhau@123"],
        ["sachId", ""], ["sachMoiId", ""], ["nhaXuatBanMoiId", ""], ["docGiaMoiId", ""], ["nhanVienMoiId", ""],
        ["phieuId", ""], ["phieuDocGiaId", ""], ["thongBaoId", ""], ["taiKhoanId", ""], ["lienHeId", ""],
        ["yeuCauId", ""], ["resetToken", ""], ["ngayHomNay", ""], ["hanTra14Ngay", ""],
        ["trichDanId", ""], ["danhGiaId", ""]
    ].map(([key, value]) => ({ key, value })),
    item: [
        folder("1. Đăng ký và đăng nhập", "Tạo tài khoản độc giả thử, rồi đăng nhập admin cho các thư mục quản trị.", [
            req("Đăng ký độc giả thử", "POST", "/auth/register", {
                body: { hoLot: "Độc giả", ten: "Postman", email: "{{testReaderEmail}}", password: "{{testReaderPassword}}" },
                expect: [201, 409],
                description: "[Công khai] Cần email hoặc số điện thoại; mật khẩu 8–128 ký tự. Đăng ký xong được đăng nhập luôn (409 nếu email đã có)."
            }),
            req("Tài khoản đang đăng nhập", "GET", "/auth/me", { expect: [200, 401] }),
            req("Quên mật khẩu", "POST", "/auth/quen-mat-khau", {
                body: { email: "{{testReaderEmail}}" },
                description: "[Công khai] Luôn trả cùng một thông báo; liên kết đặt lại gửi qua email (in ra log server nếu chưa cấu hình SMTP)."
            }),
            req("Kiểm tra token đặt lại mật khẩu", "GET", "/auth/dat-lai-mat-khau/kiem-tra", {
                query: { token: "{{resetToken}}" }, expect: [200, 400],
                description: "[Công khai] Dán token từ liên kết trong email vào biến `resetToken`; token sai hoặc hết hạn trả 400."
            }),
            req("Đặt lại mật khẩu bằng token", "POST", "/auth/dat-lai-mat-khau", {
                body: { token: "{{resetToken}}", matKhauMoi: "{{testReaderPassword}}" }, expect: [200, 400]
            }),
            req("Đăng nhập admin", "POST", "/auth/login", {
                body: { identifier: "{{adminIdentifier}}", password: "{{adminPassword}}", ghiNho: false },
                description: "[Công khai] `identifier` là email hoặc số điện thoại. Sai 5 lần trong 15 phút bị khóa tạm (429)."
            }),
            req("Xem hồ sơ của tôi", "GET", "/auth/ho-so")
        ]),
        folder("2. Nhà xuất bản", "Xem: công khai. Thêm, sửa: nhân viên và admin. Xóa: admin (ở thư mục dọn dữ liệu).", [
            req("Danh sách", "GET", "/nha-xuat-ban"),
            req("Thêm", "POST", "/nha-xuat-ban", { body: { tenNXB: "Nhà xuất bản Thử Postman", diaChi: "Cần Thơ" }, expect: [201], save: { nhaXuatBanMoiId: "._id" } }),
            req("Chi tiết", "GET", "/nha-xuat-ban/{{nhaXuatBanMoiId}}"),
            req("Sửa", "PUT", "/nha-xuat-ban/{{nhaXuatBanMoiId}}", { body: { tenNXB: "Nhà xuất bản Thử Postman", diaChi: "Ninh Kiều, Cần Thơ" } })
        ]),
        folder("3. Sách", "Xem: công khai. Thêm, sửa, ảnh: nhân viên và admin. Xóa: admin (ở thư mục dọn dữ liệu).", [
            req("Danh sách (toàn bộ)", "GET", "/sach"),
            req("Sách còn cho mượn", "GET", "/sach", {
                query: { conSach: "true" }, save: { sachId: "[0]._id" },
                description: "[Công khai] Lưu sách đầu tiên còn quyển vào biến `sachId` để thư mục Mượn trả dùng."
            }),
            req("Danh sách có lọc và phân trang", "GET", "/sach", {
                query: { q: "", theLoai: "Văn học Việt Nam", conSach: "true", page: 1, limit: 20 },
                description: "[Công khai] Có `page` thì trả `{ items, total, page, limit, totalPages }`."
            }),
            req("Danh sách thể loại", "GET", "/sach/the-loai"),
            req("Thể loại đang có sách", "GET", "/sach/the-loai", { query: { coSach: "true" } }),
            req("Chi tiết", "GET", "/sach/{{sachId}}"),
            req("Đánh giá của sách", "GET", "/sach/{{sachId}}/danh-gia", {
                query: { page: 1, limit: 10 },
                description: "[Công khai] Điểm trung bình, số đánh giá và danh sách đánh giá đang hiển thị. Độc giả đã đăng nhập nhận thêm `cuaToi` và `coTheDanhGia`."
            }),
            req("Thêm sách (kèm ảnh bìa)", "POST", "/sach", {
                form: [
                    ["tenSach", "Sách thử Postman"], ["nhaXuatBanId", "{{nhaXuatBanMoiId}}"], ["donGia", 85000], ["soQuyen", 5],
                    ["nguonGocTacGia", "Tác giả thử"], ["namXuatBan", 2024], ["theLoai", "Văn học Việt Nam"], ["anh", null]
                ],
                expect: [201, 400],
                save: { sachMoiId: "._id" },
                description: "[Nhân viên, admin] multipart/form-data; ảnh bìa (trường `anh`) là bắt buộc — chưa chọn file thì trả 400."
            }),
            req("Sửa thông tin", "PUT", "/sach/{{sachMoiId}}", { body: { donGia: 90000, viTri: "Tầng 2, Kệ A" }, expect: [200, 404] }),
            req("Thay ảnh bìa", "PUT", "/sach/{{sachMoiId}}/anh-bia", { form: [["anh", null]], expect: [200, 400, 404] }),
            req("Thêm ảnh phụ", "POST", "/sach/{{sachMoiId}}/anh-phu", { form: [["anh", null]], expect: [200, 201, 400, 404] }),
            req("Xóa ảnh phụ", "DELETE", "/sach/{{sachMoiId}}/anh-phu/ten-tep.jpg", { expect: [200, 404], description: "[Admin] Thay `ten-tep.jpg` bằng tên tệp trong mảng `anhPhu` của sách." })
        ]),
        folder("4. Độc giả", "Xem, thêm, sửa: nhân viên và admin. Xóa: admin. Khóa tài khoản ở thư mục Quản lý tài khoản.", [
            req("Danh sách", "GET", "/doc-gia"),
            req("Thêm", "POST", "/doc-gia", {
                body: { hoLot: "Trần Thị", ten: "Postman", ngaySinh: "2004-05-20", phai: "Nữ", diaChi: "Cần Thơ", email: "tran.postman@example.com" },
                expect: [201, 409], save: { docGiaMoiId: "._id" },
                description: "[Nhân viên, admin] `phai`: Nam / Nữ / Khác."
            }),
            req("Chi tiết", "GET", "/doc-gia/{{docGiaMoiId}}"),
            req("Sửa", "PUT", "/doc-gia/{{docGiaMoiId}}", { body: { hoLot: "Trần Thị", ten: "Postman", diaChi: "Ninh Kiều, Cần Thơ" } })
        ]),
        folder("5. Nhân viên", "Chỉ admin.", [
            req("Danh sách", "GET", "/nhan-vien"),
            req("Thêm (kèm tài khoản)", "POST", "/nhan-vien", {
                body: { hoTenNV: "Nhân viên Postman", chucVu: "Thủ thư", soDienThoai: "0999000111", email: "nv.postman@example.com", diaChi: "Cần Thơ", password: "ThuThu@2026" },
                expect: [201, 409], save: { nhanVienMoiId: "._id" }
            }),
            req("Chi tiết", "GET", "/nhan-vien/{{nhanVienMoiId}}"),
            req("Sửa", "PUT", "/nhan-vien/{{nhanVienMoiId}}", { body: { hoTenNV: "Nhân viên Postman", chucVu: "Thủ thư trưởng", soDienThoai: "0999000111", email: "nv.postman@example.com" } })
        ]),
        folder("6. Mượn trả (nhân viên)", "Quy trình đầy đủ: lập phiếu → duyệt → giao sách → nhận trả → thu phạt. Số quyển trong kho trở lại như cũ.", [
            req("Danh sách phiếu", "GET", "/muon-sach"),
            req("Lập phiếu hộ độc giả", "POST", "/muon-sach", {
                body: { docGiaId: "{{docGiaMoiId}}", sachIds: ["{{sachId}}"], ngayMuon: today, hanTraDuKien: "{{hanTra14Ngay}}" },
                expect: [201, 409], save: { phieuId: "._id" },
                description: "[Đã đăng nhập] Độc giả tự gửi thì bỏ `docGiaId`. `ngayMuon` là ngày hẹn nhận sách (từ hôm nay đến tối đa 7 ngày sau), `hanTraDuKien` (không bắt buộc) là hạn trả mong muốn, tối đa 14 ngày sau ngày hẹn nhận."
            }),
            req("Chi tiết phiếu", "GET", "/muon-sach/{{phieuId}}"),
            req("Duyệt", "PUT", "/muon-sach/{{phieuId}}/duyet", { expect: [200, 409] }),
            req("Từ chối", "PUT", "/muon-sach/{{phieuId}}/tu-choi", {
                body: { lyDoTuChoi: "Sách đang được bảo trì" }, expect: [200, 409],
                description: "[Nhân viên, admin] Chỉ từ chối được yêu cầu đang chờ duyệt; phiếu vừa duyệt ở bước trên sẽ trả 409."
            }),
            req("Giao sách", "PUT", "/muon-sach/{{phieuId}}/nhan", {
                body: { ngayHenTra: "{{hanTra14Ngay}}", nhanVienId: "{{nhanVienMoiId}}" }, expect: [200, 409],
                description: "[Nhân viên, admin] Hạn trả tối đa 14 ngày kể từ hôm nay; admin phải chỉ định `nhanVienId` chịu trách nhiệm."
            }),
            req("Nhận trả sách", "PUT", "/muon-sach/{{phieuId}}/tra", {
                body: { ngayTra: today, tinhTrangSach: "tot" }, expect: [200, 409],
                description: "[Nhân viên, admin] `tinhTrangSach`: tot / huHaiNhe (phạt 15.000 đ) / rach (phạt bằng đơn giá)."
            }),
            req("Ghi nhận đã thu phạt", "PUT", "/muon-sach/{{phieuId}}/thanh-toan-phat", {
                expect: [200, 409], description: "[Nhân viên, admin] Phiếu không có tiền phạt trả 409."
            })
        ]),
        folder("7. Thông báo, thống kê, trích dẫn và đánh giá", "Thông báo của tài khoản đang đăng nhập (mọi vai trò). Gửi thông báo chung, xem thống kê, thêm/sửa trích dẫn, ẩn/hiện đánh giá: nhân viên và admin.", [
            req("Thông báo của tôi", "GET", "/thong-bao", { query: { limit: 20 }, save: { thongBaoId: ".items[0]._id" } }),
            req("Chỉ thông báo chưa đọc", "GET", "/thong-bao", { query: { chuaDoc: "true" } }),
            req("Đánh dấu đã đọc", "PUT", "/thong-bao/{{thongBaoId}}/da-doc", { expect: [200, 404] }),
            req("Đánh dấu tất cả đã đọc", "PUT", "/thong-bao/da-doc-tat-ca"),
            req("Gửi thông báo cho nhân viên", "POST", "/thong-bao", {
                body: { nhom: "nhanvien", tieuDe: "Thông báo thử", noiDung: "Thông báo gửi từ Postman để kiểm thử." }, expect: [201],
                description: "[Nhân viên, admin] `nhom`: docgia / nhanvien / tatca."
            }),
            req("Thống kê tổng quan", "GET", "/thong-ke", {
                description: "[Nhân viên, admin] Tổng quan, mượn trả, tiền phạt, 6 tháng gần nhất, theo thể loại, top sách, hoạt động gần đây."
            }),
            req("Thêm trích dẫn", "POST", "/trich-dan", {
                body: { noiDung: "Trích dẫn thử từ Postman.", tacGia: "Postman", nguon: "Kiểm thử API" }, expect: [201],
                save: { trichDanId: "._id" }, description: "[Nhân viên, admin] `hienThi: false` để thêm ở trạng thái ẩn."
            }),
            req("Sửa trích dẫn", "PUT", "/trich-dan/{{trichDanId}}", {
                body: { noiDung: "Trích dẫn thử từ Postman (đã sửa).", tacGia: "Postman", hienThi: true }, expect: [200, 404]
            }),
            req("Mọi trích dẫn (kể cả đang ẩn)", "GET", "/trich-dan", { query: { tatCa: "true" }, description: "[Nhân viên, admin] Độc giả gửi `tatCa=true` vẫn chỉ nhận trích dẫn đang hiển thị." }),
            req("Danh sách đánh giá", "GET", "/danh-gia", {
                query: { trangThai: "hienThi" }, save: { danhGiaId: "[0]._id" },
                description: "[Nhân viên, admin] `trangThai`: hienThi / an; lọc thêm theo `sachId`."
            }),
            req("Ẩn đánh giá", "PUT", "/danh-gia/{{danhGiaId}}/an", {
                body: { an: true, lyDoAn: "Kiểm thử từ Postman" }, expect: [200, 404],
                description: "[Nhân viên, admin] Bắt buộc có lý do; độc giả nhận thông báo. Gửi `{ an: false }` để hiện lại."
            }),
            req("Hiện lại đánh giá", "PUT", "/danh-gia/{{danhGiaId}}/an", { body: { an: false }, expect: [200, 404] })
        ]),
        folder("8. Quản lý tài khoản", "Chỉ admin; thao tác trên tài khoản độc giả thử.", [
            req("Danh sách tài khoản", "GET", "/tai-khoan", { query: { vaiTro: "docgia", q: "{{testReaderEmail}}" }, save: { taiKhoanId: "[0]._id" } }),
            req("Khóa / mở khóa", "PUT", "/tai-khoan/{{taiKhoanId}}/trang-thai", { body: { active: true }, expect: [200, 404], description: "[Admin] `{ active: false }` để khóa." }),
            req("Đặt mật khẩu mới", "PUT", "/tai-khoan/{{taiKhoanId}}/mat-khau", { body: { matKhauMoi: "{{testReaderPassword}}" }, expect: [200, 404] })
        ]),
        folder("9. Chức năng độc giả", "Đăng nhập bằng tài khoản độc giả thử.", [
            req("Đăng nhập độc giả thử", "POST", "/auth/login", { body: { identifier: "{{testReaderEmail}}", password: "{{testReaderPassword}}" } }),
            req("Sửa hồ sơ", "PUT", "/auth/ho-so", {
                body: { hoLot: "Độc giả", ten: "Postman", phai: "Nam", diaChi: "Cần Thơ", email: "{{testReaderEmail}}" },
                description: "[Đã đăng nhập] Gửi đủ hồ sơ; tài khoản phải giữ lại email hoặc số điện thoại để đăng nhập."
            }),
            req("Đổi mật khẩu", "PUT", "/auth/doi-mat-khau", { body: { matKhauCu: "{{testReaderPassword}}", matKhauMoi: "{{testReaderPassword}}" }, expect: [200, 400] }),
            req("Đặt ảnh đại diện", "PUT", "/auth/anh-dai-dien", { form: [["anh", null]], expect: [200, 400] }),
            req("Gỡ ảnh đại diện", "DELETE", "/auth/anh-dai-dien"),
            req("Gửi yêu cầu mượn", "POST", "/muon-sach", { body: { sachIds: ["{{sachId}}"], ngayMuon: today, hanTraDuKien: "{{hanTra14Ngay}}" }, expect: [201, 409], save: { phieuDocGiaId: "._id" } }),
            req("Phiếu của tôi", "GET", "/muon-sach"),
            req("Gia hạn", "PUT", "/muon-sach/{{phieuDocGiaId}}/gia-han", {
                expect: [200, 409], description: "[Độc giả] Chỉ gia hạn được sách đang mượn, chưa quá hạn, một lần (+14 ngày); yêu cầu chưa nhận sách trả 409."
            }),
            req("Hủy yêu cầu mượn", "DELETE", "/muon-sach/{{phieuDocGiaId}}", { expect: [200, 404, 409] }),
            req("Thêm sách vào tủ sách", "POST", "/tu-sach/{{sachId}}", { expect: [200, 201, 404, 409], description: "[Độc giả] Thêm lại sách đã có trả 200; tủ sách tối đa 100 cuốn." }),
            req("Tủ sách của tôi", "GET", "/tu-sach"),
            req("Bỏ sách khỏi tủ sách", "DELETE", "/tu-sach/{{sachId}}", { expect: [200, 404] }),
            req("Viết / sửa đánh giá", "PUT", "/sach/{{sachId}}/danh-gia", {
                body: { soSao: 5, binhLuan: "Sách rất hay." }, expect: [200, 201, 403],
                description: "[Độc giả] Chỉ đánh giá được sách đã từng mượn (chưa mượn trả 403). `soSao` 1–5, `binhLuan` tối đa 1000 ký tự."
            }),
            req("Xóa đánh giá của tôi", "DELETE", "/sach/{{sachId}}/danh-gia", { expect: [200, 404] }),
            req("Trích dẫn hôm nay", "GET", "/trich-dan/hom-nay", { description: "[Công khai] Mỗi ngày một câu; `ngauNhien=true` lấy ngẫu nhiên." }),
            req("Danh sách trích dẫn", "GET", "/trich-dan", { query: { page: 1, limit: 12, q: "học" }, description: "[Công khai] Tìm theo nội dung, tác giả hoặc nguồn." }),
            req("Gửi liên hệ", "POST", "/lien-he", { body: { chuDe: "hoiDap", tieuDe: "Giờ mở cửa", noiDung: "Thư viện có mở cửa chủ nhật không?" }, expect: [201, 429], save: { lienHeId: "._id" } }),
            req("Liên hệ của tôi", "GET", "/lien-he/cua-toi"),
            req("Gửi yêu cầu xóa tài khoản", "POST", "/yeu-cau-xoa-tai-khoan", { body: { matKhau: "{{testReaderPassword}}", lyDo: "Tài khoản kiểm thử" }, expect: [201, 409], save: { yeuCauId: "._id" } }),
            req("Yêu cầu của tôi", "GET", "/yeu-cau-xoa-tai-khoan/cua-toi"),
            req("Rút lại yêu cầu", "DELETE", "/yeu-cau-xoa-tai-khoan/cua-toi", { expect: [200, 404] }),
            req("Gửi lại yêu cầu xóa tài khoản", "POST", "/yeu-cau-xoa-tai-khoan", { body: { matKhau: "{{testReaderPassword}}", lyDo: "Tài khoản kiểm thử" }, expect: [201, 409], save: { yeuCauId: "._id" } })
        ]),
        folder("10. Xử lý liên hệ và yêu cầu xóa", "Phản hồi liên hệ: nhân viên và admin. Duyệt yêu cầu xóa: admin (xóa luôn tài khoản độc giả thử).", [
            req("Đăng nhập lại admin", "POST", "/auth/login", { body: { identifier: "{{adminIdentifier}}", password: "{{adminPassword}}" } }),
            req("Danh sách liên hệ", "GET", "/lien-he", { query: { trangThai: "moi" } }),
            req("Phản hồi liên hệ", "PUT", "/lien-he/{{lienHeId}}/phan-hoi", { body: { phanHoi: "Thư viện mở cửa 8:00–17:00 cả chủ nhật." }, expect: [200, 404] }),
            req("Danh sách yêu cầu xóa", "GET", "/yeu-cau-xoa-tai-khoan", { query: { trangThai: "choDuyet" } }),
            req("Duyệt yêu cầu xóa", "PUT", "/yeu-cau-xoa-tai-khoan/{{yeuCauId}}/duyet", {
                body: {}, expect: [200, 404, 409],
                description: "[Admin] Xóa tài khoản người gửi. Nhân viên còn phụ trách phiếu cần `replacementNhanVienId`."
            }),
            req("Từ chối yêu cầu xóa", "PUT", "/yeu-cau-xoa-tai-khoan/{{yeuCauId}}/tu-choi", {
                body: { lyDo: "Còn sách chưa trả" }, expect: [200, 404, 409],
                description: "[Admin] Bắt buộc có lý do. Yêu cầu đã duyệt ở bước trên sẽ trả lỗi."
            })
        ]),
        folder("11. Dọn dữ liệu thử", "Chỉ admin: xóa những gì collection đã tạo, rồi đăng xuất.", [
            req("Xóa phiếu mượn", "DELETE", "/muon-sach/{{phieuId}}", { expect: [200, 404, 409], description: "[Admin] Chỉ xóa phiếu chưa giao sách hoặc đã trả xong (không còn nợ phạt)." }),
            req("Xóa sách thử", "DELETE", "/sach/{{sachMoiId}}", { expect: [200, 404, 409], description: "[Admin] Không xóa được sách đã có trong lịch sử mượn (409)." }),
            req("Xóa nhà xuất bản thử", "DELETE", "/nha-xuat-ban/{{nhaXuatBanMoiId}}", { expect: [200, 404, 409], description: "[Admin] Không xóa được khi còn sách thuộc nhà xuất bản này (409)." }),
            req("Xóa độc giả thử", "DELETE", "/doc-gia/{{docGiaMoiId}}", { expect: [200, 404, 409], description: "[Admin] Không xóa được độc giả đã có lịch sử mượn (409)." }),
            req("Xóa nhân viên thử", "DELETE", "/nhan-vien/{{nhanVienMoiId}}", {
                body: { replacementNhanVienId: "" }, expect: [200, 404, 409],
                description: "[Admin] Nhân viên còn phụ trách phiếu chưa xong cần `replacementNhanVienId` (409 nếu thiếu)."
            }),
            req("Xóa liên hệ thử", "DELETE", "/lien-he/{{lienHeId}}", { expect: [200, 404] }),
            req("Xóa trích dẫn thử", "DELETE", "/trich-dan/{{trichDanId}}", { expect: [200, 404] }),
            req("Xóa tài khoản độc giả thử", "DELETE", "/tai-khoan/{{taiKhoanId}}", { expect: [200, 404], description: "[Admin] Đã bị xóa khi duyệt yêu cầu xóa thì trả 404." }),
            req("Đăng xuất", "POST", "/auth/logout")
        ])
    ]
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(collection, null, 2) + "\n");
const count = collection.item.reduce((sum, f) => sum + f.item.length, 0);
console.log(`Đã tạo ${path.relative(process.cwd(), OUT)} (${collection.item.length} thư mục, ${count} request)`);
