const apiBase = "https://api.checkdr.net";
const input = document.getElementById("aiCrawlUrl");
const run = document.getElementById("aiCrawlRun");
const clear = document.getElementById("aiCrawlClear");
const loading = document.getElementById("aiCrawlLoading");
const errorPanel = document.getElementById("aiCrawlError");
const errorText = document.getElementById("aiCrawlErrorText");
const results = document.getElementById("aiCrawlResults");
const context = document.getElementById("aiCrawlContext");
const summary = document.getElementById("aiCrawlSummary");
const findings = document.getElementById("aiCrawlFindings");
const bots = document.getElementById("aiCrawlBots");
const signals = document.getElementById("aiCrawlSignals");

function esc(value) {
  return String(value ?? "").replace(/[&<>"]/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
  }[char]));
}

function metric(label, value, detail = "") {
  return `<div class="audit-metric"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(detail)}</small></div>`;
}

function reset() {
  errorPanel.classList.add("hidden");
  errorText.textContent = "";
  results.classList.add("hidden");
}

function showError(message) {
  errorText.textContent = message;
  errorPanel.classList.remove("hidden");
}

run.onclick = async () => {
  reset();
  const url = input.value.trim();
  if (!url) return showError("Enter a page URL.");
  loading.classList.remove("hidden");
  try {
    const response = await fetch(apiBase + "/check-ai-crawlability", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 429) throw new Error(data.error || "Hourly AI crawlability limit reached.");
    if (!response.ok || data.success === false) throw new Error(data.error || "The crawlability check failed.");

    context.textContent = `${data.final_url || data.url} · HTTP ${data.final_status || "unknown"}`;
    summary.innerHTML =
      metric("AI crawlability score", `${data.score}/100`, data.rating) +
      metric("robots.txt", data.robots_txt.status, data.robots_txt.status === "found" ? "Found" : "Not found") +
      metric("llms.txt", data.llms_txt.status, data.llms_full_txt.status === "found" ? "llms-full.txt also found" : "llms-full.txt not found") +
      metric("Meta robots", data.meta_robots, data.meta_robots === "not set" ? "No meta restriction" : "Directive present") +
      metric("X-Robots-Tag", data.x_robots_tag, data.x_robots_tag === "not set" ? "No header restriction" : "Directive present");

    findings.innerHTML = (data.findings || []).map((item) =>
      `<li><strong>${esc(item.severity.toUpperCase())}: ${esc(item.title)}</strong><br>${esc(item.detail)}</li>`
    ).join("");

    bots.innerHTML = (data.ai_bots || []).map((bot) =>
      `<tr><td>${esc(bot.bot)}</td><td>${esc(bot.provider)}</td><td>${esc(bot.status.toUpperCase())}</td></tr>`
    ).join("") || '<tr><td colspan="3">No bot rules returned.</td></tr>';

    const page = data.page_signals || {};
    signals.innerHTML =
      metric("Visible words", page.word_count ?? "N/A", "Approximate HTML text count") +
      metric("Main/article", page.has_main_or_article ? "Present" : "Missing", "Primary content landmark") +
      metric("JSON-LD", page.has_json_ld ? "Present" : "Missing", "Structured data block") +
      metric("Canonical", page.canonical ? "Present" : "Missing", page.canonical || "No canonical found") +
      metric("Title", page.title ? "Present" : "Missing", page.title || "No title found") +
      metric("Meta description", page.description ? "Present" : "Missing", page.description || "No description found");

    results.classList.remove("hidden");
  } catch (error) {
    showError(error.message || "The crawlability check failed.");
  } finally {
    loading.classList.add("hidden");
  }
};

clear.onclick = () => {
  input.value = "";
  reset();
};
