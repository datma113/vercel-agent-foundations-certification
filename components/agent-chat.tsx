"use client";

import { ShoppingBag } from "lucide-react";
import { renderShoppingPart } from "@/components/agent/shopping-parts";
import { ChatPanel } from "@/components/chat/chat-panel";
import { ClientOnly } from "@/components/chat/client-only";
import { useDurableChat } from "@/components/chat/use-durable-chat";
import type { ShoppingAgentUIMessage } from "@/lib/agent";

const SUGGESTIONS = [
  "Show me hoodies",
  "What categories do you have?",
  "I'd like to return an order",
] as const;

/** Storefront chat panel, connected to the durable shopping agent. */
export function AgentChat() {
  // The conversation is restored from localStorage, which only exists in the
  // browser; rendering it on the server would cause a hydration mismatch.
  return (
    <ClientOnly>
      <ShoppingChat />
    </ClientOnly>
  );
}

function ShoppingChat() {
  const { messages, status, error, sendMessage, stop, reset } =
    useDurableChat<ShoppingAgentUIMessage>({
      api: "/api/chat",
      storageKey: "ship-it-shop:shopping-chat",
    });

  return (
    <ChatPanel
      label="Shopping assistant conversation"
      messages={messages}
      status={status}
      error={error}
      onSend={(text) => sendMessage({ text })}
      onStop={stop}
      onReset={reset}
      renderPart={renderShoppingPart}
      placeholder="Ask about products or returns…"
      emptyState={{
        title: "How can I help you shop?",
        description: "Find products, compare items, or start a return.",
        icon: <ShoppingBag className="size-6" aria-hidden />,
      }}
      suggestions={SUGGESTIONS}
    />
  );
}
