const titleInput = document.getElementById("titleInput");
const descriptionInput = document.getElementById("descriptionInput");
const keywordInput = document.getElementById("targetKeyword");
const titleMeter = document.getElementById("titleMeter");
const descriptionMeter = document.getElementById("descriptionMeter");
const titleRecommendations = document.getElementById("titleRecommendations");
const descriptionRecommendations = document.getElementById("descriptionRecommendations");
const titleComparisons = document.getElementById("comparisonTitles");
const descriptionComparisons = document.getElementById("comparisonDescriptions");
const titlePreview = {
  desktop: document.getElementById("previewTitleDesktop"),
  mobile: document.getElementById("previewTitleMobile"),
};
const descriptionPreview = {
  desktop: document.getElementById("previewDescriptionDesktop"),
  mobile: document.getElementById("previewDescriptionMobile"),
};
const previewNote = document.getElementById("previewNote");
const desktopTab = document.getElementById("desktopTab");
const mobileTab = document.getElementById("mobileTab");
const desktopPanel = document.getElementById("desktopPreview");
const mobilePanel = document.getElementById("mobilePreview");
const canvas = document.createElement("canvas");
const context = canvas.getContext("2d");

const METADATA = {
  title: {
    label: "SEO title",
    input: titleInput,
    meter: titleMeter,
    recommendations: titleRecommendations,
    characterRange: [50, 60],
    characterYellowBelow: 10,
    shortWarning: 30,
    comparisonInput: titleComparisons,
    desktop: { font: "400 20px Arial, sans-serif", optimalMax: 550, limit: 600 },
    mobile: { font: "400 18px Arial, sans-serif", optimalMax: 350, limit: 400 },
  },
  description: {
    label: "Meta description",
    input: descriptionInput,
    meter: descriptionMeter,
    recommendations: descriptionRecommendations,
    characterRange: [140, 160],
    characterYellowBelow: 20,
    shortWarning: 70,
    comparisonInput: descriptionComparisons,
    desktop: { font: "400 14px Arial, sans-serif", optimalMax: 850, limit: 920 },
    mobile: { font: "400 14px Arial, sans-serif", optimalMax: 600, limit: 700 },
  },
};

const STATUS = {
  green: { label: "Green — within target", icon: "🟢", className: "green" },
  yellow: { label: "Yellow — approaching target", icon: "🟡", className: "yellow" },
  red: { label: "Red — outside target", icon: "🔴", className: "red" },
};

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "how",
  "in", "is", "it", "of", "on", "or", "the", "to", "with",
]);

function pixelStatus(width, range) {
  if (width <= range.optimalMax) return STATUS.green;
  if (width <= range.limit) return STATUS.yellow;
  return STATUS.red;
}

function pixelAllowance(width, range) {
  const rounded = Math.ceil(width);
  const remaining = Math.max(0, range.limit - rounded);
  const exceeded = Math.max(0, rounded - range.limit);
  return exceeded ? `Exceeds by: ${exceeded} px` : `Remaining: ${remaining} px`;
}

function characterStatus(count, config) {
  const [minimum, maximum] = config.characterRange;
  if (count >= minimum && count <= maximum) return STATUS.green;
  if ((count >= minimum - config.characterYellowBelow && count < minimum) ||
      (count > maximum && count <= maximum + 10)) return STATUS.yellow;
  return STATUS.red;
}

function measure(text, font) {
  context.font = font;
  return context.measureText(text).width;
}

function getCharacterCount(text) {
  if (typeof Intl.Segmenter === "function") {
    return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].length;
  }
  return [...text].length;
}

