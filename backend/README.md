# Backend – Website quản lý mượn sách

REST API cho hệ thống quản lý mượn sách của thư viện: độc giả tra cứu và đặt mượn sách; nhân viên duyệt yêu cầu, giao sách, nhận trả, tính và thu tiền phạt; admin quản lý nhân viên và xem thống kê.

**Công nghệ:** Node.js, Express 5, MongoDB (Mongoose 9), phiên đăng nhập bằng `express-session` lưu trong MongoDB, mật khẩu băm bằng bcrypt, upload ảnh bằng multer.

## Yêu cầu

- Node.js 20.12 trở lên
- MongoDB 5 trở lên, chạy tại `mongodb://127.0.0.1:27017` hoặc một chuỗi kết nối khác

## Cài đặt và chạy

```bash
npm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
```

Mở `.env` và điền ít nhất `SESSION_SECRET`, chuỗi ngẫu nhiên từ 32 ký tự trở lên:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Nạp dữ liệu mẫu và tạo tài khoản admin đầu tiên:

```bash
npm run seed                 # nạp dữ liệu mẫu từ seed-data/ (thêm -- --reset để nạp lại từ đầu)
npm run seed:quotes          # chỉ nạp trích dẫn mẫu vào database đang có dữ liệu (bỏ qua nếu đã có)
npm run db:backup            # sao lưu toàn bộ database ra backups/<tên>-<thời điểm>/ (mỗi collection một file JSON)
npm run seed:demo            # thêm hoạt động mẫu 6 tháng (phiếu mượn đủ trạng thái, tiền phạt, đánh giá, độc giả mẫu) cho biểu đồ
npm run seed:demo:xoa        # gỡ toàn bộ hoạt động mẫu (đánh dấu demo: true), trả lại số sách trong kho
npm run bootstrap:admin      # cần ADMIN_EMAIL hoặc ADMIN_PHONE và ADMIN_PASSWORD trong .env
npm start                    # hoặc npm run dev để tự khởi động lại khi sửa code
```

Server chạy tại `http://localhost:3000`. Nếu có bản build frontend ở `../frontend/dist`, hoặc ở thư mục khai báo trong `FRONTEND_DIST`, backend sẽ phục vụ luôn giao diện ở cùng địa chỉ.

### Tài khoản sau khi seed

| Vai trò       | Đăng nhập bằng                                | Mật khẩu                                                                    |
| ------------- | --------------------------------------------- | --------------------------------------------------------------------------- |
| Admin         | `ADMIN_EMAIL` hoặc `ADMIN_PHONE`              | `ADMIN_PASSWORD`                                                            |
| Nhân viên mẫu | số điện thoại trong `seed-data/NhanVien.json` | `SEED_DEMO_PASSWORD` nếu có đặt, nếu không thì mật khẩu gốc của dữ liệu mẫu |
| Độc giả mẫu   | số điện thoại trong `seed-data/DocGia.json`   | `SEED_DEMO_PASSWORD`; chỉ được tạo khi biến này có giá trị                  |

Độc giả mới có thể tự đăng ký qua `POST /api/auth/register`.

## Biến môi trường

| Biến                                                                           | Bắt buộc                   | Ý nghĩa                                                                                                                                                                                  |
| ------------------------------------------------------------------------------ | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SESSION_SECRET`                                                               | Có                         | Khóa ký cookie phiên, tối thiểu 32 ký tự                                                                                                                                                 |
| `MONGODB_URI`                                                                  | Không                      | Mặc định `mongodb://127.0.0.1:27017/QLTV`                                                                                                                                                |
| `PORT`                                                                         | Không                      | Mặc định `3000`                                                                                                                                                                          |
| `NODE_ENV`                                                                     | Không                      | `production`: cookie `secure`, `trust proxy`, ẩn chi tiết lỗi 500                                                                                                                        |
| `ADMIN_EMAIL`, `ADMIN_PHONE`, `ADMIN_PASSWORD`                                 | Khi chạy `bootstrap:admin` | Tài khoản admin đầu tiên                                                                                                                                                                 |
| `SEED_DEMO_PASSWORD`                                                           | Không                      | Mật khẩu chung cho tài khoản demo khi chạy `seed`                                                                                                                                        |
| `UPLOAD_DIR`                                                                   | Không                      | Thư mục lưu ảnh, mặc định `./uploads`                                                                                                                                                    |
| `FRONTEND_DIST`                                                                | Không                      | Thư mục build frontend, mặc định `../frontend/dist`                                                                                                                                      |
| `APP_URL`                                                                      | Không                      | Địa chỉ frontend dùng trong liên kết đặt lại mật khẩu; mặc định lấy theo địa chỉ request                                                                                                 |
| `CORS_ORIGINS`                                                                 | Không                      | Origin của giao diện chạy ở tên miền khác (vd. `https://tranthientoan123.github.io`), cách nhau dấu phẩy. Khi đặt, cookie phiên dùng `SameSite=None; Secure` nên backend phải chạy HTTPS |
| `API_RATE_LIMIT`                                                               | Không                      | Số request `/api` tối đa mỗi IP trong 15 phút, mặc định 1000                                                                                                                             |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Không                      | Cấu hình gửi email. Không đặt `SMTP_HOST` thì email được in ra log server (dùng khi phát triển)                                                                                          |

