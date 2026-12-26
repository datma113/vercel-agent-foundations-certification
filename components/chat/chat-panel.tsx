"use client";

import type { ChatStatus, UIMessage } from "ai";
import { AlertCircle, RotateCcw } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type Part<M extends UIMessage> = M["parts"][number];

const PartType = { Text: "text" } as const;
const Status = { Submitted: "submitted", Streaming: "streaming" } as const;

export type ChatPanelProps<M extends UIMessage> = {
  /** Accessible name of the conversation, e.g. "Shopping assistant conversation". */
  label: string;
  messages: M[];
  status: ChatStatus;
  error: Error | undefined;
  onSend: (text: string) => void;
  onStop: () => void;
  onReset: () => void;
  /** Renders tool and other non-text parts; return null to skip a part. */
  renderPart: (part: Part<M>, key: string) => ReactNode;
  placeholder: string;
  emptyState: { title: string; description: string; icon?: ReactNode };
  suggestions?: readonly string[];
};

/**
 * Conversation shell shared by the shopping and admin chats: message list,
 * progress indicator, error banner, starting prompts and the prompt input.
 * Each chat decides how its own tool results are rendered via `renderPart`.
 */
export function ChatPanel<M extends UIMessage>({
  label,
  messages,
  status,
  error,
  onSend,
  onStop,
  onReset,
  renderPart,
  placeholder,
  emptyState,
  suggestions = [],
}: ChatPanelProps<M>) {
  const [input, setInput] = useState("");
  const busy = status === Status.Submitted || status === Status.Streaming;

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    onSend(trimmed);
    setInput("");
  };

  const handleSubmit = (message: PromptInputMessage) => send(message.text);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1" aria-label={label}>
        <ConversationContent role="log" aria-live="polite" aria-busy={busy}>
          {messages.length === 0 ? (
            <ConversationEmptyState {...emptyState} />
          ) : (
            messages.map((message) => (
              <Message key={message.id} from={message.role}>
                <MessageContent className="w-full">
                  {message.parts.map((part, index) => {
                    const key = `${message.id}-${index}`;
                    if (part.type === PartType.Text) {
                      return <MessageResponse key={key}>{part.text}</MessageResponse>;
                    }
                    return renderPart(part as Part<M>, key);
                  })}
                </MessageContent>
              </Message>
            ))
          )}

          {status === Status.Submitted && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Spinner /> Thinking…
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <p>Something went wrong while answering. Please try sending your message again.</p>
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton aria-label="Scroll to latest message" />
      </Conversation>

      <div className="flex flex-col gap-3 border-t p-3">
        {messages.length === 0 && suggestions.length > 0 && (
          <Suggestions>
            {suggestions.map((suggestion) => (
              <Suggestion key={suggestion} suggestion={suggestion} onClick={send} disabled={busy} />
            ))}
          </Suggestions>
        )}
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              value={input}
              onChange={(event) => setInput(event.currentTarget.value)}
              placeholder={placeholder}
              aria-label={placeholder}
            />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              {messages.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onReset}
                  className="text-muted-foreground"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  New chat
                </Button>
              )}
            </PromptInputTools>
            <PromptInputSubmit status={status} onStop={onStop} disabled={!busy && !input.trim()} />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
