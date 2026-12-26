import { CheckCircle2, Terminal, XCircle } from "lucide-react";
import type { AdminPart } from "@/components/admin/admin-parts";
import { isToolPending, TOOL_CRASH_MESSAGE, ToolState } from "@/components/chat/tool-states";
import { Spinner } from "@/components/ui/spinner";
import { AdminToolPart } from "@/lib/admin-agent";
import { cn } from "@/lib/utils";

type BashPart = AdminPart<typeof AdminToolPart.Bash>;

/** A sandbox command and its output, styled as a terminal. */
export function BashTerminal({ part }: { part: BashPart }) {
  const command = part.input?.command;
  const pending = isToolPending(part.state);
  const output = part.state === ToolState.OutputAvailable ? part.output : null;
  const crashed = part.state === ToolState.OutputError;
  const failed = crashed || (output !== null && (!output.ok || output.exitCode !== 0));

  return (
    <figure
      className="w-full overflow-hidden rounded-md border border-border bg-zinc-950 text-zinc-100"
      aria-label="Sandbox command"
    >
      <figcaption className="flex items-center justify-between gap-2 border-b border-zinc-800 px-3 py-1.5 text-xs text-zinc-400">
        <span className="flex items-center gap-1.5">
          <Terminal className="size-3.5" aria-hidden />
          Sandbox
        </span>
        <Status pending={pending} failed={failed} exitCode={output?.ok ? output.exitCode : null} />
      </figcaption>
      <pre className="max-h-80 overflow-auto p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
        {command && (
          <code>
            <span className="text-zinc-500 select-none">$ </span>
            {command}
          </code>
        )}
        {output?.ok && output.stdout && <code className="mt-2 block text-zinc-200">{output.stdout}</code>}
        {output?.ok && output.stderr && <code className="mt-2 block text-red-300">{output.stderr}</code>}
        {output && !output.ok && <code className="mt-2 block text-red-300">{output.error}</code>}
        {crashed && <code className="mt-2 block text-red-300">{TOOL_CRASH_MESSAGE}</code>}
      </pre>
    </figure>
  );
}

function Status({
  pending,
  failed,
  exitCode,
}: {
  pending: boolean;
  failed: boolean;
  exitCode: number | null;
}) {
  if (pending) {
    return (
      <span role="status" className="flex items-center gap-1.5">
        <Spinner className="size-3" /> Running…
      </span>
    );
  }
  const Icon = failed ? XCircle : CheckCircle2;
  return (
    <span className={cn("flex items-center gap-1", failed ? "text-red-400" : "text-green-400")}>
      <Icon className="size-3.5" aria-hidden />
      {failed ? "Failed" : "Done"}
      {exitCode !== null && ` (exit ${exitCode})`}
    </span>
  );
}
