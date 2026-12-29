import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, root), "utf8");

class Element {
  constructor() {
    this.value = "";
    this.style = {};
    this.listeners = {};
    this.attributes = new Set();
    this.children = [];
    this.hidden = false;
    this.classList = {
      add: (name) => this.attributes.add(name),
      remove: (name) => this.attributes.delete(name),
      toggle: (name, force) => {
        if (force ?? !this.attributes.has(name)) this.attributes.add(name);
        else this.attributes.delete(name);
      },
    };
  }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  async click(event = {}) { return this.listeners.click?.(event); }
  appendChild(child) { this.children.push(child); return child; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  toggleAttribute(name) { this.attributes.add(name); }
  setAttribute(name, value) { this.attributes.add(name); this[name] = String(value); }
  getAttribute(name) { return this.attributes.has(name) ? this[name] : null; }
  removeAttribute(name) { this.attributes.delete(name); }
  remove() {}
  focus() {}
  scrollIntoView() {}
}

function runBulkChecker(fetchImpl = async () => new Response(JSON.stringify({
  success: true,
  results: [{ domain: "failed.example", domain_rating: null, status: "failed" }],
}))) {
  const elements = new Map();
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    },
    createElement() { return new Element(); },
    createDocumentFragment() { return new Element(); },
    querySelectorAll() { return []; },
  };
  const context = vm.createContext({
    document,
    window: { matchMedia: () => ({ matches: true }) },
    fetch: fetchImpl,
    AbortController,
    Response,
    Blob,
    URL,
    Date,
    console,
    setTimeout,
    clearTimeout,
  });
  vm.runInContext(read("script.js"), context);
  return { elements, context };
}

test("example domains are inserted as separate lines", async () => {
  const { elements } = runBulkChecker();
  await elements.get("exampleButton").click();
  assert.deepEqual(elements.get("domainInput").value.split("\n"), [
    "wikipedia.org", "github.com", "nytimes.com", "shopify.com", "moz.com",
  ]);
});

test("retry failed domains inserts one domain per line", async () => {
  const { elements } = runBulkChecker();
  elements.get("domainInput").value = "failed.example";
  await elements.get("checkButton").click();

  const retry = elements.get("retryFailedButton").click();
  assert.equal(elements.get("domainInput").value, "failed.example");
  await retry;
});

test("DR CSV cells neutralize spreadsheet formulas", () => {
  const { context } = runBulkChecker();
  assert.equal(context.escapeCsv("=1+1"), "'=1+1");
  assert.equal(context.escapeCsv(" \t@SUM(A1)"), "' \t@SUM(A1)");
  assert.equal(context.escapeCsv("=1,2"), "\"'=1,2\"");
  assert.equal(context.escapeCsv(" safe.example"), " safe.example");
});

function runTitleChecker(widths = new Map()) {
  const ids = [
    "titleInput", "descriptionInput", "targetKeyword", "titleMeter",
    "descriptionMeter", "titleRecommendations", "descriptionRecommendations",
    "comparisonTitles", "comparisonDescriptions", "previewTitleDesktop",
    "previewDescriptionDesktop", "previewTitleMobile", "previewDescriptionMobile",
    "previewNote", "desktopTab", "mobileTab", "desktopPreview", "mobilePreview",
  ];
  const elements = new Map(ids.map((id) => [id, new Element()]));
  elements.get("desktopTab").setAttribute("aria-selected", "true");
  elements.get("mobileTab").setAttribute("aria-selected", "false");
  elements.get("desktopPreview").hidden = false;
  elements.get("mobilePreview").hidden = true;
  const measured = [];
  const listeners = {};
  const canvasContext = {
    font: "",
    measureText(text) {
      const override = widths.get(`${this.font}|${text}`);
      const characterWidths = { W: 16, i: 4, M: 18, " ": 5, "☃": 12, "&": 10 };
      const width = override ?? [...text].reduce((sum, character) => sum + (characterWidths[character] ?? 8), 0);
      measured.push({ font: this.font, text, width });
      return { width };
    },
  };
  const document = {
    getElementById: (id) => elements.get(id),
    createElement: () => ({ getContext: () => canvasContext }),
    createTextNode: (text) => Object.assign(new Element(), { textContent: text }),
  };
  const window = { addEventListener: (name, listener) => { listeners[name] = listener; } };
  vm.runInNewContext(read("tools/title-length-checker.js"), { document, window, Intl });
  return { elements, measured, listeners };
}

