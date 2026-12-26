import { WorkflowAgent, type ModelCallStreamPart } from "@ai-sdk/workflow";
import { convertToModelMessages, isStepCount, type UIMessage } from "ai";
import { getWritable } from "workflow";
import { buildAdminInstructions, type AdminContext } from "@/lib/admin-agent";
import { adminTools } from "@/lib/admin-tools";
import { ADMIN_MODEL } from "@/lib/ai-config";
import { readMemoryFile } from "@/lib/sandbox";
import { closeChatStream, errorMessage } from "./report-failure";

/** Analysis turns chain several fetches and sandbox commands. */
const MAX_ADMIN_STEPS = 20;

/**
 * One employee turn of the admin chat, run as a durable workflow. Separate
 * from the shopping chat: its own route, tools, sandbox and memory.
 */
export async function adminChatFlow(messages: UIMessage[]) {
  "use workflow";

  const context = await loadAdminContext();
  const agent = new WorkflowAgent({
    model: ADMIN_MODEL,
    instructions: buildAdminInstructions(context),
    tools: adminTools,
    includeMessagesInToolExecution: false,
  });

  let failure: string | null = null;
  try {
    await agent.stream({
      messages: await convertToModelMessages(messages),
      writable: getWritable<ModelCallStreamPart>(),
      stopWhen: isStepCount(MAX_ADMIN_STEPS),
      preventClose: true,
    });
  } catch (error) {
    failure = errorMessage(error);
  }
  await closeChatStream(failure);
}

/**
 * Reads the memory file from the admin sandbox in application code, before
 * the agent runs, so saved context is in its instructions from the start.
 */
async function loadAdminContext(): Promise<AdminContext> {
  "use step";
  const today = new Date().toISOString().slice(0, 10);
  try {
    return { memory: await readMemoryFile(), memoryAvailable: true, today };
  } catch (error) {
    console.error("[admin] could not read memory", errorMessage(error));
    return { memory: null, memoryAvailable: false, today };
  }
}
