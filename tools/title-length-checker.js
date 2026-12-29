const titleInput = document.getElementById("titleInput");
const descriptionInput = document.getElementById("descriptionInput");
const titleMeter = document.getElementById("titleMeter");
const descriptionMeter = document.getElementById("descriptionMeter");
const canvas = document.createElement("canvas");
const context = canvas.getContext("2d");

const METRICS = {
  title: {
    label: "SEO Title",
    font: "400 20px Arial, sans-serif",
    optimalMax: 580,
    limit: 600,
  },
  description: {
    label: "Meta Description",
    font: "400 14px Arial, sans-serif",
    optimalMax: 900,
    limit: 920,
  },
};

const STATUS = {
  empty: {
    name: "empty",
    icon: "⚪",
    label: "No content",
    color: "#A7AFB8",
    background: "rgba(167, 175, 184, .08)",
  },
  optimal: {
    name: "optimal",
    icon: "🟢",
    label: "Optimal",
    color: "#34D399",
    background: "rgba(52, 211, 153, .08)",
  },
  approaching: {
    name: "approaching",
    icon: "🟡",
    label: "Approaching limit",
    color: "#FACC15",
    background: "rgba(250, 204, 21, .08)",
  },
  over: {
    name: "over",
    icon: "🔴",
    label: "Exceeds recommended limit",
    color: "#F87171",
    background: "rgba(248, 113, 113, .08)",
  },
};

function getStatus(text, width, metric) {
  if (!text.trim()) return STATUS.empty;
  if (width <= metric.optimalMax) return STATUS.optimal;
  if (width <= metric.limit) return STATUS.approaching;
  return STATUS.over;
}

function render(input, meter, metric) {
  const text = input.value;
  const renderedText = text.replace(/\s+/g, " ").trim();
  context.font = metric.font;
  const width = context.measureText(renderedText).width;
  const status = getStatus(renderedText, width, metric);
  const roundedWidth = Math.ceil(width);
  const remaining = Math.max(0, metric.limit - roundedWidth);
  const exceededBy = Math.max(0, roundedWidth - metric.limit);
  const overage = exceededBy
    ? `<span>Exceeds by: ${exceededBy} px</span>`
    : "";

  meter.className = `length-meter ${status.name}`;
  meter.style.cssText = [
    "display:flex",
    "flex-wrap:wrap",
    "align-items:baseline",
    "gap:6px 14px",
    "margin:8px 0 14px",
    "padding:10px 12px",
    `border:1px solid ${status.color}`,
    "border-radius:4px",
    `background:${status.background}`,
    `color:${status.color}`,
    "font-size:12px",
    "overflow-wrap:anywhere",
  ].join(";");
  meter.setAttribute(
    "aria-label",
    `${metric.label}: ${roundedWidth} of ${metric.limit} pixels. ${status.label}.`
  );
  meter.setAttribute("role", "status");
  meter.innerHTML =
    `<strong>${metric.label}: ${roundedWidth} / ${metric.limit} px</strong>` +
    `<span>${status.icon} Status: ${status.label}</span>` +
    `<span>Characters: ${[...text].length}</span>` +
    `<span>Remaining: ${remaining} px</span>` +
    overage;
}

function update() {
  render(titleInput, titleMeter, METRICS.title);
  render(descriptionInput, descriptionMeter, METRICS.description);
}

titleInput.addEventListener("input", update);
descriptionInput.addEventListener("input", update);
window.addEventListener("resize", update);
document.fonts?.ready.then(update);
document.fonts?.addEventListener("loadingdone", update);
update();
