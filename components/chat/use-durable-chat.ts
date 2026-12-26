"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import type { UIMessage } from "ai";
import { useCallback, useEffect, useState } from "react";
import { WORKFLOW_RUN_ID_HEADER } from "@/lib/chat-headers";
import { createChatStorage } from "@/lib/chat-storage";

const ChatStatus = { Submitted: "submitted", Streaming: "streaming" } as const;

/**
 * `useChat` wired to a durable workflow endpoint.
 *
 * - Sends each turn to `api`, which starts a workflow run and returns its id.
 * - Dropped connections reconnect automatically from the last received chunk.
 * - After a refresh, restores the finished messages and reconnects to the run
 *   that was still streaming, so the reply continues instead of restarting.
 *
 * Must render on the client only (it reads localStorage during init).
 */
export function useDurableChat<M extends UIMessage>({
  api,
  storageKey,
}: {
  api: string;
  storageKey: string;
}) {
  const [storage] = useState(() => createChatStorage(storageKey));
  const [initial] = useState(() => ({
    messages: storage.loadMessages<M>(),
    resumeRunId: storage.getActiveRunId(),
  }));

  const [transport] = useState(
    () =>
      new WorkflowChatTransport<M>({
        api,
        onChatSendMessage: (response) => {
          const runId = response.headers.get(WORKFLOW_RUN_ID_HEADER);
          if (runId) storage.setActiveRunId(runId);
        },
        onChatEnd: () => storage.clearActiveRunId(),
        // After a refresh the transport has no run id in memory; use the
        // stored one so it reconnects to the right run.
        prepareReconnectToStreamRequest: ({ api: defaultApi, ...rest }) => {
          const runId = storage.getActiveRunId();
          return {
            ...rest,
            api: runId ? `${api}/${encodeURIComponent(runId)}/stream` : defaultApi,
          };
        },
      }),
  );

  const chat = useChat<M>({
    transport,
    messages: initial.messages,
    resume: Boolean(initial.resumeRunId),
    // A run we can't reach any more shouldn't be retried on every page load.
    onError: () => storage.clearActiveRunId(),
  });
  const { messages, status, setMessages, stop } = chat;

  // Persist settled messages only. A half-streamed reply is not saved, so a
  // resumed run replays it once instead of appending to a stale copy.
  useEffect(() => {
    const replyInFlight =
      (status === ChatStatus.Submitted || status === ChatStatus.Streaming) &&
      messages.at(-1)?.role === "assistant";
    if (!replyInFlight) storage.saveMessages(messages);
  }, [messages, status, storage]);

  const reset = useCallback(() => {
    void stop();
    storage.clear();
    setMessages([]);
  }, [setMessages, stop, storage]);

  return { ...chat, reset };
}
