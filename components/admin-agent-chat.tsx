"use client";

import { BarChart3 } from "lucide-react";
import { renderAdminPart } from "@/components/admin/admin-parts";
import { ChatPanel } from "@/components/chat/chat-panel";
import { ClientOnly } from "@/components/chat/client-only";
import { useDurableChat } from "@/components/chat/use-durable-chat";
import type { AdminAgentUIMessage } from "@/lib/admin-agent";

const SUGGESTIONS = [
  "Show me low-stock items",
  "Which products have the highest return rates?",
  "Which top sellers are running low on stock?",
  "Summarize this week's revenue",
  "How many urgent support tickets are open?",
] as const;

/** Admin dashboard chat, connected to the durable store admin agent. */
export function AdminAgentChat() {
  return (
    <ClientOnly>
      <AdminChat />
    </ClientOnly>
  );
}

function AdminChat() {
  const { messages, status, error, sendMessage, stop, reset } =
    useDurableChat<AdminAgentUIMessage>({
      api: "/api/admin/chat",
      storageKey: "ship-it-shop:admin-chat",
    });

  return (
    <ChatPanel
      label="Store admin agent conversation"
      messages={messages}
      status={status}
      error={error}
      onSend={(text) => sendMessage({ text })}
      onStop={stop}
      onReset={reset}
      renderPart={renderAdminPart}
      placeholder="Ask about support, returns, inventory or sales…"
      emptyState={{
        title: "What would you like to investigate?",
        description:
          "I read back-office data, compute results in a sandbox, and remember your preferences.",
        icon: <BarChart3 className="size-6" aria-hidden />,
      }}
      suggestions={SUGGESTIONS}
    />
  );
}
