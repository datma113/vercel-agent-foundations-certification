/**
 * Response header carrying the workflow run id of a chat turn. Shared by the
 * route handlers and the client transport, which reconnects with it.
 */
export const WORKFLOW_RUN_ID_HEADER = "x-workflow-run-id";
