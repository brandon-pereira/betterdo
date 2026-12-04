import type { ContentfulStatusCode } from "hono/utils/http-status";

export type ControllerErrorCode =
  | "list_not_found"
  | "task_not_found"
  | "task_forbidden"
  | "smart_list_readonly"
  | "owner_removal"
  | "task_completed"
  | "invalid_position";

/**
 * An expected failure (not found, no access, ...). The API responds with its status
 * and message; the MCP tools use its code to word the error for the model.
 */
export class ControllerError extends Error {
  constructor(
    readonly code: ControllerErrorCode,
    readonly status: ContentfulStatusCode,
    message: string
  ) {
    super(message);
    this.name = "ControllerError";
  }
}

export const listNotFound = () => new ControllerError("list_not_found", 404, "Invalid List ID");
export const taskNotFound = () => new ControllerError("task_not_found", 404, "Task not found");
export const taskForbidden = () => new ControllerError("task_forbidden", 403, "Unauthorized access to this task");