## Kiểm thử

```bash
npm test
```

Gồm kiểm thử đơn vị và một kiểm thử tích hợp chạy toàn bộ luồng nghiệp vụ qua HTTP. Kiểm thử tích hợp dùng một database tạm và xóa nó khi xong; nếu không kết nối được MongoDB thì kiểm thử này tự bỏ qua. Có thể chỉ định MongoDB khác bằng `MONGODB_TEST_URI`.

### Postman

File [postman/QLTV-API.postman_collection.json](postman/QLTV-API.postman_collection.json) chứa 78 request cho toàn bộ API, chia 11 thư mục theo đúng thứ tự một lượt kiểm thử: đăng ký độc giả thử → quản trị (nhà xuất bản, sách, độc giả, nhân viên, mượn trả, thông báo, thống kê, tài khoản) → chức năng độc giả → xử lý liên hệ và yêu cầu xóa → dọn dữ liệu thử.

1. Trong Postman chọn **Import** rồi chọn file trên.
2. Ở tab **Variables** của collection, điền `adminIdentifier` và `adminPassword` (tài khoản admin), kiểm tra `baseUrl`.
3. Chạy cả collection bằng **Run collection**. Mỗi request có test kiểm tra mã trạng thái; request tạo mới tự lưu id vào biến cho request sau. Request có ảnh (`form-data`, trường `anh`) cần chọn file trước khi chạy.

Collection chỉ sửa và xóa dữ liệu do chính nó tạo ra, nên chạy lại nhiều lần được. Khi thêm hoặc đổi API, sửa [scripts/generatePostmanCollection.js](scripts/generatePostmanCollection.js) rồi chạy `npm run postman` để sinh lại file.

## Quy tắc nghiệp vụ

- **Phân quyền:** chỉ admin được xóa dữ liệu (sách, ảnh sách, độc giả, nhà xuất bản, nhân viên, phiếu mượn, liên hệ, tài khoản) và quản lý tài khoản. Thủ thư được xem, thêm, sửa và xử lý mượn trả nhưng không xóa. Độc giả chỉ hủy được yêu cầu mượn chưa nhận sách của mình.
- **Xóa tài khoản:** độc giả và nhân viên không tự xóa được tài khoản; họ gửi yêu cầu (xác nhận mật khẩu) và chờ admin duyệt. Khi duyệt: độc giả phải không còn sách chưa trả hoặc nợ phạt, các yêu cầu mượn đang chờ bị hủy, hồ sơ có lịch sử mượn được giữ lại; nhân viên đang phụ trách phiếu phải bàn giao cho nhân viên khác.

Luồng mượn: **gửi yêu cầu → duyệt / từ chối → nhận sách trong 24 giờ (quá hạn thì tự hủy, phạt) → (gia hạn) → trả sách → thanh toán phạt**.

