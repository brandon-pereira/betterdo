import z from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { getListById, isUserAuthorizedToAccessList, resolveListId } from "../../services/lists.js";
import { getCustomListById, isCustomList, modifyTaskForCustomList } from "../../services/customLists.js";
import {
  createTaskWithNotification,
  getTaskById,
  getTaskDetailById,
  getTaskNotes,
  placeTask,
  updateTaskWithNotification
} from "../../services/tasks.js";
import { calendarDateToDueDate } from "../../utils/dueDate.js";
import {
  calendarDateSchema,
  listIdSchema,
  prioritySchema,
  taskDetailSchema,
  taskIdSchema,
  taskListItemSchema,
  taskSummarySchema,
  taskTitleSchema,
  toIsoString,
  toolError,
  toolResult,
  toTaskSummary,
  writableListIdSchema
} from "../schemas.js";
import type { tasks } from "../../schema/task.js";
import type { TaskPlacement } from "../../services/tasks.js";
import type { McpContext } from "../context.js";

const NOTES_DESCRIPTION =
  "Notes are stored as HTML from the app's rich text editor. Plain text or simple HTML (<p>, <ul>, <li>, <strong>) is fine.";

const MAX_BATCH_SIZE = 100;

interface TaskState {
  listId: string;
  isCompleted: boolean;
}

