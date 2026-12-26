import { FatalError } from "workflow";
import {
  createReturn,
  getOrder,
  notifyReturnInProcess,
  preauthorizeRefund,
} from "@/lib/api";
import { isTransientError } from "@/lib/tool-result";
import type { Order, RefundPreauthorization, Return } from "@/lib/types";

/**
 * Files a customer return in the background.
 *
 * Each side effect is its own step. A step's result is recorded once it
 * succeeds, so when a later step fails and retries (filing the return is
 * flaky), the completed notification and refund pre-authorization are replayed
 * from the log instead of running again.
 */
export async function returnFlow(orderId: string, reason: string) {
  "use workflow";

  const order = await getOrderStep(orderId);
  await notifyCustomerStep(order.id);
  const refund = await preauthorizeRefundStep(order.id);
  const filed = await fileReturnStep(order, reason);

  return { orderId: order.id, returnId: filed.id, refundPreauthorizationId: refund.id };
}

/** Client errors (404, 400, 422) won't change on retry, so stop immediately. */
function rethrowForRetry(error: unknown): never {
  if (isTransientError(error)) throw error;
  throw new FatalError(error instanceof Error ? error.message : "Return request rejected");
}

async function getOrderStep(orderId: string): Promise<Order> {
  "use step";
  try {
    return await getOrder(orderId);
  } catch (error) {
    rethrowForRetry(error);
  }
}

async function notifyCustomerStep(orderId: string): Promise<void> {
  "use step";
  await notifyReturnInProcess(orderId);
}

async function preauthorizeRefundStep(orderId: string): Promise<RefundPreauthorization> {
  "use step";
  try {
    return await preauthorizeRefund(orderId);
  } catch (error) {
    rethrowForRetry(error);
  }
}

async function fileReturnStep(order: Order, reason: string): Promise<Return> {
  "use step";
  try {
    return await createReturn({
      orderId: order.id,
      items: order.items.map(({ productId, quantity }) => ({ productId, quantity })),
      reason,
    });
  } catch (error) {
    rethrowForRetry(error);
  }
}
