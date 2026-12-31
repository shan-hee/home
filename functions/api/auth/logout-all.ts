import { apiResponse, errorResponse, getRequestId, requireSameOrigin } from "../../lib/api";
import {
  clearSessionCookie,
  prepareAuditLog,
  requireOwnerSession,
} from "../../lib/auth";
import type { PagesContext } from "../../lib/types";

export const onRequestPost = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    requireSameOrigin(context.request);
    const session = await requireOwnerSession(context.request, context.env, context.waitUntil);
    const now = new Date().toISOString();
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE auth_sessions SET revoked_at = ? WHERE revoked_at IS NULL",
      ).bind(now),
      context.env.DB.prepare(
        "UPDATE owner_devices SET revoked_at = ? WHERE revoked_at IS NULL",
      ).bind(now),
      prepareAuditLog(context.env, session, "auth.logout_all", "sessions", {}, now),
    ]);

    return apiResponse({ authenticated: false }, requestId, {
      headers: { "set-cookie": clearSessionCookie(context.request) },
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
