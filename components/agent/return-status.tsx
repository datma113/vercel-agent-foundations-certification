import { CheckCircle2, PackageX } from "lucide-react";
import type { ShoppingPart } from "@/components/agent/shopping-parts";
import {
  isToolPending,
  TOOL_CRASH_MESSAGE,
  ToolNotice,
  ToolProgress,
  ToolState,
} from "@/components/chat/tool-states";
import { ShoppingToolPart } from "@/lib/agent";
import { formatPrice } from "@/lib/format";

type ReturnPart = ShoppingPart<typeof ShoppingToolPart.ReturnOrder>;

/** `returnOrder` result: confirms the filed return, or explains why it wasn't. */
export function ReturnStatusCard({ part }: { part: ReturnPart }) {
  if (isToolPending(part.state)) {
    const orderId = part.input?.orderId;
    return <ToolProgress>{orderId ? `Checking order ${orderId}…` : "Checking your order…"}</ToolProgress>;
  }
  if (part.state === ToolState.OutputError) {
    return <ToolNotice title="Return not filed">{TOOL_CRASH_MESSAGE}</ToolNotice>;
  }
  if (part.state !== ToolState.OutputAvailable) return null;

  const result = part.output;
  if (!result.ok) {
    return (
      <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm" role="alert">
        <PackageX className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
        <div>
          <p className="font-medium">Return not filed</p>
          <p className="text-muted-foreground">{result.error}</p>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label={`Return for order ${result.orderId}`}
      className="flex flex-col gap-2 rounded-md border border-green-600/40 bg-green-600/5 p-3 text-sm"
    >
      <p className="flex items-center gap-2 font-medium">
        <CheckCircle2 className="size-4 text-green-600" aria-hidden />
        {result.alreadyInProgress
          ? `A return for order ${result.orderId} is already in progress`
          : `Return filed for order ${result.orderId}`}
      </p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-muted-foreground">
        <dt>Items</dt>
        <dd className="text-foreground">{result.itemCount}</dd>
        <dt>Order total</dt>
        <dd className="text-foreground">{formatPrice(result.orderTotal, result.currency)}</dd>
      </dl>
      <p className="text-muted-foreground">
        We&apos;ll email you as it&apos;s processed, and your refund is being pre-authorized in the background.
      </p>
    </section>
  );
}
