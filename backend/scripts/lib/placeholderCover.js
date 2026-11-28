// Tạo ảnh bìa PNG đơn giản (nền chuyển màu, gáy sách, dải trang trí) cho dữ liệu mẫu.
// Chỉ dùng zlib có sẵn của Node, không cần thư viện xử lý ảnh.
const zlib = require("zlib");

const WIDTH = 240;
const HEIGHT = 360;
const PALETTES = [
    ["#2d1d70", "#7c5cfa"],
    ["#0f766e", "#1fd1c6"],
    ["#9d174d", "#f472b6"],
    ["#1e3a8a", "#60a5fa"],
    ["#3f6212", "#a3e635"],
    ["#9a3412", "#fb923c"],
    ["#4c1d95", "#c084fc"],
    ["#134e4a", "#5eead4"]
];

// Đổi mã màu "#rrggbb" thành mảng [r, g, b].
const hexToRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
// Pha màu a sang màu b theo tỉ lệ t (0 = giữ nguyên a, 1 = thành b).
const mix = (a, b, t) => a.map((value, i) => Math.round(value + (b[i] - value) * t));

// Tạo một khối (chunk) của file PNG: độ dài + loại + dữ liệu + mã kiểm tra CRC32.
function chunk(type, data) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([length, body, crc]);
}

// Vẽ ảnh bìa tạm (PNG) cho dữ liệu mẫu: nền theo bảng màu thứ `index`, có gáy sách và các vạch trang trí.
function placeholderCover(index = 0) {
    const [dark, light] = PALETTES[index % PALETTES.length].map(hexToRgb);
    const white = [255, 255, 255];
    const rows = [];
    for (let y = 0; y < HEIGHT; y++) {
        const row = Buffer.alloc(1 + WIDTH * 3); // byte đầu: kiểu lọc 0 (none)
        for (let x = 0; x < WIDTH; x++) {
            let color = mix(dark, light, (x / WIDTH + y / HEIGHT) / 2);
            if (x < 16) color = mix(dark, [0, 0, 0], 0.25);                      // gáy sách
            else if (x < 19) color = mix(light, white, 0.4);                     // viền gáy
            if (y > 214 && y < 226 && x > 34 && x < 206) color = mix(light, white, 0.75); // dải trang trí
            if (y > 236 && y < 242 && x > 34 && x < 150) color = mix(light, white, 0.55);
            if (y > 60 && y < 150 && x > 34 && x < 206 && (x - 34 < 3 || 206 - x < 4 || y - 60 < 3 || 150 - y < 4)) {
                color = mix(light, white, 0.6);                                   // khung tên sách
            }
            row.set(color, 1 + x * 3);
        }
        rows.push(row);
    }
    const header = Buffer.alloc(13);
    header.writeUInt32BE(WIDTH, 0);
    header.writeUInt32BE(HEIGHT, 4);
    header[8] = 8;  // 8 bit mỗi kênh
    header[9] = 2;  // RGB
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk("IHDR", header),
        chunk("IDAT", zlib.deflateSync(Buffer.concat(rows))),
        chunk("IEND", Buffer.alloc(0))
    ]);
}

module.exports = { placeholderCover };
