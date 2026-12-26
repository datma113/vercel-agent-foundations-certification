import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse, type UIMessage } from "ai";
import { getRun } from "workflow/api";
import { WORKFLOW_RUN_ID_HEADER } from "./chat-headers";

const MAX_MESSAGES = 100;

/** Reads `{ messages }` from a chat request, rejecting malformed bodies. */
export async function readChatMessages(request: Request): Promise<UIMessage[] | null> {
  try {
    const body = (await request.json()) as { messages?: unknown };
    const { messages } = body;
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
      return null;
    }
    return messages as UIMessage[];
  } catch {
    return null;
  }
}

export function badChatRequest() {
  return Response.json({ error: "Expected a non-empty `messages` array." }, { status: 400 });
}

/** Streams a run's output as UI message chunks. */
export function runStreamResponse(
  stream: ReadableStream,
  runId: string,
  uiStartIndex = 0,
): Response {
  return createUIMessageStreamResponse({
    stream: stream.pipeThrough(createModelCallToUIChunkTransform({ uiStartIndex })),
    headers: { [WORKFLOW_RUN_ID_HEADER]: runId },
  });
}

/**
 * Reconnects to an existing run. The durable stream stores raw model parts,
 * so it is replayed from the start and the client's UI cursor is applied
 * after conversion; the client never receives chunks it already has.
 */
export async function resumeRunResponse(request: Request, runId: string): Promise<Response> {
  const startIndex = Number(new URL(request.url).searchParams.get("startIndex") ?? "0");
  if (!Number.isSafeInteger(startIndex) || startIndex < 0) {
    return Response.json(
      { error: "startIndex must be a non-negative integer." },
      { status: 400 },
    );
  }

  try {
    const run = await getRun(runId);
    return runStreamResponse(run.getReadable({ startIndex: 0 }), runId, startIndex);
  } catch {
    return Response.json({ error: "Chat run not found." }, { status: 404 });
  }
}
