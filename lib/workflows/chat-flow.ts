import { WorkflowAgent, type ModelCallStreamPart } from "@ai-sdk/workflow";
import { convertToModelMessages, isStepCount, type UIMessage } from "ai";
import { getWritable } from "workflow";
import { SHOPPING_INSTRUCTIONS } from "@/lib/agent";
import { MAX_AGENT_STEPS, SHOPPING_MODEL } from "@/lib/ai-config";
import { shoppingTools } from "@/lib/tools";
import { closeChatStream, errorMessage } from "./report-failure";

/**
 * One customer turn of the shopping chat, run as a durable workflow.
 *
 * Model calls and tool calls are separate steps: a transient failure retries
 * only that step, and if the function is interrupted the run resumes from the
 * last recorded step. The client reads the run's stream, and can reconnect to
 * it through /api/chat/[id]/stream.
 */
export async function chatFlow(messages: UIMessage[]) {
  "use workflow";

  const agent = new WorkflowAgent({
    model: SHOPPING_MODEL,
    instructions: SHOPPING_INSTRUCTIONS,
    tools: shoppingTools,
    // Tools don't read the conversation; don't store it again per tool step.
    includeMessagesInToolExecution: false,
  });

  let failure: string | null = null;
  try {
    await agent.stream({
      messages: await convertToModelMessages(messages),
      writable: getWritable<ModelCallStreamPart>(),
      stopWhen: isStepCount(MAX_AGENT_STEPS),
      // Kept open so a failure can still be reported; see closeChatStream.
      preventClose: true,
    });
  } catch (error) {
    // Steps already retried transient failures; this one is final.
    failure = errorMessage(error);
  }
  await closeChatStream(failure);
}
