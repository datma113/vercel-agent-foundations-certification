import { resumeRunResponse } from "@/lib/chat-route";

/**
 * Reconnects the shopping chat to an in-flight run after a dropped connection
 * or a page refresh. `WorkflowChatTransport` calls this with the chunk index it
 * already has, so the response continues without duplicate output.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/chat/[id]/stream">) {
  const { id } = await params;
  return resumeRunResponse(request, id);
}
