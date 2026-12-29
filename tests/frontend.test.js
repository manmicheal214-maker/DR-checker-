import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, root), "utf8");

class Element {
  constructor() {
    this.value = "";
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

test("title-length meter renders balanced markup", () => {
  const elements = new Map([
    ["titleInput", Object.assign(new Element(), { value: "Title" })],
    ["descriptionInput", Object.assign(new Element(), { value: "Description" })],
    ["titleMeter", new Element()],
    ["descriptionMeter", new Element()],
  ]);
  const document = {
    getElementById: (id) => elements.get(id),
    createElement: () => ({ getContext: () => ({ measureText: (text) => ({ width: text.length * 10 }) }) }),
  };
  vm.runInNewContext(read("tools/title-length-checker.js"), { document });
  for (const id of ["titleMeter", "descriptionMeter"]) {
    assert.match(elements.get(id).innerHTML, /^<strong>.*<\/strong><span>.*<\/span>$/);
  }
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
