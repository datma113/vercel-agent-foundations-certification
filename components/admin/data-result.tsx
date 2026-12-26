import { Database } from "lucide-react";
import type { ReactNode } from "react";
import {
  isToolPending,
  TOOL_CRASH_MESSAGE,
  ToolNotice,
  ToolProgress,
  ToolState,
} from "@/components/chat/tool-states";
import type { ToolResult } from "@/lib/tool-result";

const VISIBLE_ROWS = 8;

export type Column<Row> = { header: string; cell: (row: Row) => ReactNode; numeric?: boolean };

type DataOutput<Row, Meta> = ToolResult<{
  meta: Meta;
  rowCount: number;
  preview: Row[];
  dataFile: string | null;
}>;

/**
 * Shared card for back-office lookups: progress while fetching, a summary
 * line, and a collapsible preview of the rows the agent received.
 */
export function DataResult<Row, Meta>({
  state,
  output,
  title,
  loadingLabel,
  summary,
  columns,
  rowKey,
}: {
  state: string;
  output: DataOutput<Row, Meta> | undefined;
  title: string;
  loadingLabel: string;
  summary: (output: Extract<DataOutput<Row, Meta>, { ok: true }>) => ReactNode;
  columns: Column<Row>[];
  rowKey: (row: Row) => string;
}) {
  if (isToolPending(state)) return <ToolProgress>{loadingLabel}</ToolProgress>;
  if (state === ToolState.OutputError) {
    return <ToolNotice title={`${title} unavailable`}>{TOOL_CRASH_MESSAGE}</ToolNotice>;
  }
  if (state !== ToolState.OutputAvailable || !output) return null;
  if (!output.ok) return <ToolNotice title={`${title} unavailable`}>{output.error}</ToolNotice>;
  if (output.rowCount === 0) {
    return <ToolNotice tone="empty" title={`No ${title.toLowerCase()} found`}>{summary(output)}</ToolNotice>;
  }

  const rows = output.preview.slice(0, VISIBLE_ROWS);
  return (
    <details className="group w-full rounded-md border border-border bg-card text-sm">
      <summary className="flex cursor-pointer list-none items-start gap-2 p-3 [&::-webkit-details-marker]:hidden">
        <Database className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="font-medium">{title}</span>{" "}
          <span className="text-muted-foreground">· {summary(output)}</span>
        </span>
        <span className="shrink-0 text-xs text-muted-foreground group-open:hidden">Show rows</span>
        <span className="hidden shrink-0 text-xs text-muted-foreground group-open:inline">Hide rows</span>
      </summary>
      <div className="overflow-x-auto border-t border-border">
        <table className="w-full text-xs">
          <caption className="sr-only">{title}</caption>
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              {columns.map((column) => (
                <th key={column.header} scope="col" className={column.numeric ? "px-2 py-1.5 text-right" : "px-2 py-1.5"}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-t border-border">
                {columns.map((column) => (
                  <td
                    key={column.header}
                    className={column.numeric ? "px-2 py-1.5 text-right tabular-nums" : "max-w-48 truncate px-2 py-1.5"}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {output.rowCount > rows.length && (
          <p className="border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
            Showing {rows.length} of {output.rowCount} rows. The agent analyzes all of them in the sandbox.
          </p>
        )}
      </div>
    </details>
  );
}
