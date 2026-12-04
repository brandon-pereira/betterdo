import { Hono } from "hono";
import { startOfDay } from "date-fns";
import { zValidator } from "@hono/zod-validator";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import {
  createTaskForUser,
  deleteTaskForUser,
  getTaskDetailForUser,
  resolveNewTaskList,
  updateTaskForUser
} from "../controllers/tasks.js";
import { getNotifier } from "../notifier.js";
import { createTaskSchema, updateTaskSchema } from "../validators/tasks.js";
import { timezone } from "../utils/timezone.js";
import { handleApiError } from "../utils/handleApiError.js";
import { validationErrorHook } from "../utils/validationErrorHook.js";
import type { tasks } from "../schema/task.js";

const tasksApi = new Hono();
tasksApi.onError(handleApiError);

tasksApi.get("/:id", authMiddleware, async c => {
  return c.json(await getTaskDetailForUser(c.get("user"), c.req.param("id")));
});

tasksApi.put("/", authMiddleware, zValidator("json", createTaskSchema, validationErrorHook), async c => {
  const user = c.get("user");
  const { listId: rawListId, dueDate, ...taskData } = c.req.valid("json");
  const { listId, defaults } = await resolveNewTaskList(user, rawListId);
  const newTask = await createTaskForUser({ user, notifier: getNotifier() }, listId, {
    ...taskData,
    // Normalize a client-supplied dueDate to the user's timezone at start of day
    ...(dueDate && typeof dueDate === "string" && { dueDate: startOfDay(timezone(new Date(dueDate), user.timeZone)) }),
    // Smart lists (e.g. "today") set their own fields
    ...defaults
  });
  return c.json(newTask);
});

tasksApi.post("/:taskId", authMiddleware, zValidator("json", updateTaskSchema, validationErrorHook), async c => {
  const user = c.get("user");
  const { dueDate, ...rest } = c.req.valid("json");
  const updates: Partial<typeof tasks.$inferInsert> = { ...rest };
  // Convert a client-supplied dueDate to the user's timezone, matching v1
  // (controllers/tasks.ts:111). Explicit null clears the dueDate.
  if (dueDate === null) {
    updates.dueDate = null;
  } else if (dueDate && typeof dueDate === "string") {
    updates.dueDate = timezone(new Date(dueDate), user.timeZone);
  }
  return c.json(await updateTaskForUser({ user, notifier: getNotifier() }, c.req.param("taskId"), updates));
});

tasksApi.delete("/:id", authMiddleware, async c => {
  return c.json(await deleteTaskForUser({ user: c.get("user"), notifier: getNotifier() }, c.req.param("id")));
});

export default tasksApi;