function getNormalized(text) {
  return text.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function getComparisons(config) {
  return config.comparisonInput.value
    .split(/\r?\n/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function duplicateFound(text, others) {
  const normalized = getNormalized(text);
  if (!normalized) return false;
  const normalizedOthers = others.map(getNormalized).filter(Boolean);
  return normalizedOthers.some((other, index) =>
    other === normalized || normalizedOthers.indexOf(other) !== index
  );
}

function repeatedWords(text) {
  const words = text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const counts = new Map();
  for (const word of words) {
    if (word.length < 3 || STOP_WORDS.has(word)) continue;
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  return [...counts].filter(([, count]) => count > 1).map(([word]) => word);
}

function keywordOccurrences(text, keyword) {
  const normalizedKeyword = getNormalized(keyword);
  if (!normalizedKeyword) return 0;
  const escaped = normalizedKeyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = text.toLocaleLowerCase().match(
    new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, "gu")
  );
  return matches ? matches.length : 0;
}

function getRecommendations(config, text, count, widths) {
  const recommendations = [];
  const [minimum, maximum] = config.characterRange;

  if (!text.trim()) {
    recommendations.push(`Add a unique, descriptive ${config.label.toLowerCase()}.`);
    return recommendations;
  }
  if (count < config.shortWarning) {
    recommendations.push(`Very short: add useful context; aim for at least ${minimum} characters.`);
  } else if (count < minimum) {
    recommendations.push(`Consider adding detail to reach the ${minimum}–${maximum} character guidance range.`);
  } else if (count > maximum + 10) {
    recommendations.push(`Trim the text toward the ${minimum}–${maximum} character guidance range.`);
  } else if (count > maximum) {
    recommendations.push(`Slightly shorten the text toward ${maximum} characters.`);
  }

  const duplicate = duplicateFound(text, getComparisons(config));
  if (duplicate) recommendations.push("Duplicate metadata exists in the comparison list; make each page’s metadata unique.");

  const repeated = repeatedWords(text);
  if (repeated.length) {
    recommendations.push(`Review repeated wording: ${repeated.join(", ")}.`);
  }

  const keyword = keywordInput.value.trim();
  const occurrences = keywordOccurrences(text, keyword);
  if (keyword && !occurrences) {
    recommendations.push("The optional target phrase is absent; review topic relevance manually.");
  } else if (keyword && occurrences >= 3) {
    recommendations.push("The target phrase appears multiple times; review for unnatural repetition.");
  }

  if (widths.desktop > config.desktop.limit) {
    recommendations.push(`Desktop width exceeds the ${config.desktop.limit}px simulation target; consider concise wording.`);
  }
  if (widths.mobile > config.mobile.limit) {
    recommendations.push(`Mobile width exceeds the ${config.mobile.limit}px simulation target; consider concise wording.`);
  }

  if (!recommendations.length) {
    recommendations.push("No length or repetition concerns detected. Review uniqueness and relevance in context.");
  }
  return recommendations;
}

function renderIndicator(config, widths) {
  const text = config.input.value;
  const count = getCharacterCount(text);
  const [minimum, maximum] = config.characterRange;
  const chars = characterStatus(count, config);
  const desktop = pixelStatus(widths.desktop, config.desktop);
  const mobile = pixelStatus(widths.mobile, config.mobile);

  config.meter.className = `seo-meter${!text.trim() ? " empty" : ""}`;
  config.meter.innerHTML = [
    `<strong>${config.label}: ${count} character${count === 1 ? "" : "s"}</strong>`,
    `<span class="seo-status ${chars.className}">${chars.icon} Characters: ${chars.label}</span>`,
    `<span>Recommended characters: ${minimum}–${maximum}</span>`,
    `<span class="seo-status ${desktop.className}">${desktop.icon} Desktop: ${Math.ceil(widths.desktop)} px — ${desktop.label} (limit ${config.desktop.limit} px; ${pixelAllowance(widths.desktop, config.desktop)})</span>`,
    `<span class="seo-status ${mobile.className}">${mobile.icon} Mobile: ${Math.ceil(widths.mobile)} px — ${mobile.label} (limit ${config.mobile.limit} px; ${pixelAllowance(widths.mobile, config.mobile)})</span>`,
  ].join("");
  config.meter.setAttribute(
    "aria-label",
    `${config.label}: ${count} characters; desktop ${Math.ceil(widths.desktop)} pixels, ${desktop.label}; mobile ${Math.ceil(widths.mobile)} pixels, ${mobile.label}.`
  );

  const recommendations = getRecommendations(config, text, count, widths);
  config.recommendations.replaceChildren();
  for (const recommendation of recommendations) {
    const item = document.createElement("li");
    item.textContent = recommendation;
    config.recommendations.appendChild(item);
  }
}

function truncateToWidth(text, maxWidth, font) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (measure(normalized, font) <= maxWidth) return { text: normalized, truncated: false };

  const characters = [...normalized];
  let low = 0;
  let high = characters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measure(characters.slice(0, middle).join("") + "…", font) <= maxWidth) low = middle;
    else high = middle - 1;
  }

  let prefix = characters.slice(0, low).join("").trimEnd();
  const wordEnd = prefix.lastIndexOf(" ");
  if (wordEnd > Math.floor(prefix.length * 0.6)) prefix = prefix.slice(0, wordEnd);
  return { text: `${prefix}…`, truncated: true };
}

