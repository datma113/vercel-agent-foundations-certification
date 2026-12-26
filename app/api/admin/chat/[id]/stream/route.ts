import { resumeRunResponse } from "@/lib/chat-route";

/** Reconnects the admin chat to an in-flight run (admin-only, via proxy.ts). */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/admin/chat/[id]/stream">,
) {
  const { id } = await params;
  return resumeRunResponse(request, id);
}
