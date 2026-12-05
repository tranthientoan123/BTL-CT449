// Nhận, kiểm tra và lưu ảnh tải lên (ảnh sách, ảnh đại diện) vào thư mục uploads/.
const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const multer = require("multer");

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "../uploads"));
// Các thư mục ảnh do server quản lý: tên thư mục con trong uploads/ và đường dẫn công khai tương ứng.
const IMAGE_FOLDERS = {
    books: { dir: path.join(UPLOAD_ROOT, "books"), url: "/uploads/books/" },
    avatars: { dir: path.join(UPLOAD_ROOT, "avatars"), url: "/uploads/avatars/" }
};

// Nhận ảnh trong bộ nhớ để kiểm tra nội dung thật trước khi ghi ra đĩa.
const imageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMAGE_BYTES, files: 5 },
    fileFilter: (req, file, callback) => {
        if (!file.mimetype.startsWith("image/")) {
            return callback(new UploadError("Chỉ chấp nhận tệp ảnh"));
        }
        return callback(null, true);
    }
});

// Lỗi do file tải lên không hợp lệ (sai định dạng, quá lớn); controller trả 400 cho loại lỗi này.
class UploadError extends Error {}

// Xác định định dạng ảnh theo chữ ký nhị phân, không tin tên tệp hay mimetype do client gửi.
function detectImageExtension(buffer) {
    if (!buffer || buffer.length < 12) return null;
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
    const head = buffer.subarray(0, 6).toString("ascii");
    if (head === "GIF87a" || head === "GIF89a") return "gif";
    if (buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
        buffer.subarray(8, 12).toString("ascii") === "WEBP") return "webp";
    return null;
}

// Lưu ảnh đã kiểm tra nội dung vào thư mục folder ("books" | "avatars"); trả về đường dẫn công khai.
async function saveImage(file, folder) {
    const target = IMAGE_FOLDERS[folder];
    const extension = detectImageExtension(file.buffer);
    if (!extension) {
        throw new UploadError("Tệp không phải ảnh JPEG, PNG, WebP hoặc GIF hợp lệ");
    }
    await fs.mkdir(target.dir, { recursive: true });
    const fileName = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}.${extension}`;
    await fs.writeFile(path.join(target.dir, fileName), file.buffer, { flag: "wx" });
    return `${target.url}${fileName}`;
}

// Chỉ nhận đường dẫn nằm trong thư mục folder, tên tệp không chứa ký tự lạ hay "..".
function isManagedImage(publicPath, folder) {
    const { url } = IMAGE_FOLDERS[folder];
    if (typeof publicPath !== "string" || !publicPath.startsWith(url)) return false;
    const fileName = publicPath.slice(url.length);
    return /^[\w.-]+$/.test(fileName) && !fileName.includes("..");
}

// Xóa các file ảnh do server quản lý; bỏ qua đường dẫn lạ và file đã không còn.
async function removeImages(publicPaths, folder) {
    const target = IMAGE_FOLDERS[folder];
    for (const publicPath of publicPaths.filter(Boolean)) {
        if (!isManagedImage(publicPath, folder)) continue;
        try {
            await fs.unlink(path.join(target.dir, publicPath.slice(target.url.length)));
        } catch (error) {
            if (error.code !== "ENOENT") console.error("Không thể xóa ảnh:", error);
        }
    }
}

// Các hàm tiện ích cho từng loại ảnh: ảnh sách (books) và ảnh đại diện (avatars).
const saveBookImage = file => saveImage(file, "books");
// Hàm tiện dụng cho từng loại ảnh: ảnh sách nằm trong uploads/books, ảnh đại diện trong uploads/avatars.
const isManagedBookImage = publicPath => isManagedImage(publicPath, "books");
const removeBookImages = publicPaths => removeImages(publicPaths, "books");
const saveAvatar = file => saveImage(file, "avatars");
const removeAvatar = publicPath => removeImages([publicPath], "avatars");

// Bọc middleware multer để trả lỗi 400 dễ hiểu thay vì lỗi 500.
function handleUpload(middleware) {
    return (req, res, next) => middleware(req, res, error => {
        if (!error) return next();
        if (error instanceof multer.MulterError) {
            const messages = {
                LIMIT_FILE_SIZE: `Mỗi ảnh tối đa ${MAX_IMAGE_BYTES / 1024 / 1024} MB`,
                LIMIT_FILE_COUNT: "Tải lên quá nhiều ảnh cùng lúc",
                LIMIT_UNEXPECTED_FILE: "Trường tệp không hợp lệ (dùng trường \"anh\")"
            };
            return res.status(400).json({ message: messages[error.code] || "Tải ảnh lên thất bại" });
        }
        if (error instanceof UploadError) {
            return res.status(400).json({ message: error.message });
        }
        return next(error);
    });
}

module.exports = {
    imageUpload,
    handleUpload,
    saveBookImage,
    removeBookImages,
    isManagedBookImage,
    saveAvatar,
    removeAvatar,
    UploadError,
    UPLOAD_ROOT
};
