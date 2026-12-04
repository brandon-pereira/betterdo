import { isUserAuthorizedToAccessList, resolveListId } from "../services/lists.js";
import { isCustomList, modifyTaskForCustomList } from "../services/customLists.js";
import {
  createTaskWithNotification,
  deleteTaskWithNotification,
  getTaskDetailById,
  getTaskForUser,
  placeTask,
  TaskPlacementError,
  updateTaskWithNotification
} from "../services/tasks.js";
import { ControllerError, listNotFound, taskForbidden, taskNotFound } from "./errors.js";
import { toNotifyContext } from "./context.js";
import type { tasks } from "../schema/task.js";
import type { TaskPlacement } from "../services/tasks.js";
import type { ControllerContext, ControllerUser } from "./context.js";

type TaskFields = Omit<Partial<typeof tasks.$inferInsert>, "listId" | "createdById">;

/** Loads a task the user can access, by being a member of its list. */
async function getAccessibleTask(user: ControllerUser, taskId: string) {
  const found = await getTaskForUser(taskId, user.id);
  if (!found) throw taskNotFound();
  if (!found.isMember) throw taskForbidden();
  return found.task;
}

export async function getTaskDetailForUser(user: ControllerUser, taskId: string) {
  const task = await getTaskDetailById(taskId);
  if (!task) throw taskNotFound();
  if (!(await isUserAuthorizedToAccessList({ userId: user.id, listId: task.listId }))) throw taskForbidden();
  return task;
}

/**
 * Where a new task goes: a list the user can access, by ID or as "inbox". Smart
 * lists put the task in the inbox, with `defaults` such as today's due date.
 */
export async function resolveNewTaskList(user: ControllerUser, rawListId: string) {
  const defaults = isCustomList(rawListId) ? modifyTaskForCustomList(rawListId, {}, { user }) : {};
  const listId = await resolveListId(user.id, isCustomList(rawListId) ? "inbox" : rawListId);
  if (!(await isUserAuthorizedToAccessList({ userId: user.id, listId }))) throw listNotFound();
  return { listId, defaults };
}

/** Creates a task in a list from `resolveNewTaskList`. */
export function createTaskForUser(context: ControllerContext, listId: string, fields: TaskFields & { title: string }) {
  return createTaskWithNotification({ ...fields, listId, createdById: context.user.id }, toNotifyContext(context));
}

/** `updates.listId` moves the task, to a list by ID or "inbox", which the user also needs access to. */
export async function updateTaskForUser(
  context: ControllerContext,
  taskId: string,
  updates: TaskFields & { listId?: string }
) {
  const { user } = context;
  const task = await getAccessibleTask(user, taskId);
  const listId = updates.listId && (await resolveListId(user.id, updates.listId));
  if (listId && listId !== task.listId && !(await isUserAuthorizedToAccessList({ userId: user.id, listId }))) {
    throw listNotFound();
  }
  return updateTaskWithNotification(task, { ...updates, ...(listId && { listId }) }, toNotifyContext(context));
}

export async function deleteTaskForUser(context: ControllerContext, taskId: string) {
  const task = await getAccessibleTask(context.user, taskId);
  return deleteTaskWithNotification(task, toNotifyContext(context));
}

/** Moves an incomplete task within its list's incomplete tasks. */
export async function placeTaskForUser(user: ControllerUser, taskId: string, placement: TaskPlacement) {
  const task = await getAccessibleTask(user, taskId);
  if (task.isCompleted) {
    throw new ControllerError("task_completed", 400, "Completed tasks cannot be positioned.");
  }
  try {
    await placeTask(task.id, task.listId, placement);
  } catch (err) {
    if (err instanceof TaskPlacementError) throw new ControllerError("invalid_position", 400, err.message);
    throw err;
  }
  return task;
}