function textRecommendations(element) {
  return element.children.map((item) => item.textContent).join(" ");
}

test("title and description character ranges, short warnings, and empty states are validated", () => {
  const { elements } = runTitleChecker();
  const title = elements.get("titleInput");
  const description = elements.get("descriptionInput");
  const titleMeter = elements.get("titleMeter");
  const descriptionMeter = elements.get("descriptionMeter");
  const update = () => title.listeners.input();

  assert.match(textRecommendations(elements.get("titleRecommendations")), /Add a unique/);
  assert.match(textRecommendations(elements.get("descriptionRecommendations")), /Add a unique/);

  for (const [count, status] of [
    [29, "red"], [39, "red"], [40, "yellow"], [49, "yellow"],
    [50, "green"], [60, "green"], [61, "yellow"], [70, "yellow"], [71, "red"],
  ]) {
    title.value = "x".repeat(count);
    update();
    assert.match(titleMeter.innerHTML, new RegExp(`Characters: ${status}`, "i"), `title length ${count}`);
  }
  title.value = "x".repeat(29);
  update();
  assert.match(textRecommendations(elements.get("titleRecommendations")), /Very short/);

  for (const [count, status] of [
    [69, "red"], [70, "red"], [119, "red"], [120, "yellow"], [139, "yellow"],
    [140, "green"], [160, "green"], [161, "yellow"], [170, "yellow"], [171, "red"],
  ]) {
    description.value = "x".repeat(count);
    update();
    assert.match(descriptionMeter.innerHTML, new RegExp(`Characters: ${status}`, "i"), `description length ${count}`);
  }
  description.value = "x".repeat(69);
  update();
  assert.match(textRecommendations(elements.get("descriptionRecommendations")), /Very short/);
  title.value = "x".repeat(71);
  update();
  assert.match(textRecommendations(elements.get("titleRecommendations")), /Trim the text/);
  description.value = "x".repeat(171);
  update();
  assert.match(textRecommendations(elements.get("descriptionRecommendations")), /Trim the text/);
  title.value = "👨‍👩‍👧‍👦";
  update();
  assert.match(titleMeter.innerHTML, /SEO title: 1 character</);
});