export function registerTaskTools(server: McpServer, { user, notifier }: McpContext) {
  const notifyContext = { notifier, user: { id: user.id, name: user.name } };

  const taskNotFound = (taskId: string) => toolError(`Task "${taskId}" not found.`);
  const listNotFoundMessage = (listId: string) => `List "${listId}" not found. Use get_lists to find valid list IDs.`;
  const listNotFound = (listId: string) => toolError(listNotFoundMessage(listId));
  const batchError = (errors: string[]) => toolError(["No changes were made.", ...errors].join("\n"));

  // Resolves a writable list ID (or "inbox") to a list the user can access,
  // caching lookups since a batch usually targets the same few lists.
  function createListResolver() {
    const cache = new Map<string, Promise<string | null>>();
    return (rawListId: string) => {
      let resolved = cache.get(rawListId);
      if (!resolved) {
        resolved = resolveListId(user.id, rawListId).then(async listId =>
          (await isUserAuthorizedToAccessList({ userId: user.id, listId })) ? listId : null
        );
        cache.set(rawListId, resolved);
      }
      return resolved;
    };
  }

  server.registerTool(
    "get_tasks",
    {
      title: "Get tasks",
      description:
        "Get the tasks in a list, in the user's display order. Completed tasks are excluded unless " +
        "includeCompleted is true. Smart lists return matching tasks from all of the user's lists. " +
        `Set includeNotes to also return each task's notes. ${NOTES_DESCRIPTION}`,
      inputSchema: z.object({
        listId: listIdSchema,
        includeCompleted: z.boolean().optional().describe("Also return completed tasks (default false)."),
        includeNotes: z.boolean().optional().describe("Include each task's notes (default false).")
      }),
      outputSchema: z.object({
        list: z.object({ id: z.string(), title: z.string(), type: z.string() }),
        tasks: z.array(taskListItemSchema),
        completedTasks: z.array(taskListItemSchema).describe("Only populated when includeCompleted is true"),
        completedTaskCount: z.number()
      }),
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    async ({ listId: rawListId, includeCompleted = false, includeNotes = false }) => {
      if (isCustomList(rawListId)) {
        const list = await getCustomListById(rawListId, includeCompleted, { user });
        if (!list) return listNotFound(rawListId);
        const summarize = (task: (typeof list.tasks)[number]) => ({
          ...toTaskSummary(task),
          ...(includeNotes && { notes: task.notes ?? null })
        });
        return toolResult({
          list: { id: list.id, title: list.title, type: "smart" },
          tasks: list.tasks.map(summarize),
          completedTasks: list.completedTasks.map(summarize),
          completedTaskCount: includeCompleted ? list.completedTasks.length : list.additionalTasks
        });
      }

      const listId = await resolveListId(user.id, rawListId);
      const list = await getListById({ userId: user.id, listId, includeCompleted });
      if (!list) return listNotFound(rawListId);

      const notes = includeNotes
        ? await getTaskNotes([...list.tasks, ...list.completedTasks].map(task => task.id))
        : undefined;
      const summarize = (task: (typeof list.tasks)[number]) => ({
        ...toTaskSummary({ ...task, listId: list.id }),
        ...(notes && { notes: notes.get(task.id) ?? null })
      });
      return toolResult({
        list: { id: list.id, title: list.title, type: list.type },
        tasks: list.tasks.map(summarize),
        completedTasks: list.completedTasks.map(summarize),
        completedTaskCount: includeCompleted ? list.completedTasks.length : list.additionalTasks
      });
    }
  );

  server.registerTool(
    "get_task",
    {
      title: "Get task details",
      description: `Get the full details of a task, including notes and who created it. ${NOTES_DESCRIPTION}`,
      inputSchema: z.object({ taskId: taskIdSchema }),
      outputSchema: taskDetailSchema,
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    async ({ taskId }) => {
      const task = await getTaskDetailById(taskId);
      if (!task) return taskNotFound(taskId);

      // getListById doubles as the membership check: non-members get null.
      const list = await getListById({ userId: user.id, listId: task.listId });
      if (!list) return taskNotFound(taskId);

      const { createdBy } = task;
      return toolResult({
        ...toTaskSummary(task),
        notes: task.notes,
        createdAt: toIsoString(task.creationDate),
        updatedAt: toIsoString(task.updatedAt),
        createdBy: createdBy
          ? {
              id: createdBy.id,
              name: `${createdBy.firstName} ${createdBy.lastName}`.trim(),
              email: createdBy.email ?? null
            }
          : null,
        list: { id: list.id, title: list.title }
      });
    }
  );

  server.registerTool(
    "create_tasks",
    {
      title: "Create tasks",
      description:
        "Create one or more tasks. Each task goes to the top of its list (defaults to the inbox), and tasks " +
        "created together keep the order given, so the first task ends up at the very top. Creating in a smart " +
        `list puts the task in the inbox with that list's defaults, e.g. "today" sets the due date to today. ` +
        `If any task is invalid, none are created. Use update_tasks to position tasks elsewhere. ${NOTES_DESCRIPTION}`,
      inputSchema: z.object({
        tasks: z
          .array(
            z.object({
              title: taskTitleSchema,
              listId: listIdSchema.optional(),
              dueDate: calendarDateSchema.optional(),
              priority: prioritySchema.optional(),
              notes: z.string().optional()
            })
          )
          .min(1)
          .max(MAX_BATCH_SIZE)
      }),
      outputSchema: z.object({ tasks: z.array(taskSummarySchema).describe("The created tasks, in input order") }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async ({ tasks: inputs }) => {
      const resolveList = createListResolver();
      const errors: string[] = [];
      const payloads: (typeof tasks.$inferInsert)[] = [];

      for (const [index, { title, listId: rawListId = "inbox", dueDate, priority, notes }] of inputs.entries()) {
        let target: string = rawListId;
        let smartListDefaults: Partial<typeof tasks.$inferInsert> = {};
        if (isCustomList(rawListId)) {
          smartListDefaults = modifyTaskForCustomList(rawListId, {}, { user });
          target = "inbox";
        }

        const listId = await resolveList(target);
        if (!listId) {
          errors.push(`tasks[${index}]: ${listNotFoundMessage(rawListId)}`);
          continue;
        }

        payloads.push({
          ...smartListDefaults,
          // Explicit arguments win over smart list defaults.
          ...(dueDate !== undefined && { dueDate: calendarDateToDueDate(dueDate) }),
          ...(priority !== undefined && { priority }),
          ...(notes !== undefined && { notes }),
          title,
          listId,
          createdById: user.id
        });
      }
      if (errors.length) return batchError(errors);

      // Each new task lands on top, so create the last one first.
      const created = [];
      for (const payload of payloads.toReversed()) {
        created.unshift(await createTaskWithNotification(payload, notifyContext));
      }
      return toolResult({ tasks: created.map(toTaskSummary) });
    }
  );

  server.registerTool(
    "update_tasks",
    {
      title: "Update tasks",
      description:
        "Update one or more tasks. Only the provided fields change. Mark a task done with isCompleted: true, " +
        "which hides it from the default list view. Set dueDate or notes to null to clear them. Pass listId to " +
        "move a task to another list.\n" +
        'Set position to reorder an incomplete task within its list: "top", "bottom", or "before"/"after" ' +
        "anchorTaskId (an incomplete task in the same list). Other tasks keep their relative order. Updates apply " +
        'in array order, so to place several tasks together, position the first and put each next one "after" ' +
        "the previous. Smart lists cannot be reordered; their order follows each task's own list.\n" +
        `If any update is invalid, none are applied. ${NOTES_DESCRIPTION}`,
      inputSchema: z.object({
        updates: z
          .array(
            z.object({
              taskId: taskIdSchema,
              title: taskTitleSchema.optional(),
              isCompleted: z.boolean().optional(),
              priority: prioritySchema.optional(),
              dueDate: calendarDateSchema.nullable().optional(),
              notes: z.string().nullable().optional(),
              listId: writableListIdSchema.optional().describe("Move the task to this list."),
              position: z
                .enum(["top", "bottom", "before", "after"])
                .optional()
                .describe("Where to place the task among the incomplete tasks of its (new) list."),
              anchorTaskId: taskIdSchema
                .optional()
                .describe('Required when position is "before" or "after": the task to place this one next to.')
            })
          )
          .min(1)
          .max(MAX_BATCH_SIZE)
      }),
      outputSchema: z.object({ tasks: z.array(taskSummarySchema).describe("The updated tasks, in input order") }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async ({ updates }) => {
      const resolveList = createListResolver();
      const errors: string[] = [];
      const planned: {
        taskId: string;
        listId: string;
        changes: Partial<typeof tasks.$inferInsert>;
        placement?: TaskPlacement;
      }[] = [];

      // Simulated state of every task seen so far, so each update is validated
      // against the effects of the updates before it. Null means inaccessible.
      const states = new Map<string, TaskState | null>();
      const loadState = async (taskId: string) => {
        if (!states.has(taskId)) {
          const task = await getTaskById(taskId);
          const accessible = task && (await isUserAuthorizedToAccessList({ userId: user.id, listId: task.listId }));
          states.set(taskId, accessible ? { listId: task.listId, isCompleted: task.isCompleted } : null);
        }
        return states.get(taskId) ?? null;
      };

      const seen = new Set<string>();
      for (const [index, update] of updates.entries()) {
        const { taskId, position, anchorTaskId, listId: rawListId, dueDate, ...fields } = update;
        const fail = (message: string) => errors.push(`updates[${index}] (${taskId}): ${message}`);

        if (seen.has(taskId)) {
          fail("Task appears more than once. Combine its changes into a single update.");
          continue;
        }
        seen.add(taskId);

        const current = await loadState(taskId);
        if (!current) {
          fail("Task not found.");
          continue;
        }

        const changes: Partial<typeof tasks.$inferInsert> = {};
        if (fields.title !== undefined) changes.title = fields.title;
        if (fields.isCompleted !== undefined) changes.isCompleted = fields.isCompleted;
        if (fields.priority !== undefined) changes.priority = fields.priority;
        if (fields.notes !== undefined) changes.notes = fields.notes;
        if (dueDate !== undefined) changes.dueDate = dueDate === null ? null : calendarDateToDueDate(dueDate);

        if (rawListId !== undefined) {
          const listId = await resolveList(rawListId);
          if (!listId) {
            fail(listNotFoundMessage(rawListId));
            continue;
          }
          changes.listId = listId;
        }

        if (Object.keys(changes).length === 0 && position === undefined) {
          fail("Provide at least one field to update.");
          continue;
        }

        const next: TaskState = {
          listId: changes.listId ?? current.listId,
          isCompleted: changes.isCompleted ?? current.isCompleted
        };
        states.set(taskId, next);

        let placement: TaskPlacement | undefined;
        if (position === undefined) {
          if (anchorTaskId !== undefined) {
            fail('anchorTaskId only applies with position "before" or "after".');
            continue;
          }
        } else if (next.isCompleted) {
          fail("Completed tasks cannot be positioned.");
          continue;
        } else if (position === "top" || position === "bottom") {
          if (anchorTaskId !== undefined) {
            fail(`anchorTaskId does not apply to position "${position}".`);
            continue;
          }
          placement = { position };
        } else {
          if (anchorTaskId === undefined) {
            fail(`anchorTaskId is required when position is "${position}".`);
            continue;
          }
          if (anchorTaskId === taskId) {
            fail("A task cannot be positioned relative to itself.");
            continue;
          }
          const anchor = await loadState(anchorTaskId);
          if (!anchor || anchor.isCompleted || anchor.listId !== next.listId) {
            fail(`Anchor "${anchorTaskId}" is not an incomplete task in the same list.`);
            continue;
          }
          placement = { position, anchorTaskId };
        }

        planned.push({ taskId, listId: next.listId, changes, placement });
      }
      if (errors.length) return batchError(errors);

      for (const { taskId, listId, changes, placement } of planned) {
        if (Object.keys(changes).length > 0) await updateTaskWithNotification(taskId, changes, notifyContext);
        if (placement) await placeTask(taskId, listId, placement);
      }

      const results = await Promise.all(planned.map(({ taskId }) => getTaskById(taskId)));
      return toolResult({
        tasks: results.map(task => {
          if (!task) throw new Error("Task disappeared during update");
          return toTaskSummary(task);
        })
      });
    }
  );
}