- **Gửi yêu cầu:** độc giả chọn một hoặc nhiều sách, ngày hẹn nhận (từ hôm nay đến tối đa 7 ngày sau) và hạn trả dự kiến (tối đa 14 ngày sau ngày hẹn nhận). Bị từ chối nếu sách đã hết hoặc độc giả đang có yêu cầu/đang mượn chính cuốn đó.
- **Tồn kho:** `soQuyen` là số quyển đang ở trong kho; giảm khi giao sách, tăng khi trả (trừ sách bị rách). Phiếu đã duyệt nhưng chưa nhận sách được tính là _đặt trước_. Số có thể mượn bằng `soQuyen` trừ số đặt trước. Khi sửa sách, `soQuyen` không được nhỏ hơn số đang đặt trước.
- **Duyệt:** chỉ duyệt được khi còn quyển chưa bị đặt trước; nếu không, nhân viên phải từ chối kèm lý do. Hai nhân viên duyệt cùng lúc cuốn cuối cùng thì chỉ phiếu duyệt trước được giữ chỗ, phiếu kia trở lại chờ duyệt (409 `OUT_OF_STOCK`). Yêu cầu đã qua hết ngày hẹn nhận mà chưa được duyệt thì tác vụ nền tự từ chối (không phạt) và báo cho độc giả.
- **Giữ chỗ 24 giờ:** phiếu đã duyệt được giữ sách 24 giờ, tính từ 0 giờ ngày hẹn nhận (hoặc từ lúc duyệt nếu duyệt muộn hơn). Còn dưới 6 giờ thì độc giả được nhắc. Quá hạn không đến nhận: phiếu tự hủy (trạng thái _Quá hạn nhận_), quyển sách được nhả cho người khác và độc giả bị phạt 5.000 đ. Tác vụ nền kiểm tra mỗi 15 phút; nhân viên bấm giao sách cho phiếu đã quá hạn cũng bị chặn và phiếu bị hủy ngay.
- **Nhận sách:** chỉ từ ngày hẹn trở đi; hạn trả mặc định giữ đúng số ngày độc giả đã chọn, nhân viên sửa được, tối đa 14 ngày.
- **Gia hạn:** độc giả gia hạn 1 lần, thêm 14 ngày, khi sách chưa quá hạn và không có độc giả khác đang chờ cuốn đó vượt quá số quyển trong kho.
- **Giới hạn mượn:** mỗi độc giả có tối đa 5 cuốn đang mở cùng lúc, tính cả yêu cầu chờ duyệt, phiếu chờ nhận và sách chưa trả (409 `BORROW_LIMIT`). Áp dụng cho cả phiếu thủ thư lập hộ. Hai yêu cầu gửi cùng lúc được kiểm tra lại sau khi ghi, vượt giới hạn thì phiếu vừa tạo bị gỡ.
- **Tiền phạt:** 5.000 đ nếu không đến nhận sách đã đặt trong 24 giờ; 10.000 đ cho mỗi ngày trễ; 15.000 đ nếu hư hại nhẹ; bằng đơn giá nếu sách bị rách. Nhân viên ghi nhận thanh toán; phiếu còn nợ phạt thì không xóa được.
- **Khóa do nợ phạt:** mỗi khoản phạt phải nộp trong 7 ngày kể từ ngày phát sinh (ngày trả sách, hoặc ngày hết giữ chỗ nếu không đến nhận). Quá hạn mà chưa nộp thì tài khoản độc giả bị khóa: không đăng nhập được, phiên đang mở bị hủy, thủ thư không lập phiếu, duyệt hay giao sách cho độc giả đó (`FINE_LOCKED`). Trạng thái khóa tính trực tiếp từ các khoản phạt, không ghi vào tài khoản, nên nhân viên ghi nhận đã thu đủ phần quá hạn là tài khoản tự mở; admin không gỡ tay được.
- **Đánh giá sách:** độc giả chỉ đánh giá được sách đã từng nhận (đã mượn), mỗi sách một đánh giá (1–5 sao, bình luận tối đa 1000 ký tự), sửa và xóa được đánh giá của mình. Thủ thư/admin ẩn đánh giá vi phạm kèm lý do (độc giả nhận thông báo) hoặc hiện lại; chỉ admin xóa. Điểm trung bình chỉ tính đánh giá đang hiển thị.
- **Trích dẫn:** ai cũng xem được trích dẫn đang hiển thị; mỗi ngày một trích dẫn hôm nay (mọi người thấy cùng một câu). Thủ thư/admin thêm, sửa, ẩn/hiện; chỉ admin xóa.
- **Tủ sách cá nhân (My Shelf):** độc giả lưu sách muốn đọc/mượn sau, tối đa 100 cuốn, mới thêm đứng trước. Sách bị xóa tự biến mất khỏi tủ sách.
- **Thông báo:** tự gửi ở mỗi bước. Tác vụ nền chạy khi server khởi động và sau đó mỗi 6 giờ, nhắc sách _sắp đến hạn_ (trong 2 ngày) và _quá hạn_; mỗi hạn trả chỉ nhắc một lần.
- **Bảo mật:**
  - Đăng nhập sai 5 lần trong 15 phút bị khóa tạm theo IP và tài khoản; sai tổng cộng 20 lần từ một IP (cộng dồn mọi tài khoản) cũng bị khóa tạm. Khi tài khoản không tồn tại, thời gian phản hồi vẫn như khi sai mật khẩu.
  - Payload chứa toán tử MongoDB (`$...`) bị loại bỏ.
  - Tài khoản bị khóa không đăng nhập được, phiên đang mở cũng bị chặn ngay.
  - Đổi hoặc đặt lại mật khẩu sẽ đăng xuất mọi phiên khác của tài khoản; quên mật khẩu giới hạn 3 lần / 15 phút.
  - Ảnh tải lên được kiểm tra theo nội dung thật, tối đa 2 MB.
  - Mật khẩu băm bằng bcrypt (cost 12); phiên đăng nhập lưu ở server, cookie `httpOnly` nên JavaScript trên trang không đọc được.
  - **Chống CSRF:** cookie phiên `SameSite=Lax`, và mọi request POST/PUT/PATCH/DELETE có header `Origin` khác địa chỉ backend (và không nằm trong `CORS_ORIGINS`) bị trả 403.
  - **Chống XSS:** server xóa thẻ HTML/script trong mọi chuỗi gửi lên trước khi lưu (trừ mật khẩu, token); giao diện không dùng `v-html`, Vue tự mã hóa dữ liệu khi hiển thị; header Content-Security-Policy chỉ cho chạy script của chính trang.
  - **Header bảo mật** (tương đương Helmet): CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, HSTS khi chạy HTTPS.
  - **Giới hạn chung:** mỗi IP tối đa 1000 request `/api` trong 15 phút (đổi bằng `API_RATE_LIMIT`), vượt thì trả 429.

