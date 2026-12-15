import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";

const hosted = { hosted: true };
for (const name of ["ENDPOINT", "API_KEY", "PROJECT_ID", "WORKFLOW_ID"]) {
  delete process.env["LAMATIC_" + name];
}
const { queryDocs } = await import("../utils/docsProxy.js");
const page = [
  "### Compare flow versions\nCompare commits.",
  "### Set a project secret\nEnter the value in Studio.",
  "### Find runs by your own IDs\nFilter by sessionId.",
  "### Retry a failed run\nUse full or from_failed_node.",
  "### Limits\nOther content.",
].join("\n\n");

test("returns current cited sections, excluding unrelated content", async (t) => {
  t.mock.method(axios, "get", async (url) => {
    assert.equal(url, "https://lamatic.ai/docs/mcp/lamatic-mcp.md");
    return { data: page };
  });
  const secret = await queryDocs("How do I use setup_secret?", hosted);
  assert.match(secret, /Enter the value in Studio/);
  assert.match(secret, /#set-a-project-secret/);
  assert.doesNotMatch(secret, /Compare commits|sessionId|from_failed_node/);
  const answer = await queryDocs("MCP flow history, sessionId and run_flow retry modes?", hosted);
  assert.match(answer, /Compare commits/);
  assert.match(answer, /Filter by sessionId/);
  assert.match(answer, /full or from_failed_node/);
  assert.doesNotMatch(answer, /Other content/);
});

test("unconfigured stdio delegates once and hosted never calls itself", async (t) => {
  const post = t.mock.method(axios, "post", async () => ({
    data: { result: { content: [{ text: "hosted result" }] } },
  }));
  assert.equal(await queryDocs("How do I configure a trigger?"), "hosted result");
  await assert.rejects(queryDocs("How do I configure a trigger?", hosted), /unavailable/);
  assert.equal(post.mock.callCount(), 1);
});

test("unrelated questions and unavailable guide sections use indexed search", async (t) => {
  for (const name of ["ENDPOINT", "API_KEY", "PROJECT_ID", "WORKFLOW_ID"]) {
    process.env["LAMATIC_" + name] = "fixture";
  }
  const configured = await import("../utils/docsProxy.js?configured");
  const get = t.mock.method(axios, "get", async () => ({ data: "### Other\nOther topic" }));
  t.mock.method(axios, "post", async () => ({
    data: { data: { executeWorkflow: { result: { answer: "indexed" } } } },
  }));
  assert.equal(await configured.queryDocs("Retry an MCP connection?", hosted), "indexed");
  assert.equal(get.mock.callCount(), 0);
  assert.equal(await configured.queryDocs("setup_secret", hosted), "indexed");
  get.mock.mockImplementation(() => { throw new Error("timeout"); });
  assert.equal(await configured.queryDocs("run_flow retry", hosted), "indexed");
  assert.equal(get.mock.callCount(), 2);
});
