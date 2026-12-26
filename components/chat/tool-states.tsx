import { AlertCircle, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/** Tool invocation states from the AI SDK's UI message parts. */
export const ToolState = {
  InputStreaming: "input-streaming",
  InputAvailable: "input-available",
  OutputAvailable: "output-available",
  OutputError: "output-error",
} as const;

export function isToolPending(state: string): boolean {
  return state === ToolState.InputStreaming || state === ToolState.InputAvailable;
}

/** Inline progress row shown while a tool is running. */
export function ToolProgress({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner />
      {children}
    </p>
  );
}

/** Explains a failed or empty tool result without exposing internals. */
export function ToolNotice({
  tone = "error",
  title,
  children,
  className,
}: {
  tone?: "error" | "empty";
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  const Icon = tone === "error" ? AlertCircle : SearchX;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-md border p-3 text-sm",
        tone === "error" ? "border-destructive/40 bg-destructive/5" : "border-border bg-muted/40",
        className,
      )}
    >
      <Icon
        className={cn("mt-0.5 size-4 shrink-0", tone === "error" ? "text-destructive" : "text-muted-foreground")}
        aria-hidden
      />
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        {children && <div className="text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}

/** Fallback message for the `output-error` state (the step itself crashed). */
export const TOOL_CRASH_MESSAGE = "This step couldn't be completed. Please try again.";
