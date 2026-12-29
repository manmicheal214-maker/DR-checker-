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
    this.classList = {
      add() {},
      remove() {},
      toggle() {},
    };
  }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  async click(event = {}) { return this.listeners.click?.(event); }
  appendChild(child) { this.children.push(child); return child; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  toggleAttribute(name) { this.attributes.add(name); }
  setAttribute(name, value) { this.attributes.add(name); this[name] = value; }
  removeAttribute(name) { this.attributes.delete(name); }
  remove() {}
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

test("title and description indicators measure text and apply their pixel thresholds", () => {
  const elements = new Map([
    ["titleInput", new Element()],
    ["descriptionInput", new Element()],
    ["titleMeter", new Element()],
    ["descriptionMeter", new Element()],
  ]);
  const measured = [];
  const widths = new Map([
    ["t580", 580], ["t581", 581], ["t600", 600], ["t601", 601],
    ["d900", 900], ["d901", 901], ["d920", 920], ["d921", 921],
    ["t580.1", 580.1], ["t600.1", 600.1],
    ["d900.1", 900.1], ["d920.1", 920.1],
  ]);
  const fontWidths = { W: 16, i: 4, M: 18, " ": 5, "☃": 12, "&": 10 };
  const listeners = {};
  const canvasContext = {
    font: "",
    measureText(text) {
      measured.push({ font: this.font, text });
      const width = widths.get(text) ?? [...text].reduce((sum, char) => sum + (fontWidths[char] ?? 8), 0);
      return { width };
    },
  };
  const document = {
    getElementById: (id) => elements.get(id),
    createElement: () => ({ getContext: () => canvasContext }),
  };
  const window = { addEventListener: (name, listener) => { listeners[name] = listener; } };
  vm.runInNewContext(read("tools/title-length-checker.js"), { document, window });

  const update = (title, description) => {
    elements.get("titleInput").value = title;
    elements.get("descriptionInput").value = description;
    elements.get("titleInput").listeners.input();
  };
  const titleMeter = elements.get("titleMeter");
  const descriptionMeter = elements.get("descriptionMeter");

  assert.match(titleMeter.innerHTML, /Status: No content/);
  assert.match(descriptionMeter.innerHTML, /Status: No content/);
  for (const [text, status] of [
    ["t580", "optimal"], ["t580.1", "approaching"],
    ["t581", "approaching"], ["t600", "approaching"],
    ["t600.1", "over"], ["t601", "over"],
  ]) {
    update(text, "");
    assert.equal(titleMeter.className, `length-meter ${status}`);
  }
  for (const [text, status] of [
    ["d900", "optimal"], ["d900.1", "approaching"],
    ["d901", "approaching"], ["d920", "approaching"],
    ["d920.1", "over"], ["d921", "over"],
  ]) {
    update("", text);
    assert.equal(descriptionMeter.className, `length-meter ${status}`);
  }

  update("WiM ☃ &", "");
  assert.match(titleMeter.innerHTML, /Characters: 7/);
  assert.match(titleMeter.innerHTML, /Remaining: 530 px/);
  assert.ok(measured.some((entry) => entry.text === "WiM ☃ &"));
  update("W", "");
  assert.match(titleMeter.innerHTML, /SEO Title: 16 \/ 600 px/);
  update("i", "");
  assert.match(titleMeter.innerHTML, /SEO Title: 4 \/ 600 px/);
  update("   ", "   ");
  assert.equal(titleMeter.className, "length-meter empty");
  assert.match(titleMeter.innerHTML, /Characters: 3/);
  assert.equal(measured.at(-1).text, "");
  update("t601", "d921");
  assert.match(titleMeter.innerHTML, /Exceeds by: 1 px/);
  assert.match(descriptionMeter.innerHTML, /Exceeds by: 1 px/);
  assert.ok(measured.some((entry) => entry.font === "400 20px Arial, sans-serif"));
  assert.ok(measured.some((entry) => entry.font === "400 14px Arial, sans-serif"));
  assert.equal(typeof listeners.resize, "function");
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
