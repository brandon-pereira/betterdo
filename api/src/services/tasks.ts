import { and, eq, getColumns, inArray, sql } from "drizzle-orm";
import z from "zod";
import { db } from "../db.js";
import { tasks } from "../schema/task.js";
import { listMembers } from "../schema/list.js";
import { notifyAboutSharedList } from "../helpers/notify.js";
import { getListForNotifications } from "./lists.js";
import type { Notifier } from "../notifier.js";

export function getTasks({ listId }: { listId: string }) {
  return db.query.tasks.findMany({
    where: { listId }
  });
}

export function updateTask(taskId: string, updates: Partial<typeof tasks.$inferInsert>) {
  return db.update(tasks).set(updates).where(eq(tasks.id, taskId)).returning();
}

export async function createTask(payload: typeof tasks.$inferInsert) {
  // New tasks go to the top of the list (matches v1 behavior).
  // Shift existing tasks down, then insert the new task at position 0.
  await db
    .update(tasks)
    .set({ position: sql`${tasks.position} + 1` })
    .where(eq(tasks.listId, payload.listId));

  return db
    .insert(tasks)
    .values({ ...payload, position: 0 })
    .returning();
}

// Two parameters per row; keeps each statement well under Postgres' 65,535 parameter limit
const POSITION_BATCH_SIZE = 1000;

// Gives the tasks positions matching their order, only writing the ones that change.
async function writeTaskOrder(listId: string, taskIds: string[], currentPositions: Map<string, number>) {
  const changed = taskIds.flatMap((id, position) => (currentPositions.get(id) === position ? [] : [{ id, position }]));
  if (changed.length === 0) return;

  await db.transaction(async tx => {
    for (let i = 0; i < changed.length; i += POSITION_BATCH_SIZE) {
      const batch = changed.slice(i, i + POSITION_BATCH_SIZE);
      const ids = batch.map(({ id }) => id);
      const cases = batch.map(({ id, position }) => sql`when ${id} then ${position}::integer`);
      await tx
        .update(tasks)
        .set({ position: sql`case ${tasks.id} ${sql.join(cases, sql` `)} end` })
        .where(and(eq(tasks.listId, listId), inArray(tasks.id, ids)));
    }
  });
}

export async function reorderTasks(listId: string, taskIds: string[]) {
  // Only incomplete tasks are reorderable in the UI; completed tasks are shown
  // in a separate, non-sortable section and are never part of `taskIds`.
  const currentTasks = await db.query.tasks.findMany({
    where: { listId, isCompleted: false },
    columns: { id: true, position: true }
  });
  const currentPositions = new Map(currentTasks.map(t => [t.id, t.position]));

  // Validate: the same tasks, each exactly once (no injection, removal or duplicates)
  if (
    taskIds.length !== currentTasks.length ||
    new Set(taskIds).size !== taskIds.length ||
    taskIds.some(id => !currentPositions.has(id))
  ) {
    throw new Error("Invalid modification of tasks");
  }

  await writeTaskOrder(listId, taskIds, currentPositions);
}

export type TaskPlacement =
  { position: "top" | "bottom"; anchorTaskId?: undefined } | { position: "before" | "after"; anchorTaskId: string };

// Moves one incomplete task within its list's incomplete tasks, leaving the
// relative order of every other task untouched.
export async function placeTask(taskId: string, listId: string, { position, anchorTaskId }: TaskPlacement) {
  const currentTasks = await db.query.tasks.findMany({
    where: { listId, isCompleted: false },
    orderBy: { position: "asc" },
    columns: { id: true, position: true }
  });
  const currentPositions = new Map(currentTasks.map(t => [t.id, t.position]));
  if (!currentPositions.has(taskId)) throw new Error("Task is not an incomplete task in this list");
  const order = currentTasks.map(t => t.id).filter(id => id !== taskId);

  let index = position === "top" ? 0 : order.length;
  if (anchorTaskId !== undefined) {
    const anchorIndex = order.indexOf(anchorTaskId);
    if (anchorIndex === -1) throw new Error("Anchor task is not an incomplete task in this list");
    index = position === "before" ? anchorIndex : anchorIndex + 1;
  }

  order.splice(index, 0, taskId);
  // The order comes straight from the list, so it doesn't need reorderTasks' validation
  await writeTaskOrder(listId, order, currentPositions);
}

export async function getTaskNotes(taskIds: string[]) {
  if (taskIds.length === 0) return new Map<string, string | null>();
  const rows = await db.select({ id: tasks.id, notes: tasks.notes }).from(tasks).where(inArray(tasks.id, taskIds));
  return new Map(rows.map(row => [row.id, row.notes]));
}

export function getTaskById(taskId: string) {
  return db.query.tasks.findFirst({
    where: { id: taskId }
  });
}

