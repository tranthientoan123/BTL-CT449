<script setup>
import { computed } from "vue";

// Biểu đồ cột ghép SVG: mỗi nhóm (vd. một tháng) có một cột cho mỗi chuỗi số liệu (vd. lượt mượn, lượt trả).
// Chú thích nằm phía trên; nhãn số trên đầu mỗi cột (bỏ qua cột bằng 0) để không phải đọc giá trị qua màu.
const props = defineProps({
  // [{ key, label, tone }] — tone là tên lớp màu: "cyan" hoặc "purple"
  series: { type: Array, required: true },
  // [{ label, title?, values: { [key]: number } }]
  items: { type: Array, required: true },
  height: { type: Number, default: 280 },
  ariaLabel: { type: String, default: "Biểu đồ cột ghép" }
});

const WIDTH = 720;
const PAD = { top: 28, right: 16, bottom: 36, left: 44 };
const GAP = 2; // khoảng hở giữa hai cột cạnh nhau trong một nhóm

// Bước chia trục tung "đẹp" (1, 2, 5, 10...) sao cho 5 vạch phủ hết giá trị lớn nhất.
const tickStep = computed(() => {
  const max = Math.max(1, ...props.items.flatMap(i => props.series.map(s => i.values[s.key] || 0)));
  const raw = max / 5;
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  return Math.max(1, [1, 2, 5, 10].find(m => m * magnitude >= raw) * magnitude);
});
const maxValue = computed(() => tickStep.value * 5);
const ticks = computed(() => Array.from({ length: 6 }, (_, i) => i * tickStep.value));
const plotH = computed(() => props.height - PAD.top - PAD.bottom);
const plotW = WIDTH - PAD.left - PAD.right;
const baseY = computed(() => PAD.top + plotH.value);
// Đổi giá trị thành tọa độ y (gốc tọa độ SVG ở góc trên).
const y = value => baseY.value - (value / maxValue.value) * plotH.value;

// Vị trí từng nhóm và từng cột trong nhóm.
const groups = computed(() => {
  const slot = plotW / (props.items.length || 1);
  const barW = Math.min(34, (slot * 0.7 - GAP * (props.series.length - 1)) / props.series.length);
  const groupW = barW * props.series.length + GAP * (props.series.length - 1);
  return props.items.map((item, i) => {
    const start = PAD.left + slot * i + (slot - groupW) / 2;
    return {
      ...item,
      cx: PAD.left + slot * i + slot / 2,
      bars: props.series.map((s, j) => {
        const value = item.values[s.key] || 0;
        const x = start + j * (barW + GAP);
        return { key: s.key, label: s.label, tone: s.tone, value, x, w: barW, top: y(value), cx: x + barW / 2 };
      })
    };
  });
});
</script>

<template>
  <div>
    <div class="chart-legend" aria-hidden="true">
      <span v-for="s in series" :key="s.key" class="legend-item"><span class="legend-swatch" :class="`swatch-${s.tone}`"></span>{{ s.label }}</span>
    </div>
    <div class="chart-scroll">
      <svg class="chart-svg" :viewBox="`0 0 ${WIDTH} ${height}`" role="img" :aria-label="ariaLabel">
        <g v-for="t in ticks" :key="t">
          <line class="grid-line" :x1="PAD.left" :x2="WIDTH - PAD.right" :y1="y(t)" :y2="y(t)" />
          <text class="axis-label" :x="PAD.left - 10" :y="y(t) + 4" text-anchor="end">{{ t }}</text>
        </g>
        <line :x1="PAD.left" :x2="WIDTH - PAD.right" :y1="baseY" :y2="baseY" class="axis-line" />
        <g v-for="g in groups" :key="g.label">
          <g v-for="b in g.bars" :key="b.key">
            <rect class="bar" :class="`bar-${b.tone}`" :x="b.x" :y="b.top" :width="b.w" :height="Math.max(baseY - b.top, 0)" rx="4">
              <title>{{ g.title || g.label }} – {{ b.label }}: {{ b.value }}</title>
            </rect>
            <text v-if="b.value" class="bar-value bar-value-sm" :x="b.cx" :y="b.top - 6" text-anchor="middle">{{ b.value }}</text>
          </g>
          <text class="axis-label" :x="g.cx" :y="height - 12" text-anchor="middle">{{ g.label }}</text>
        </g>
      </svg>
    </div>
    <!-- Bảng số liệu cho trình đọc màn hình (biểu đồ SVG chỉ có mô tả tổng quát). -->
    <table class="visually-hidden">
      <caption>{{ ariaLabel }}</caption>
      <thead><tr><th scope="col">Nhóm</th><th v-for="s in series" :key="s.key" scope="col">{{ s.label }}</th></tr></thead>
      <tbody>
        <tr v-for="g in items" :key="g.label"><th scope="row">{{ g.title || g.label }}</th><td v-for="s in series" :key="s.key">{{ g.values[s.key] || 0 }}</td></tr>
      </tbody>
    </table>
  </div>
</template>
