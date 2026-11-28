<script setup>
// Hình minh họa cuối sidebar: chồng sách 3D, bút chì, bảng "Đọc · Kết nối · Khám phá" và họa tiết chấm.
// Mỗi cuốn sách vẽ theo phép chiếu xiên: mặt bìa trên, mặt trước (gáy trang) và cạnh phải (gáy sách).
const DX = 20;  // độ lệch ngang của chiều sâu
const DY = -12; // độ lệch dọc của chiều sâu

const BOOKS = [
  { x: -18, y: 286, w: 196, t: 34, rot: 2, top: "#8b6cf5", front: "#6d4ce8", side: "#4c31b8" },
  { x: -4, y: 250, w: 182, t: 32, rot: -4, top: "#46e3d8", front: "#1fc4b8", side: "#11968d" },
  { x: -14, y: 214, w: 176, t: 30, rot: 5, top: "#b9a5ff", front: "#8b6cf5", side: "#5b3fd6", ribbon: "#f6c445" },
  { x: 6, y: 182, w: 150, t: 26, rot: -7, top: "#5eead4", front: "#22c9bd", side: "#0f8f87" }
];

const books = BOOKS.map(b => {
  const { x, y, w, t } = b;
  return {
    ...b,
    transform: `rotate(${b.rot} ${x + w / 2} ${y + t / 2})`,
    topFace: `${x},${y} ${x + w},${y} ${x + w + DX},${y + DY} ${x + DX},${y + DY}`,
    sideFace: `${x + w},${y} ${x + w + DX},${y + DY} ${x + w + DX},${y + DY + t} ${x + w},${y + t}`,
    pageLines: [0.38, 0.58, 0.78].map(k => y + t * k)
  };
});

// Họa tiết chấm nhỏ dần (halftone) ở góc dưới phải
const dots = [];
for (let row = 0; row < 7; row++) {
  for (let col = 0; col < 6; col++) {
    const r = 3.2 - (row + col) * 0.24;
    if (r > 0.6) dots.push({ cx: 214 + col * 9 + (row % 2) * 4.5, cy: 236 + row * 9, r });
  }
}
</script>

<template>
  <svg viewBox="0 0 264 330" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="art-sign" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ede9fe" />
        <stop offset="1" stop-color="#c4b5fd" />
      </linearGradient>
      <linearGradient id="art-glow" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7c5cfa" stop-opacity="0" />
        <stop offset="1" stop-color="#7c5cfa" stop-opacity=".35" />
      </linearGradient>
    </defs>

    <!-- Quầng sáng sau chồng sách -->
    <ellipse cx="110" cy="300" rx="150" ry="70" fill="url(#art-glow)" />

    <!-- Vệt màu và tia sáng -->
    <path d="M-12 96 L70 18 L84 30 L2 108 Z" fill="#1fd1c6" />
    <path d="M10 70 L66 18 L72 24 L16 76 Z" fill="#8fd12f" />
    <path d="M24 150 L70 104" stroke="#a78bfa" stroke-width="10" stroke-linecap="round" opacity=".75" />
    <g stroke-linecap="round" stroke-width="3">
      <path d="M96 52 L106 40" stroke="#1fd1c6" />
      <path d="M108 62 L122 56" stroke="#8fd12f" />
      <path d="M92 70 L96 82" stroke="#f472b6" />
      <path d="M18 196 L8 204" stroke="#8fd12f" />
    </g>
    <circle cx="222" cy="170" r="9" fill="#d9f99d" />
    <circle cx="90" cy="118" r="4" fill="#1fd1c6" />

    <!-- Bút chì -->
    <g transform="rotate(-48 70 150)">
      <rect x="30" y="144" width="78" height="13" rx="2" fill="#a78bfa" />
      <rect x="30" y="144" width="78" height="4" fill="#c4b5fd" />
      <rect x="22" y="144" width="10" height="13" rx="2" fill="#f9a8d4" />
      <rect x="31" y="144" width="4" height="13" fill="#e5e7eb" />
      <path d="M108 144 L124 150.5 L108 157 Z" fill="#fde68a" />
      <path d="M118 148 L124 150.5 L118 153 Z" fill="#1c1745" />
    </g>

    <!-- Bảng chữ có độ dày -->
    <g transform="rotate(-14 180 92)">
      <rect x="128" y="50" width="112" height="90" rx="10" fill="#7c5cfa" />
      <rect x="122" y="44" width="112" height="90" rx="10" fill="url(#art-sign)" />
      <text x="136" y="76" font-family="Be Vietnam Pro, sans-serif" font-weight="800" font-size="17" fill="#1c1745">ĐỌC</text>
      <text x="136" y="99" font-family="Be Vietnam Pro, sans-serif" font-weight="800" font-size="17" fill="#1c1745">KẾT NỐI</text>
      <text x="136" y="122" font-family="Be Vietnam Pro, sans-serif" font-weight="800" font-size="17" fill="#1c1745">KHÁM PHÁ</text>
      <rect x="208" y="36" width="10" height="16" rx="3" fill="#1fd1c6" />
    </g>

    <!-- Họa tiết chấm -->
    <g fill="#a78bfa" opacity=".55">
      <circle v-for="(d, i) in dots" :key="i" :cx="d.cx" :cy="d.cy" :r="d.r" />
    </g>

    <!-- Chồng sách 3D -->
    <g v-for="(b, i) in books" :key="i" :transform="b.transform">
      <polygon :points="b.sideFace" :fill="b.side" />
      <polygon :points="b.topFace" :fill="b.top" />
      <rect :x="b.x" :y="b.y" :width="b.w" :height="b.t" rx="3" :fill="b.front" />
      <rect :x="b.x + 14" :y="b.y + 5" :width="b.w - 18" :height="b.t - 10" rx="2" fill="#fbfaff" />
      <line v-for="(ly, j) in b.pageLines" :key="j" :x1="b.x + 18" :x2="b.x + b.w - 8" :y1="ly" :y2="ly" stroke="#d6d0f0" stroke-width="1.2" />
      <rect v-if="b.ribbon" :x="b.x + b.w - 40" :y="b.y - 4" width="12" :height="b.t + 18" :fill="b.ribbon" />
      <path v-if="b.ribbon" :d="`M${b.x + b.w - 40} ${b.y + b.t + 14} l6 -6 l6 6`" :fill="b.front" />
    </g>
  </svg>
</template>