function getActivePreview() {
  return mobileTab.getAttribute("aria-selected") === "true" ? "mobile" : "desktop";
}

function updatePreview() {
  const device = getActivePreview();
  const title = truncateToWidth(titleInput.value, METADATA.title[device].limit, METADATA.title[device].font);
  const description = truncateToWidth(
    descriptionInput.value,
    METADATA.description[device].limit,
    METADATA.description[device].font
  );

  titlePreview[device].textContent = title.text || "Your page title";
  descriptionPreview[device].textContent = description.text || "Your page description will appear here.";
  titlePreview[device].title = title.truncated ? titleInput.value : "";
  descriptionPreview[device].title = description.truncated ? descriptionInput.value : "";

  const truncatedFields = [
    title.truncated && "title",
    description.truncated && "description",
  ].filter(Boolean);
  previewNote.textContent = truncatedFields.length
    ? `Potential truncation in this ${device} simulation: ${truncatedFields.join(" and ")}.`
    : `No truncation at the simulated ${device} display widths.`;
}

function selectPreview(device) {
  const isMobile = device === "mobile";
  desktopTab.setAttribute("aria-selected", String(!isMobile));
  mobileTab.setAttribute("aria-selected", String(isMobile));
  desktopTab.tabIndex = isMobile ? -1 : 0;
  mobileTab.tabIndex = isMobile ? 0 : -1;
  desktopPanel.hidden = isMobile;
  mobilePanel.hidden = !isMobile;
  updatePreview();
}

function update() {
  const widths = {
    title: {
      desktop: measure(titleInput.value.replace(/\s+/g, " ").trim(), METADATA.title.desktop.font),
      mobile: measure(titleInput.value.replace(/\s+/g, " ").trim(), METADATA.title.mobile.font),
    },
    description: {
      desktop: measure(descriptionInput.value.replace(/\s+/g, " ").trim(), METADATA.description.desktop.font),
      mobile: measure(descriptionInput.value.replace(/\s+/g, " ").trim(), METADATA.description.mobile.font),
    },
  };

  renderIndicator(METADATA.title, widths.title);
  renderIndicator(METADATA.description, widths.description);
  updatePreview();
}

titleInput.addEventListener("input", update);
descriptionInput.addEventListener("input", update);
keywordInput.addEventListener("input", update);
titleComparisons.addEventListener("input", update);
descriptionComparisons.addEventListener("input", update);
desktopTab.addEventListener("click", () => selectPreview("desktop"));
mobileTab.addEventListener("click", () => selectPreview("mobile"));
window.addEventListener("resize", update);
for (const [tab, device] of [[desktopTab, "desktop"], [mobileTab, "mobile"]]) {
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextDevice = device === "desktop" ? "mobile" : "desktop";
    selectPreview(nextDevice);
    (nextDevice === "desktop" ? desktopTab : mobileTab).focus();
  });
}
document.fonts?.ready.then(update);
document.fonts?.addEventListener("loadingdone", update);
update();
