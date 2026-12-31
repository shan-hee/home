import { apiResponse, errorResponse, getRequestId, requireSameOrigin } from "../../lib/api";
import {
  clearSessionCookie,
  getOwnerSession,
  prepareAuditLog,
} from "../../lib/auth";
import type { PagesContext } from "../../lib/types";

export const onRequestPost = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    requireSameOrigin(context.request);
    const session = await getOwnerSession(context.request, context.env, false);

    if (session) {
      const now = new Date().toISOString();
      await context.env.DB.batch([
        context.env.DB.prepare(
          "UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
        ).bind(now, session.tokenHash),
        context.env.DB.prepare(`
          UPDATE owner_devices
          SET revoked_at = ?
          WHERE id = ?
            AND revoked_at IS NULL
            AND NOT EXISTS (
              SELECT 1 FROM auth_sessions
              WHERE auth_sessions.device_id = owner_devices.id
                AND auth_sessions.revoked_at IS NULL
                AND auth_sessions.expires_at > ?
            )
        `).bind(now, session.deviceId, now),
        prepareAuditLog(context.env, session, "auth.logout", "session", {}, now),
      ]);
    }

    return apiResponse({ authenticated: false }, requestId, {
      headers: { "set-cookie": clearSessionCookie(context.request) },
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
