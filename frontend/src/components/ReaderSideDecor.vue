<template>
  <!-- Trang trí khoảng trống bên trái nội dung (chỉ hiện khi màn hình đủ rộng), đối xứng với lưới chấm
       và vệt chéo bên phải: vệt chéo góc trên, chồng sách vẽ nét ở giữa, lưới chấm góc dưới.
       Màu lấy từ biến --tv-* nên tự đổi theo chế độ sáng / tối. Chỉ để trang trí, không bắt chuột. -->
  <div class="side-decor" aria-hidden="true">
    <svg class="side-decor-top" viewBox="0 0 220 240" preserveAspectRatio="xMinYMin meet" focusable="false">
      <g stroke-linecap="round" fill="none">
        <path d="M-10 150 L110 30" stroke="var(--tv-chartreuse)" stroke-width="12" opacity=".75" />
        <path d="M-10 196 L80 106" stroke="var(--tv-primary)" stroke-width="5" opacity=".6" />
        <path d="M30 210 L90 150" stroke="var(--tv-purple)" stroke-width="4" opacity=".5" />
      </g>
      <path d="M150 54l4 11 11 4-11 4-4 11-4-11-11-4 11-4z" fill="var(--tv-purple)" opacity=".35" />
      <circle cx="176" cy="128" r="6" fill="none" stroke="var(--tv-primary)" stroke-width="2" opacity=".5" />
    </svg>

    <svg class="side-decor-mid" viewBox="0 0 200 260" preserveAspectRatio="xMidYMid meet" focusable="false">
      <g fill="none" stroke="var(--tv-purple)" stroke-width="2" stroke-linejoin="round" opacity=".38">
        <!-- Chồng 3 cuốn sách nằm nghiêng (hình chiếu xiên: mặt trên, mặt trước, gáy) -->
        <path d="M40 196h104l16-10H56z" />
        <path d="M40 196v18h104v-18M144 214l16-10v-18" />
        <path d="M52 170h96l14-9H66z" />
        <path d="M52 170v17h96v-17M148 187l14-9v-17" />
        <path d="M46 146h92l14-9H60z" />
        <path d="M46 146v16h92v-16M138 162l14-9v-17" />
        <path d="M60 205h70M64 178h66M58 154h62" stroke-dasharray="3 5" />
      </g>
      <!-- Cuốn sách mở phía trên chồng sách -->
      <g fill="none" stroke="var(--tv-primary)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".5">
        <path d="M58 96c14-7 28-7 40 2v34c-12-9-26-9-40-2zM98 98c12-9 26-9 40-2v34c-14-7-28-7-40 2" />
        <path d="M66 106c8-3 16-3 24 1M106 107c8-4 16-4 24-1M66 116c8-3 16-3 24 1M106 117c8-4 16-4 24-1" opacity=".7" />
      </g>
      <path d="M150 40l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="var(--tv-chartreuse)" opacity=".7" />
      <path d="M38 62l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="var(--tv-primary)" opacity=".45" />
    </svg>

    <div class="side-decor-dots"></div>
  </div>
</template>
