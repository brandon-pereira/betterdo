import type { Context } from "hono";
import { ControllerError } from "../controllers/errors.js";

// Expected failures from controllers become their own status and message. Anything
// else (including DB failures) is logged and answered with a generic 500 instead of
// crashing or hanging the request.
export function handleApiError(err: Error, c: Context) {
  if (err instanceof ControllerError) {
    return c.json({ error: err.message }, err.status);
  }
  console.error("[api]", err);
  return c.json({ error: "Internal server error" }, 500);
}
