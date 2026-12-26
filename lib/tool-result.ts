import { getStepMetadata } from "workflow";
import { ApiRequestError } from "./api";

/**
 * Every agent tool returns a discriminated union, so the model and the chat UI
 * can tell real data apart from a failure without guessing.
 */
export const ToolFailureReason = {
  NotFound: "not_found",
  InvalidRequest: "invalid_request",
  Unavailable: "unavailable",
} as const;
export type ToolFailureReason = (typeof ToolFailureReason)[keyof typeof ToolFailureReason];

export type ToolFailure = { ok: false; reason: ToolFailureReason; error: string };
export type ToolSuccess<T> = { ok: true } & T;
export type ToolResult<T> = ToolSuccess<T> | ToolFailure;

const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;

export const UNAVAILABLE_MESSAGE =
  "The store service is temporarily unavailable. Please try again in a moment.";

export function fail(reason: ToolFailureReason, error: string): ToolFailure {
  return { ok: false, reason, error };
}

/** Network failures, rate limits and 5xx are worth retrying; 4xx are not. */
export function isTransientError(error: unknown): boolean {
  if (!(error instanceof ApiRequestError)) return true;
  return (
    error.status === 0 ||
    error.status === HTTP_TOO_MANY_REQUESTS ||
    error.status >= HTTP_SERVER_ERROR
  );
}

/**
 * Turns an error thrown inside a tool step into a result the model can explain.
 *
 * Transient errors are rethrown so the workflow retries the step; on the last
 * attempt they become an "unavailable" result instead of failing the whole
 * conversation. Messages never include request URLs, because the API client
 * appends the protection-bypass secret to them.
 */
export function toToolFailure(
  error: unknown,
  messages: { notFound: string; invalid?: string },
): ToolFailure {
  if (isTransientError(error)) {
    const { attempt, maxAttempts } = getStepMetadata();
    if (attempt < maxAttempts) throw error;
    return fail(ToolFailureReason.Unavailable, UNAVAILABLE_MESSAGE);
  }

  const apiError = error as ApiRequestError;
  if (apiError.status === HTTP_NOT_FOUND) {
    return fail(ToolFailureReason.NotFound, messages.notFound);
  }
  return fail(ToolFailureReason.InvalidRequest, messages.invalid ?? apiError.message);
}
