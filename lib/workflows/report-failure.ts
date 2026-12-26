import type { ModelCallStreamPart } from "@ai-sdk/workflow";
import { getWritable } from "workflow";

/** Shown to the user; deliberately generic so no provider or config details leak. */
const CHAT_FAILURE_MESSAGE = "The assistant couldn't finish this reply. Please try again.";

/**
 * Closes a chat run's stream. Agents stream with `preventClose: true` so that,
 * when a run fails after its retries, an error part can still be written
 * before the stream ends. Otherwise the chat would just finish empty and look
 * like it silently ignored the user.
 *
 * Takes the error message (not the error) because step arguments must be
 * serializable, and provider error classes are not.
 */
export async function closeChatStream(failure: string | null): Promise<void> {
  "use step";
  const writable = getWritable<ModelCallStreamPart>();
  const writer = writable.getWriter();
  try {
    if (failure !== null) {
      console.error("[chat] agent run failed:", failure);
      await writer.write({ type: "error", error: CHAT_FAILURE_MESSAGE });
    }
  } finally {
    writer.releaseLock();
  }
  await writable.close();
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
