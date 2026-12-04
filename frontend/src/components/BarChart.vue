<script setup>
import { computed } from "vue";

// Biểu đồ cột SVG đơn giản: trục tung tự chia 5 mức, nhãn giá trị trên đầu cột.
const props = defineProps({
  items: { type: Array, required: true }, // [{ label, value, title? }]
  height: { type: Number, default: 260 },
  ariaLabel: { type: String, default: "Biểu đồ cột" }
});

const WIDTH = 720;
const PAD = { top: 28, right: 16, bottom: 36, left: 44 };

// Chia trục tung thành 5 khoảng với bước "đẹp" (1, 2, 5, 10, 20, 50...).
const tickStep = computed(() => {
  const max = Math.max(1, ...props.items.map(i => i.value));
  const raw = max / 5;
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const nice = [1, 2, 5, 10].find(m => m * magnitude >= raw) * magnitude;
  return Math.max(1, nice);
});
const maxValue = computed(() => tickStep.value * 5);
const ticks = computed(() => Array.from({ length: 6 }, (_, i) => i * tickStep.value));
const plotH = computed(() => props.height - PAD.top - PAD.bottom);
const plotW = WIDTH - PAD.left - PAD.right;
// Đổi giá trị thành tọa độ y trong SVG (gốc tọa độ ở góc trên nên cột cao có y nhỏ).
const y = value => PAD.top + plotH.value - (value / maxValue.value) * plotH.value;
const bars = computed(() => {
  const n = props.items.length || 1;
  const slot = plotW / n;
  const barW = Math.min(52, slot * 0.5);
  return props.items.map((item, i) => {
    const x = PAD.left + slot * i + (slot - barW) / 2;
    const top = y(item.value);
    return { ...item, x, top, barW, h: PAD.top + plotH.value - top, cx: x + barW / 2 };
  });
});
</script>

<template>
  <svg class="chart-svg" :viewBox="`0 0 ${WIDTH} ${height}`" role="img" :aria-label="ariaLabel">
    <g v-for="t in ticks" :key="t">
      <line class="grid-line" :x1="PAD.left" :x2="WIDTH - PAD.right" :y1="y(t)" :y2="y(t)" />
      <text class="axis-label" :x="PAD.left - 10" :y="y(t) + 4" text-anchor="end">{{ t }}</text>
    </g>
    <line :x1="PAD.left" :x2="PAD.left" :y1="PAD.top" :y2="PAD.top + plotH" class="axis-line" />
    <line :x1="PAD.left" :x2="WIDTH - PAD.right" :y1="PAD.top + plotH" :y2="PAD.top + plotH" class="axis-line" />
    <g v-for="b in bars" :key="b.label">
      <rect class="bar" :x="b.x" :y="b.top" :width="b.barW" :height="Math.max(b.h, 0)" rx="4">
        <title>{{ b.title || b.label }}: {{ b.value }}</title>
      </rect>
      <text class="bar-value" :x="b.cx" :y="b.top - 8" text-anchor="middle">{{ b.value }}</text>
      <text class="axis-label" :x="b.cx" :y="height - 12" text-anchor="middle">{{ b.label }}</text>
    </g>
  </svg>
</template>
