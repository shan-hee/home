import { apiResponse, getRequestId } from "../lib/api";
import type { PagesContext } from "../lib/types";

export const onRequest = (context: PagesContext) => {
  return apiResponse({
    ok: true,
    service: "home-pages-functions",
  }, getRequestId(context.request));
};
