/**
 * Model calls are routed through Vercel AI Gateway: a plain "provider/model"
 * string resolves via the gateway, authenticated with Vercel OIDC (or
 * AI_GATEWAY_API_KEY when set).
 *
 * Both models support tool use and are available on the AI Gateway free tier
 * used for this project. Swap them here; nothing else depends on the choice.
 */
export const SHOPPING_MODEL = "openai/gpt-5.2";
export const ADMIN_MODEL = "openai/gpt-5.2";

/** Upper bound on model calls per user turn, to cap cost if a model loops. */
export const MAX_AGENT_STEPS = 12;
