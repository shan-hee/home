import { apiResponse, errorResponse, getRequestId } from "../../lib/api";
import { requireOwnerSession } from "../../lib/auth";
import { loadAdminContent } from "../../lib/siteContent";
import type { PagesContext } from "../../lib/types";

export const onRequestGet = async (context: PagesContext) => {
  const requestId = getRequestId(context.request);
  try {
    await requireOwnerSession(context.request, context.env, context.waitUntil);
    const content = await loadAdminContent(context.env.DB);
    return apiResponse(content, requestId);
  } catch (error) {
    return errorResponse(error, requestId);
  }
};
