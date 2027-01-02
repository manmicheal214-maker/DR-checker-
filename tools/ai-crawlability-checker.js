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

function signal(label, value, detail = "") {
  return `<article class="ai-signal"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(detail)}</small></article>`;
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
    const score = Number.isFinite(Number(data.score)) ? Math.min(100, Math.max(0, Number(data.score))) : 0;
    const scoreTone = score >= 80 ? "good" : score >= 50 ? "medium" : "low";
    summary.innerHTML =
      `<div class="ai-score-card ${scoreTone}">
        <div class="ai-score-ring" role="img" aria-label="Crawlability score ${score} out of 100" style="--score:${score}%">
          <div><strong>${score}</strong><span> / 100</span></div>
        </div>
        <div class="ai-score-copy"><span class="ai-score-label">CRAWLABILITY SCORE</span><strong>${esc(data.rating || "Report ready")}</strong><p>A snapshot of access and discovery signals for this URL.</p></div>
      </div>
      <div class="ai-quick-stats">
        <div class="ai-quick-stat"><span class="ai-stat-icon">01</span><div><small>ROBOTS.TXT</small><strong>${esc(data.robots_txt?.status === "found" ? "Found" : "Not found")}</strong></div></div>
        <div class="ai-quick-stat"><span class="ai-stat-icon">02</span><div><small>LLMS.TXT</small><strong>${esc(data.llms_txt?.status === "found" ? "Found" : data.llms_full_txt?.status === "found" ? "Full file found" : "Not found")}</strong></div></div>
        <div class="ai-quick-stat"><span class="ai-stat-icon">03</span><div><small>PAGE DIRECTIVES</small><strong>${esc(data.meta_robots === "not set" && data.x_robots_tag === "not set" ? "No restrictions" : "Review directives")}</strong></div></div>
      </div>`;

    findings.innerHTML = (data.findings || []).map((item) =>
      `<li class="ai-finding ${esc(item.severity)}"><span class="ai-finding-mark" aria-hidden="true">${item.severity === "pass" ? "✓" : "!"}</span><div><strong>${esc(item.title)}</strong><p>${esc(item.detail)}</p></div><span class="ai-severity">${esc(item.severity)}</span></li>`
    ).join("");

    bots.innerHTML = (data.ai_bots || []).map((bot) => {
      const status = String(bot.status || "unknown").toLowerCase();
      return `<article class="ai-bot-card ${esc(status)}"><div class="ai-bot-mark" aria-hidden="true">${esc(String(bot.provider || "?").slice(0, 1))}</div><div class="ai-bot-info"><strong>${esc(bot.bot)}</strong><small>${esc(bot.provider)}</small></div><span class="ai-bot-status"><i aria-hidden="true"></i>${esc(status)}</span></article>`;
    }).join("") || '<p class="ai-empty-state">No bot rules returned.</p>';

    const page = data.page_signals || {};
    signals.innerHTML =
      signal("Visible words", page.word_count ?? "N/A", "Approximate text count") +
      signal("Main / article", page.has_main_or_article ? "Present" : "Missing", "Primary content landmark") +
      signal("Structured data", page.has_json_ld ? "Present" : "Missing", "JSON-LD block") +
      signal("Canonical URL", page.canonical ? "Present" : "Missing", page.canonical || "No canonical found") +
      signal("Page title", page.title ? "Present" : "Missing", page.title || "No title found") +
      signal("Meta description", page.description ? "Present" : "Missing", page.description || "No description found");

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
