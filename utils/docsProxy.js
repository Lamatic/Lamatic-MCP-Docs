import axios from "axios";

const config = {
  endpoint: process.env.LAMATIC_ENDPOINT,
  apiKey: process.env.LAMATIC_API_KEY,
  projectId: process.env.LAMATIC_PROJECT_ID,
  workflowId: process.env.LAMATIC_WORKFLOW_ID,
};

const HOSTED_URL = "https://docmcp.lamatic.ai/api/mcp";

async function queryHosted(text) {
  const res = await axios.post(HOSTED_URL, {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "query_docs", arguments: { text } },
  });
  const result = res.data?.result;
  if (!result) throw new Error(res.data?.error?.message || "No answer from the Docs MCP");
  if (result.isError) throw new Error(result.content?.[0]?.text);
  return result.content?.[0]?.text;
}

const MCP_GUIDE = "https://lamatic.ai/docs/mcp/lamatic-mcp";

// These operations can reach the published guide before the search index.
// Match the topic only. Always read the instructions from the canonical page.
const topics = [
  {
    heading: "Compare flow versions",
    pattern: /\b(?:flow (?:versions?|history|diffs?)|github(?:-backed)? (?:flow |version )?history|compare (?:flow )?(?:versions|commits)|history and diff)\b/i,
  },
  {
    heading: "Set a project secret",
    pattern: /\b(?:setup_secret|(?:set up|add|replace|create|rotate) (?:a |an )?(?:project )?secret)s?\b/i,
  },
  {
    heading: "Find runs by your own IDs",
    pattern: /\b(?:sessionId|userId|custom run (?:id|identifier)s?|session ids?|run tags?)\b/i,
  },
  {
    heading: "Retry a failed run",
    pattern: /\b(?:retry|retries|retrying|from_failed_node)\b/i,
    context: /\b(?:runs?|flows?|execution|run_flow|from_failed_node)\b/i,
  },
];

async function readGuide(text) {
  if (!/\b(?:mcp|setup_secret|from_failed_node|run_flow|github-backed flow history|retry a failed run)\b/i.test(text)) return;
  const matches = topics.filter(({ pattern, context }) =>
    pattern.test(text) && (!context || context.test(text))
  );
  if (!matches.length) return;

  const { data } = await axios.get(MCP_GUIDE + ".md", {
    timeout: 4000,
    maxContentLength: 128 * 1024,
    maxRedirects: 0,
    responseType: "text",
  });
  const sections = data.replaceAll("\r\n", "\n").split(/^#{1,6} /m);
  const excerpts = [];
  for (const { heading } of matches) {
    const section = sections.find((part) => part.startsWith(heading + "\n"));
    if (!section) return;
    const anchor = heading.toLowerCase().replaceAll(" ", "-");
    excerpts.push("### " + section.trim() + "\n\n[Lamatic MCP guide](" + MCP_GUIDE + "#" + anchor + ")");
  }
  return excerpts.join("\n\n");
}

export async function queryDocs(text, { hosted = false } = {}) {
  const configured = config.endpoint && config.apiKey && config.projectId && config.workflowId;
  if (!configured && !hosted) return queryHosted(text);

  const excerpt = await readGuide(text).catch(() => undefined);
  if (excerpt) return excerpt;
  if (!configured) throw new Error("Documentation search is unavailable. Please try again later.");

  const query = `
    query ExecuteWorkflow($workflowId: String!, $question: String) {
      executeWorkflow(
        workflowId: $workflowId
        payload: { question: $question }
      ) {
        status
        result
      }
    }
  `;

  let response;
  try {
    response = await axios.post(
      config.endpoint,
      { query, variables: { workflowId: config.workflowId, question: text } },
      {
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
          "x-project-id": config.projectId,
        },
      }
    );
  } catch (err) {
    const body = err.response?.data ? JSON.stringify(err.response.data) : err.message;
    throw new Error(`HTTP ${err.response?.status}: ${body}`);
  }

  if (response.data.errors) {
    throw new Error(JSON.stringify(response.data.errors));
  }

  const result = response.data?.data?.executeWorkflow?.result;
  return result?.modelResponse ?? result?.answer ?? JSON.stringify(result);
}