test("desktop and mobile pixel checks use separate fonts and threshold bands", () => {
  const widths = new Map([
    ["400 20px Arial, sans-serif|t550", 550],
    ["400 18px Arial, sans-serif|t550", 350],
    ["400 20px Arial, sans-serif|t551", 551],
    ["400 18px Arial, sans-serif|t551", 351],
    ["400 20px Arial, sans-serif|t600", 600],
    ["400 18px Arial, sans-serif|t600", 400],
    ["400 20px Arial, sans-serif|t601", 601],
    ["400 18px Arial, sans-serif|t601", 401],
    ["400 20px Arial, sans-serif|t550.1", 550.1],
    ["400 18px Arial, sans-serif|t550.1", 350.1],
    ["400 20px Arial, sans-serif|t600.1", 600.1],
    ["400 18px Arial, sans-serif|t600.1", 400.1],
    ["400 14px Arial, sans-serif|d850", 850],
    ["400 14px Arial, sans-serif|d600", 600],
    ["400 14px Arial, sans-serif|d851", 851],
    ["400 14px Arial, sans-serif|d601", 601],
    ["400 14px Arial, sans-serif|d920", 920],
    ["400 14px Arial, sans-serif|d700", 700],
    ["400 14px Arial, sans-serif|d921", 921],
    ["400 14px Arial, sans-serif|d701", 701],
    ["400 14px Arial, sans-serif|m600", 600],
    ["400 14px Arial, sans-serif|m601", 601],
    ["400 14px Arial, sans-serif|m700", 700],
    ["400 14px Arial, sans-serif|m701", 701],
    ["400 14px Arial, sans-serif|d850.1", 850.1],
    ["400 14px Arial, sans-serif|m600.1", 600.1],
    ["400 14px Arial, sans-serif|m700.1", 700.1],
  ]);
  const { elements, measured, listeners } = runTitleChecker(widths);
  const title = elements.get("titleInput");
  const description = elements.get("descriptionInput");

  for (const [text, desktopWidth, mobileWidth, desktopStatus, mobileStatus] of [
    ["t550", 550, 350, "green", "green"],
    ["t551", 551, 351, "yellow", "yellow"],
    ["t600", 600, 400, "yellow", "yellow"],
    ["t601", 601, 401, "red", "red"],
  ]) {
    title.value = text;
    title.listeners.input();
    assert.ok(elements.get("titleMeter").innerHTML.includes(`Desktop: ${desktopWidth} px — ${desktopStatus[0].toUpperCase()}${desktopStatus.slice(1)}`));
    assert.ok(elements.get("titleMeter").innerHTML.includes(`Mobile: ${mobileWidth} px — ${mobileStatus[0].toUpperCase()}${mobileStatus.slice(1)}`));
  }
  for (const [text, desktopStatus, mobileStatus] of [
    ["t550.1", "yellow", "yellow"], ["t600.1", "red", "red"],
  ]) {
    title.value = text;
    title.listeners.input();
    assert.match(elements.get("titleMeter").innerHTML, new RegExp(`Desktop: \\d+ px — ${desktopStatus}`, "i"));
    assert.match(elements.get("titleMeter").innerHTML, new RegExp(`Mobile: \\d+ px — ${mobileStatus}`, "i"));
  }
  for (const [text, desktopStatus, mobileStatus] of [
    ["d850", "green", "red"], ["d850.1", "yellow", "red"], ["d851", "yellow", "red"],
    ["d920", "yellow", "red"], ["d921", "red", "red"],
  ]) {
    description.value = text;
    description.listeners.input();
    assert.match(elements.get("descriptionMeter").innerHTML, new RegExp(`Desktop: \\d+ px — ${desktopStatus}`, "i"));
    assert.match(elements.get("descriptionMeter").innerHTML, new RegExp(`Mobile: \\d+ px — ${mobileStatus}`, "i"));
  }
  for (const [text, status] of [
    ["m600", "green"], ["m601", "yellow"], ["m700", "yellow"], ["m701", "red"],
    ["m600.1", "yellow"], ["m700.1", "red"],
  ]) {
    description.value = text;
    description.listeners.input();
    assert.match(elements.get("descriptionMeter").innerHTML, new RegExp(`Mobile: ${Math.ceil(Number(text.slice(1)))} px — ${status}`, "i"));
  }
  title.value = "t550.1";
  title.listeners.input();
  assert.match(elements.get("titleMeter").innerHTML, /Remaining: 49 px/);
  title.value = "t600.1";
  title.listeners.input();
  assert.match(elements.get("titleMeter").innerHTML, /Exceeds by: 1 px/);
  description.value = "m700.1";
  description.listeners.input();
  assert.match(elements.get("descriptionMeter").innerHTML, /Exceeds by: 1 px/);
  assert.ok(measured.some((entry) => entry.font === "400 20px Arial, sans-serif"));
  assert.ok(measured.some((entry) => entry.font === "400 18px Arial, sans-serif"));
  assert.equal(typeof listeners.resize, "function");
  title.value = "W";
  title.listeners.input();
  const wideW = measured.find((entry) => entry.font === "400 20px Arial, sans-serif" && entry.text === "W");
  title.value = "i";
  title.listeners.input();
  const narrowI = measured.find((entry) => entry.font === "400 20px Arial, sans-serif" && entry.text === "i");
  assert.ok(wideW.width > narrowI.width);
  title.value = "W iM ☃ &";
  title.listeners.input();
  assert.ok(measured.some((entry) => entry.text === "W iM ☃ &"));
});

