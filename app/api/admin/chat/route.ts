import { start } from "workflow/api";
import { badChatRequest, readChatMessages, runStreamResponse } from "@/lib/chat-route";
import { adminChatFlow } from "@/lib/workflows/admin-chat-flow";

/**
 * Starts a durable admin-agent turn. Only reachable with the admin cookie:
 * proxy.ts guards /api/admin/* together with the /admin dashboard.
 */
export async function POST(request: Request) {
  const messages = await readChatMessages(request);
  if (!messages) return badChatRequest();

  const run = await start(adminChatFlow, [messages]);
  return runStreamResponse(run.readable, run.runId);
}
