import { start } from "workflow/api";
import { badChatRequest, readChatMessages, runStreamResponse } from "@/lib/chat-route";
import { chatFlow } from "@/lib/workflows/chat-flow";

/** Starts a durable shopping-agent turn and streams it to the chat panel. */
export async function POST(request: Request) {
  const messages = await readChatMessages(request);
  if (!messages) return badChatRequest();

  const run = await start(chatFlow, [messages]);
  return runStreamResponse(run.readable, run.runId);
}