test("metadata quality checks flag duplicates, missing target phrases, and repeated wording", () => {
  const { elements } = runTitleChecker();
  elements.get("titleInput").value = "mugs mugs mugs";
  elements.get("targetKeyword").value = "mugs";
  elements.get("comparisonTitles").value = " MUGS  MUGS MUGS \nOther page title";
  elements.get("descriptionInput").value = "A description about handmade pottery.";
  elements.get("comparisonDescriptions").value = "Repeated description\nRepeated description";
  elements.get("titleInput").listeners.input();

  const titleFindings = textRecommendations(elements.get("titleRecommendations"));
  const descriptionFindings = textRecommendations(elements.get("descriptionRecommendations"));
  assert.match(titleFindings, /Very short/);
  assert.match(titleFindings, /Duplicate metadata/);
  assert.match(titleFindings, /repeated wording/i);
  assert.match(titleFindings, /appears multiple times/);
  assert.match(descriptionFindings, /target phrase is absent/);
  assert.match(descriptionFindings, /Duplicate metadata/);
  assert.match(elements.get("previewNote").textContent, /simulated/);
});

test("desktop and mobile preview tabs truncate independently and stay accessible", () => {
  const { elements } = runTitleChecker();
  const text = "W".repeat(60);
  elements.get("titleInput").value = text;
  elements.get("descriptionInput").value = "M ".repeat(100);
  elements.get("titleInput").listeners.input();

  const desktopTitle = elements.get("previewTitleDesktop").textContent;
  assert.match(desktopTitle, /…$/);
  const desktopDescription = elements.get("previewDescriptionDesktop").textContent;
  assert.match(desktopDescription, /…$/);
  assert.equal(elements.get("desktopPreview").hidden, false);
  assert.equal(elements.get("mobilePreview").hidden, true);

  elements.get("mobileTab").click();
  const mobileTitle = elements.get("previewTitleMobile").textContent;
  const mobileDescription = elements.get("previewDescriptionMobile").textContent;
  assert.match(mobileTitle, /…$/);
  assert.match(mobileDescription, /…$/);
  assert.ok(mobileTitle.length < desktopTitle.length);
  assert.ok(mobileDescription.length < desktopDescription.length);
  assert.equal(elements.get("desktopPreview").hidden, true);
  assert.equal(elements.get("mobilePreview").hidden, false);
  assert.equal(elements.get("mobileTab").getAttribute("aria-selected"), "true");

  let prevented = false;
  elements.get("mobileTab").listeners.keydown({ key: "ArrowLeft", preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(elements.get("desktopTab").getAttribute("aria-selected"), "true");
});

test("schema generator repeated controls receive unique IDs", () => {
  const elements = new Map();
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    },
    createElement() {
      const row = new Element();
      row.querySelector = () => ({});
      return row;
    },
    querySelectorAll() { return []; },
  };
  document.getElementById("schemaType").value = "Article";
  const context = vm.createContext({ document });
  vm.runInContext(read("tools/schema-generator.js"), context);

  const containers = {
    addFaq: "faqItems", addStep: "howtoSteps",
    addHours: "hoursItems", addCrumb: "crumbItems",
  };
  for (const addRows of ["addFaq", "addStep", "addHours", "addCrumb"]) {
    const container = document.getElementById(containers[addRows]);
    const before = container.children.length;
    context[addRows]();
    context[addRows]();
    const rows = container.children.slice(before);
    const ids = rows.flatMap((row) => [...row.innerHTML.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
    assert.equal(new Set(ids).size, ids.length);
  }
});
