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

export async function queryDocs(text) {
  if (!config.endpoint || !config.apiKey || !config.projectId || !config.workflowId) return queryHosted(text);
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