type TaskRow = typeof tasks.$inferSelect;

// The task, and whether the user can access it (is a member of its list), in one query.
export async function getTaskForUser(taskId: string, userId: string) {
  // Malformed IDs would otherwise make Postgres throw on the uuid column
  if (!z.uuid().safeParse(taskId).success) {
    return undefined;
  }
  const [row] = await db
    .select({ task: getColumns(tasks), memberId: listMembers.userId })
    .from(tasks)
    .leftJoin(listMembers, and(eq(listMembers.listId, tasks.listId), eq(listMembers.userId, userId)))
    .where(eq(tasks.id, taskId))
    .limit(1);
  return row && { task: row.task, isMember: row.memberId !== null };
}

async function getAccessibleTask(taskId: string, userId: string, loadedTask?: TaskRow) {
  if (loadedTask) {
    return loadedTask;
  }
  const result = await getTaskForUser(taskId, userId);
  if (!result) throw new Error("Invalid Task ID");
  if (!result.isMember) throw new Error("User is not authorized to access task");
  return result.task;
}

// Populated detail view of a task, matching the shape the app expects
// (createdBy as a user profile object, creationDate instead of createdAt).
// Mirrors the custom-lists task shape so the Edit Task modal's CreatorBlock
// renders consistently.
export async function getTaskDetailById(taskId: string) {
  const task = await db.query.tasks.findFirst({
    where: { id: taskId },
    with: {
      createdBy: {
        columns: { id: true, email: true, name: true, image: true }
      }
    }
  });

  if (!task) {
    return undefined;
  }

  const { createdAt, createdBy, ...rest } = task;
  const name = createdBy?.name ?? "";

  return {
    ...rest,
    creationDate: createdAt,
    createdBy: createdBy
      ? {
          id: createdBy.id,
          email: createdBy.email ?? undefined,
          firstName: name.split(" ")[0] ?? "",
          lastName: name.split(" ").slice(1).join(" "),
          profilePicture: createdBy.image ?? undefined
        }
      : undefined
  };
}

function deleteTask(taskId: string) {
  return db.delete(tasks).where(eq(tasks.id, taskId)).returning();
}

// Notification-aware versions that mirror v1 controller behavior

interface NotifyContext {
  notifier: Notifier;
  user: { id: string; name: string };
}

export async function createTaskWithNotification(payload: typeof tasks.$inferInsert, context: NotifyContext) {
  // Offline clients choose the task id and may replay a create that already
  // went through, so hand back the original rather than inserting (and notifying) twice.
  if (payload.id) {
    const existing = await getTaskById(payload.id);
    if (existing) {
      if (existing.createdById !== payload.createdById) {
        throw new Error("Task ID is already in use");
      }
      return existing;
    }
  }
  const [[task], list] = await Promise.all([createTask(payload), getListForNotifications(payload.listId)]);
  if (list) {
    notifyAboutSharedList(`${context.user.name} added ${task.title} to ${list.title}.`, list, context);
  }
  return task;
}

/**
 * Updates a task and notifies the rest of a shared list. Pass `loadedTask` when the
 * caller has already loaded the task and checked the user can access it.
 */
export async function updateTaskWithNotification(
  taskId: string,
  updates: Partial<typeof tasks.$inferInsert>,
  context: NotifyContext,
  loadedTask?: TaskRow
) {
  const existingTask = await getAccessibleTask(taskId, context.user.id, loadedTask);

  const isCompleting = updates.isCompleted === true && !existingTask.isCompleted;
  if (updates.isCompleted !== undefined && existingTask.isCompleted !== updates.isCompleted) {
    // Stamp completion time when transitioning incomplete -> complete, and
    // clear it when re-opening a task
    updates.completedAt = updates.isCompleted ? new Date() : null;
  }

  const [[updatedTask], list] = await Promise.all([
    updateTask(taskId, updates),
    getListForNotifications(existingTask.listId)
  ]);

  if (list) {
    const title = isCompleting
      ? `${context.user.name} completed ${existingTask.title} in ${list.title}.`
      : `${context.user.name} updated ${updatedTask.title} in ${list.title}.`;
    notifyAboutSharedList(title, list, context);
  }

  return updatedTask;
}

/** Deletes a task and notifies the rest of a shared list. See `updateTaskWithNotification` for `loadedTask`. */
export async function deleteTaskWithNotification(taskId: string, context: NotifyContext, loadedTask?: TaskRow) {
  const existingTask = await getAccessibleTask(taskId, context.user.id, loadedTask);

  const [[deletedTask], list] = await Promise.all([deleteTask(taskId), getListForNotifications(existingTask.listId)]);

  if (list) {
    notifyAboutSharedList(`${context.user.name} deleted ${deletedTask.title} from ${list.title}.`, list, context);
  }

  return { success: true };
}
