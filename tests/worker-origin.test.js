import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const workerSource = fs.readFileSync(new URL("../worker.js", import.meta.url), "utf8");
const workerSourceForTest = workerSource
  .replace("export default {\n  async fetch", "const worker = {\n  async fetch");

assert.notEqual(workerSourceForTest, workerSource, "Worker export should be available to the test harness");

const context = vm.createContext({
  AbortController,
  Headers,
  Request,
  Response,
  URL,
  URLSearchParams,
  TextDecoder,
  TextEncoder,
  clearTimeout,
  console,
  fetch,
  setTimeout,
});
vm.runInContext(`${workerSourceForTest}\nglobalThis.worker = worker;`, context);

const worker = context.worker;

function makeEnv(allowedOrigin = "https://checkdr.net") {
  const calls = [];
  return {
    env: {
      ALLOWED_ORIGIN: allowedOrigin,
      AHREFS_API_KEY: "test-key",
      RATE_LIMIT_KV: {
        async get(key) {
          calls.push(["get", key]);
          return null;
        },
        async put(key, value) {
          calls.push(["put", key, value]);
        },
      },
    },
    calls,
  };
}

function postRequest(headers = {}) {
  return new Request("https://api.checkdr.net/check-dr", {
    method: "POST",
    headers: { "Content-Type": "text/plain", ...headers },
    body: JSON.stringify({ domains: [] }),
  });
}

test("POST from the configured origin reaches the handler", async () => {
  const { env, calls } = makeEnv();
  const response = await worker.fetch(postRequest({ Origin: "https://checkdr.net" }), env);

  assert.equal(response.status, 400);
  assert.ok(calls.some(([operation]) => operation === "get"));
});

test("POST from a different origin is rejected before handler work", async () => {
  const { env, calls } = makeEnv();
  const response = await worker.fetch(postRequest({ Origin: "https://attacker.example" }), env);

  assert.equal(response.status, 403);
  assert.deepEqual(calls, []);
});

test("POST without an Origin header is rejected before handler work", async () => {
  const { env, calls } = makeEnv();
  const response = await worker.fetch(postRequest(), env);

  assert.equal(response.status, 403);
  assert.deepEqual(calls, []);
});

test("POST is rejected when ALLOWED_ORIGIN is unset", async () => {
  const { env, calls } = makeEnv(null);
  const response = await worker.fetch(postRequest({ Origin: "https://checkdr.net" }), env);

  assert.equal(response.status, 403);
  assert.deepEqual(calls, []);
});

test("OPTIONS and originless health GET requests remain available", async () => {
  const { env } = makeEnv();
  const preflight = await worker.fetch(new Request("https://api.checkdr.net/check-dr", { method: "OPTIONS" }), env);
  const health = await worker.fetch(new Request("https://api.checkdr.net/health"), env);

  assert.equal(preflight.status, 204);
  assert.equal(health.status, 200);
});