## API

Tất cả nằm dưới `/api`, nhận và trả JSON (trừ API ảnh dùng `multipart/form-data`, trường `anh`). Cột **Quyền** cho biết ai được gọi API: _Công khai_ (không cần đăng nhập), _Đã đăng nhập_ (mọi vai trò), _Độc giả_, _Nhân viên, admin_ (thủ thư và admin), _Admin_ (chỉ admin). Gọi khi chưa đăng nhập trả 401, sai vai trò trả 403.

| Phương thức & đường dẫn                                                          | Quyền                                         | Mô tả                                                                                                                                                                                         |
| -------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/register`                                                            | Công khai                                     | Độc giả đăng ký (email hoặc số điện thoại 10–11 chữ số, mật khẩu 8–128 ký tự)                                                                                                                 |
| `POST /auth/login`, `POST /auth/logout`                                          | Công khai                                     | Đăng nhập (`identifier` là email hoặc số điện thoại; `ghiNho: true` giữ phiên 30 ngày, ngược lại phiên hết khi đóng trình duyệt), đăng xuất                                                   |
| `POST /auth/quen-mat-khau`                                                       | Công khai                                     | `{ email }`: gửi liên kết đặt lại mật khẩu (hiệu lực 30 phút, dùng một lần); luôn trả cùng thông báo                                                                                          |
| `GET /auth/dat-lai-mat-khau/kiem-tra?token=` , `POST /auth/dat-lai-mat-khau`     | Công khai                                     | Kiểm tra token; đặt mật khẩu mới `{ token, matKhauMoi }`                                                                                                                                      |
| `GET /auth/me`                                                                   | Đã đăng nhập                                  | Tài khoản đang đăng nhập                                                                                                                                                                      |
| `GET /auth/ho-so`, `PUT /auth/ho-so`                                             | Đã đăng nhập                                  | Xem và tự sửa hồ sơ (độc giả: họ tên, ngày sinh, giới tính, liên hệ, địa chỉ; nhân viên: họ tên, liên hệ, địa chỉ)                                                                            |
| `PUT /auth/doi-mat-khau`                                                         | Đã đăng nhập                                  | `{ matKhauCu, matKhauMoi }`                                                                                                                                                                   |
| `PUT /auth/anh-dai-dien`, `DELETE /auth/anh-dai-dien`                            | Đã đăng nhập                                  | Đặt / thay (multipart, trường `anh`, JPEG/PNG/WebP/GIF ≤ 2 MB) hoặc gỡ ảnh đại diện của chính mình; ảnh cũ được xóa khỏi đĩa                                                                  |
| `GET /sach`                                                                      | Công khai                                     | Danh sách sách; tham số `q`, `theLoai`, `nhaXuatBanId`, `conSach=true` (chỉ sách còn quyển để đặt mượn); thêm `page`, `limit` để phân trang                                                   |
| `GET /sach/the-loai`, `GET /sach/:id`                                            | Công khai                                     | Danh sách thể loại; chi tiết sách (có `soDangMuon`, `soDatTruoc`, `soCoTheMuon`)                                                                                                              |
| `POST /sach`                                                                     | Nhân viên, admin                              | Thêm sách: multipart/form-data gồm các trường thông tin và **ảnh bìa bắt buộc** (trường `anh`)                                                                                                |
| `PUT /sach/:id`                                                                  | Nhân viên, admin                              | Sửa thông tin sách (JSON, chỉ các trường gửi lên)                                                                                                                                             |
| `DELETE /sach/:id`                                                               | Admin                                         | Xóa sách                                                                                                                                                                                      |
| `PUT /sach/:id/anh-bia`                                                          | Nhân viên, admin                              | Thay ảnh bìa (sách luôn phải có ảnh bìa nên không có API xóa)                                                                                                                                 |
| `POST /sach/:id/anh-phu`                                                         | Nhân viên, admin                              | Thêm ảnh phụ (tối đa 5)                                                                                                                                                                       |
| `DELETE /sach/:id/anh-phu/:tenTep`                                               | Admin                                         | Xóa ảnh phụ                                                                                                                                                                                   |
| `GET`/`POST /nha-xuat-ban`, `GET`/`PUT /nha-xuat-ban/:id`                        | Công khai (xem); nhân viên, admin (thêm, sửa) | Nhà xuất bản                                                                                                                                                                                  |
| `DELETE /nha-xuat-ban/:id`                                                       | Admin                                         | Xóa nhà xuất bản                                                                                                                                                                              |
| `GET`/`POST /doc-gia`, `GET`/`PUT /doc-gia/:id`                                  | Nhân viên, admin                              | Độc giả, kèm số sách đang mượn, tiền phạt còn nợ, trạng thái tài khoản                                                                                                                        |
| `DELETE /doc-gia/:id` | Admin | Xóa độc giả |
| `/nhan-vien` (CRUD) | Admin                                         | Nhân viên và tài khoản; xóa nhân viên đang phụ trách phiếu cần `replacementNhanVienId`                                                                                                        |
| `GET /muon-sach`, `GET /muon-sach/:id`                                           | Đã đăng nhập                                  | Phiếu mượn (độc giả chỉ thấy phiếu của mình); có trường `trangThai` tổng hợp                                                                                                                  |
| `POST /muon-sach`                                                                | Đã đăng nhập                                  | `{ sachIds: [...], ngayMuon: "YYYY-MM-DD", hanTraDuKien?: "YYYY-MM-DD" }` (ngày hẹn nhận tối đa 7 ngày kể từ hôm nay; hạn trả dự kiến sau ngày hẹn nhận, tối đa 14 ngày; bỏ trống thì lấy 14 ngày); nhân viên tạo hộ thì thêm `docGiaId` |
| `PUT /muon-sach/:id/duyet`, `/tu-choi`                                           | Nhân viên, admin                              | Duyệt; từ chối kèm `{ lyDoTuChoi }`                                                                                                                                                           |
| `PUT /muon-sach/:id/nhan`                                                        | Nhân viên, admin                              | Giao sách `{ ngayHenTra?, nhanVienId? }`; bỏ trống `ngayHenTra` thì giữ đúng số ngày mượn độc giả đã chọn, tính từ hôm nay; admin phải chỉ định `nhanVienId`                                  |
| `PUT /muon-sach/:id/gia-han`                                                     | Độc giả                                       | Gia hạn                                                                                                                                                                                       |
| `PUT /muon-sach/:id/tra`                                                         | Nhân viên, admin                              | Nhận trả `{ ngayTra, tinhTrangSach: "tot" \| "huHaiNhe" \| "rach" }`                                                                                                                          |
| `PUT /muon-sach/:id/thanh-toan-phat`                                             | Nhân viên, admin                              | Ghi nhận đã thu tiền phạt                                                                                                                                                                     |
| `DELETE /muon-sach/:id`                                                          | Admin; độc giả (phiếu của mình)               | Admin xóa phiếu chưa giao sách hoặc đã trả xong (không còn nợ phạt); độc giả hủy yêu cầu chưa nhận sách của mình. Thủ thư không có quyền xóa                                                  |
| `GET /thong-bao`                                                                 | Đã đăng nhập                                  | Thông báo của tôi kèm số chưa đọc (`?chuaDoc=true`, `?limit=`)                                                                                                                                |
| `PUT /thong-bao/:id/da-doc`, `PUT /thong-bao/da-doc-tat-ca`                      | Đã đăng nhập                                  | Đánh dấu đã đọc                                                                                                                                                                               |
| `POST /thong-bao`                                                                | Nhân viên, admin                              | Gửi thông báo `{ nhom: "docgia" \| "nhanvien" \| "tatca", tieuDe, noiDung }`                                                                                                                  |
| `GET /tai-khoan`                                                                 | Admin                                         | Mọi tài khoản kèm tên/mã hồ sơ, lần đăng nhập gần nhất; lọc `vaiTro`, `trangThai=hoatDong\|khoa`, `q`                                                                                         |
| `PUT /tai-khoan/:id/trang-thai`, `PUT /tai-khoan/:id/mat-khau`                   | Admin                                         | Khóa/mở khóa `{ active }`; đặt mật khẩu mới `{ matKhauMoi }`                                                                                                                                  |
| `DELETE /tai-khoan/:id`                                                          | Admin                                         | Xóa tài khoản kèm hồ sơ (cùng ràng buộc như duyệt yêu cầu xóa; nhân viên còn phụ trách phiếu cần `replacementNhanVienId`)                                                                     |
| `POST /yeu-cau-xoa-tai-khoan`                                                    | Độc giả, nhân viên                            | Gửi yêu cầu xóa tài khoản của chính mình `{ matKhau, lyDo? }`; độc giả phải trả hết sách và thanh toán phạt                                                                                   |
| `GET`/`DELETE /yeu-cau-xoa-tai-khoan/cua-toi`                                    | Đã đăng nhập                                  | Xem / rút lại yêu cầu đang chờ                                                                                                                                                                |
| `GET /yeu-cau-xoa-tai-khoan`, `PUT /yeu-cau-xoa-tai-khoan/:id/duyet`, `/tu-choi` | Admin                                         | Danh sách (`?trangThai=`), duyệt (xóa tài khoản; `replacementNhanVienId` khi cần bàn giao phiếu), từ chối `{ lyDo }`                                                                          |
| `POST /lien-he`, `GET /lien-he/cua-toi`                                          | Độc giả                                       | Độc giả gửi liên hệ `{ chuDe, tieuDe, noiDung }` (tối đa 5 tin/giờ), xem liên hệ đã gửi kèm phản hồi                                                                                          |
| `GET /lien-he`, `PUT /lien-he/:id/phan-hoi`                                      | Nhân viên, admin                              | Xem (`?trangThai=moi\|daPhanHoi`), phản hồi `{ phanHoi }` (gửi thông báo cho độc giả)                                                                                                         |
| `DELETE /lien-he/:id`                                                            | Admin                                         | Xóa liên hệ                                                                                                                                                                                   |
| `GET /sach/:id/danh-gia`                                                         | Công khai                                     | Điểm trung bình, số đánh giá, danh sách đánh giá đang hiển thị (`page`, `limit`); độc giả đăng nhập nhận thêm `cuaToi`, `coTheDanhGia` |
| `PUT`/`DELETE /sach/:id/danh-gia`                                                | Độc giả                                       | Viết/sửa `{ soSao: 1–5, binhLuan? }` (chỉ sách đã từng mượn) hoặc xóa đánh giá của mình |
| `GET /danh-gia`, `PUT /danh-gia/:id/an`                                          | Nhân viên, admin                              | Mọi đánh giá (`?trangThai=hienThi|an`, `?sachId=`); ẩn `{ an: true, lyDoAn }` hoặc hiện lại `{ an: false }` |
| `DELETE /danh-gia/:id`                                                           | Admin                                         | Xóa đánh giá |
| `GET /trich-dan`, `GET /trich-dan/hom-nay`                                       | Công khai                                     | Trích dẫn đang hiển thị (`q`, `page`, `limit`; nhân viên thêm `tatCa=true` để thấy cả câu đang ẩn); trích dẫn hôm nay (`ngauNhien=true` để lấy ngẫu nhiên) |
| `POST /trich-dan`, `PUT /trich-dan/:id`                                          | Nhân viên, admin                              | Thêm / sửa `{ noiDung, tacGia?, nguon?, hienThi? }` |
| `DELETE /trich-dan/:id`                                                          | Admin                                         | Xóa trích dẫn |
| `GET /tu-sach`, `POST`/`DELETE /tu-sach/:sachId`                                 | Độc giả                                       | Tủ sách cá nhân: xem (kèm số quyển có thể mượn), thêm, bỏ sách |
| `GET /thong-ke`                                                                  | Nhân viên, admin                              | Số liệu dashboard: tổng quan, mượn trả, tiền phạt, 6 tháng gần nhất, theo thể loại (số đầu sách, lượt mượn), top sách, hoạt động gần đây                                                      |

Ảnh tải lên được phục vụ tĩnh tại `/uploads/books/<tệp>` (ảnh sách) và `/uploads/avatars/<tệp>` (ảnh đại diện; bị xóa cùng tài khoản).

## Cơ sở dữ liệu

| Collection                   | Nội dung                                                                                                       |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `taikhoans`                  | Tài khoản đăng nhập: email/số điện thoại, mật khẩu đã băm, vai trò, `active`, liên kết `docGiaId`/`nhanVienId` |
| `yeucauxoataikhoans`         | Yêu cầu xóa tài khoản (lưu sẵn tên, mã, liên hệ của người gửi)                                                 |
| `lienhes`                    | Liên hệ của độc giả và phản hồi của thư viện                                                                   |
| `datlaimatkhaus`             | Token đặt lại mật khẩu (chỉ lưu mã băm, tự xóa sau khi hết hạn)                                                |
| `docgias`, `nhanviens`       | Hồ sơ độc giả (kèm tủ sách cá nhân `tuSach`), nhân viên                                                        |
| `nhaxuatbans`, `saches`      | Nhà xuất bản; sách (gồm thể loại, mô tả, ISBN, ảnh bìa, ảnh phụ, điểm đánh giá trung bình...)                  |
| `danhgias`                   | Đánh giá sách của độc giả (số sao, bình luận, trạng thái ẩn)                                                   |
| `trichdans`                  | Trích dẫn / danh ngôn                                                                                          |
| `phieumuons`, `chitietmuons` | Phiếu mượn (đầu phiếu theo độc giả) và từng sách trong phiếu (trạng thái, ngày, tiền phạt)                     |
| `thongbaos`                  | Thông báo theo tài khoản                                                                                       |
| `counters`                   | Bộ đếm sinh mã `DG…`, `NV…`, `S…`, `NXB…`, `PM…`                                                                    |
| `sessions`                   | Phiên đăng nhập                                                                                                |

`npm run db:indexes` tạo đủ index cho mọi collection; an toàn khi chạy lại.

## Cấu trúc thư mục

```
app.js            Tạo Express app (middleware, route)
server.js         Kết nối MongoDB rồi mới mở cổng và chạy các tác vụ nền (nhắc hạn trả, giữ chỗ 24 giờ)
controllers/      Xử lý nghiệp vụ cho từng nhóm API
models/           Schema Mongoose
routes/           Khai báo route và phân quyền
utils/            Xác thực, thông báo, nhắc hạn, upload ảnh, giới hạn đăng nhập...
scripts/          Seed dữ liệu, dữ liệu hoạt động mẫu, sao lưu, tạo admin, tạo index, sinh Postman collection
seed-data/        Dữ liệu mẫu
tests/            Kiểm thử (node:test)
```

## Giới hạn đã biết

- Bộ đếm đăng nhập sai và bộ đếm giới hạn request lưu trong bộ nhớ tiến trình, nên bị xóa khi khởi động lại; chạy nhiều instance cần chuyển sang store dùng chung.
- MongoDB chạy đơn lẻ (không replica set) nên không dùng transaction; các thao tác nhiều bước dùng cập nhật có điều kiện và hoàn tác thủ công khi bước sau lỗi.
- Tìm kiếm phân biệt dấu tiếng Việt ở phía server (tìm "sach" không ra "sách"); ô lọc trên giao diện thì bỏ dấu khi so khớp.
