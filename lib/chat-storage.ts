import type { UIMessage } from "ai";

/**
 * Browser persistence for a chat: its finished messages and the id of the
 * workflow run still streaming, so a refresh can restore the conversation and
 * reconnect to the in-flight response. Every access is guarded because
 * storage can be unavailable (private mode, blocked site data).
 */
export type ChatStorage = {
  loadMessages<M extends UIMessage>(): M[];
  saveMessages(messages: UIMessage[]): void;
  getActiveRunId(): string | null;
  setActiveRunId(runId: string): void;
  clearActiveRunId(): void;
  clear(): void;
};

export function createChatStorage(namespace: string): ChatStorage {
  const messagesKey = `${namespace}:messages`;
  const runKey = `${namespace}:active-run`;

  const read = (key: string) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const write = (key: string, value: string | null) => {
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch {
      // Persistence is best-effort; the chat still works without it.
    }
  };

  return {
    loadMessages<M extends UIMessage>() {
      const raw = read(messagesKey);
      if (!raw) return [];
      try {
        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as M[]) : [];
      } catch {
        return [];
      }
    },
    saveMessages: (messages) => write(messagesKey, JSON.stringify(messages)),
    getActiveRunId: () => read(runKey),
    setActiveRunId: (runId) => write(runKey, runId),
    clearActiveRunId: () => write(runKey, null),
    clear() {
      write(messagesKey, null);
      write(runKey, null);
    },
  };
}
