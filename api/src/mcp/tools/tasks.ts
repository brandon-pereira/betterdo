import z from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { getListForUser } from "../../controllers/lists.js";
import {
  createTaskForUser,
  getTaskDetailForUser,
  placeTaskForUser,
  resolveNewTaskList,
  updateTaskForUser
} from "../../controllers/tasks.js";
import { ControllerError } from "../../controllers/errors.js";
import { isCustomList } from "../../services/customLists.js";
import { getListWithMemberIds } from "../../services/lists.js";
import { getTaskNotes } from "../../services/tasks.js";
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
  toToolErrorMessage,
  withToolErrors,
  writableListIdSchema
} from "../schemas.js";
import type { Priority } from "@betterdo/shared/types";
import type { McpContext } from "../context.js";

const NOTES_DESCRIPTION = "Notes are HTML; see the server instructions for the supported markup and checklists.";

const NOTES_FIELD_DESCRIPTION =
  'HTML notes. Checklist (subtasks): <ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>Step</p></li></ul>';

const MAX_BATCH_SIZE = 100;

const taskUpdateSchema = z
  .object({
    taskId: taskIdSchema,
    title: taskTitleSchema.optional(),
    isCompleted: z.boolean().optional(),
    priority: prioritySchema.optional(),
    dueDate: calendarDateSchema.nullable().optional(),
    notes: z
      .string()
      .nullable()
      .optional()
      .describe(
        `${NOTES_FIELD_DESCRIPTION} Replaces the existing notes entirely, so start from the current notes (get_task) when editing them.`
      ),
    listId: writableListIdSchema.optional().describe("Move the task to this list."),
    position: z
      .enum(["top", "bottom", "before", "after"])
      .optional()
      .describe("Where to place the task among the incomplete tasks of its (new) list."),
    anchorTaskId: taskIdSchema
      .optional()
      .describe('Required when position is "before" or "after": the task to place this one next to.')
  })
  // Mistakes that don't depend on the tasks themselves are caught before anything is applied
  .superRefine(({ taskId, position, anchorTaskId, ...fields }, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const hasChanges = Object.values(fields).some(value => value !== undefined);
    if (!hasChanges && position === undefined) fail("Provide at least one field to update.");
    if (position === undefined && anchorTaskId !== undefined) {
      fail('anchorTaskId only applies with position "before" or "after".');
    }
    if ((position === "top" || position === "bottom") && anchorTaskId !== undefined) {
      fail(`anchorTaskId does not apply to position "${position}".`);
    }
    if ((position === "before" || position === "after") && anchorTaskId === undefined) {
      fail(`anchorTaskId is required when position is "${position}".`);
    }
    if (anchorTaskId === taskId) fail("A task cannot be positioned relative to itself.");
    if (position !== undefined && fields.isCompleted === true) fail("Completed tasks cannot be positioned.");
  });

interface ListTask {
  id: string;
  title: string;
  listId?: string;
  isCompleted: boolean;
  priority: Priority | null;
  dueDate: Date | null;
  completedAt: Date | null;
  notes?: string | null;
}

export function registerTaskTools(server: McpServer, context: McpContext) {
  const { user } = context;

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
    async ({ listId, includeCompleted = false, includeNotes = false }) =>
      withToolErrors({ listId }, async () => {
        const list = await getListForUser(user, listId, includeCompleted);
        const isSmart = isCustomList(list.id);
        const listTasks: ListTask[] = list.tasks;
        const completedTasks: ListTask[] = list.completedTasks;
        // Smart lists already include notes; other lists only load them when asked
        const notes =
          includeNotes && !isSmart
            ? await getTaskNotes([...listTasks, ...completedTasks].map(task => task.id))
            : undefined;
        const summarize = (task: ListTask) => ({
          ...toTaskSummary({ ...task, listId: task.listId ?? list.id }),
          ...(includeNotes && { notes: (notes ? notes.get(task.id) : task.notes) ?? null })
        });
        return toolResult({
          list: { id: list.id, title: list.title, type: isSmart ? "smart" : list.type },
          tasks: listTasks.map(summarize),
          completedTasks: completedTasks.map(summarize),
          completedTaskCount: includeCompleted ? completedTasks.length : list.additionalTasks
        });
      })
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
    async ({ taskId }) =>
      withToolErrors({ taskId }, async () => {
        const task = await getTaskDetailForUser(user, taskId);
        const list = await getListWithMemberIds(task.listId);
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
          list: { id: task.listId, title: list?.title ?? "" }
        });
      })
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
              notes: z.string().optional().describe(NOTES_FIELD_DESCRIPTION)
            })
          )
          .min(1)
          .max(MAX_BATCH_SIZE)
      }),
      outputSchema: z.object({ tasks: z.array(taskSummarySchema).describe("The created tasks, in input order") }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async ({ tasks: inputs }) => {
      // A batch usually targets the same few lists
      const resolved = new Map<string, ReturnType<typeof resolveNewTaskList>>();
      const resolveList = (listId: string) => {
        if (!resolved.has(listId)) resolved.set(listId, resolveNewTaskList(user, listId));
        return resolved.get(listId)!;
      };

      // Every list is checked before anything is created, so a bad one creates nothing
      const errors: string[] = [];
      const planned = [];
      for (const [index, { title, listId = "inbox", dueDate, priority, notes }] of inputs.entries()) {
        try {
          const { listId: targetListId, defaults } = await resolveList(listId);
          planned.push({
            listId: targetListId,
            fields: {
              ...defaults,
              // Explicit arguments win over smart list defaults.
              ...(dueDate !== undefined && { dueDate: calendarDateToDueDate(dueDate) }),
              ...(priority !== undefined && { priority }),
              ...(notes !== undefined && { notes }),
              title
            }
          });
        } catch (err) {
          errors.push(`tasks[${index}]: ${toToolErrorMessage(err, { listId })}`);
        }
      }
      if (errors.length) return toolError(["No changes were made.", ...errors].join("\n"));

      // Each new task lands on top, so create the last one first.
      const created = [];
      for (const { listId, fields } of planned.toReversed()) {
        created.unshift(await createTaskForUser(context, listId, fields));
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
        "If an update fails, the ones before it stay applied and the rest are skipped; the error says which " +
        `update failed. Malformed updates (e.g. a missing anchorTaskId) fail before any are applied. ${NOTES_DESCRIPTION}`,
      inputSchema: z.object({
        updates: z
          .array(taskUpdateSchema)
          .min(1)
          .max(MAX_BATCH_SIZE)
          .refine(updates => new Set(updates.map(update => update.taskId)).size === updates.length, {
            message: "A task appears more than once. Combine its changes into a single update."
          })
      }),
      outputSchema: z.object({ tasks: z.array(taskSummarySchema).describe("The updated tasks, in input order") }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async ({ updates }) => {
      const updated = [];
      for (const [index, { taskId, position, anchorTaskId, dueDate, ...fields }] of updates.entries()) {
        const changes = {
          ...fields,
          ...(dueDate !== undefined && { dueDate: dueDate === null ? null : calendarDateToDueDate(dueDate) })
        };
        let changedFields = false;
        try {
          let task;
          if (Object.values(changes).some(value => value !== undefined)) {
            task = await updateTaskForUser(context, taskId, changes);
            changedFields = true;
          }
          if (position !== undefined) {
            const placement =
              position === "top" || position === "bottom" ? { position } : { position, anchorTaskId: anchorTaskId! };
            task = await placeTaskForUser(user, taskId, placement);
          }
          updated.push(task!);
        } catch (err) {
          // Unexpected failures (e.g. the database) still report what was already applied
          let message;
          if (err instanceof ControllerError) {
            message = toToolErrorMessage(err, { taskId, listId: fields.listId });
          } else {
            console.error("[api] mcp: update_tasks failed", err);
            message = "Something went wrong saving this update.";
          }
          const applied = [
            updated.length > 0 && `The ${updated.length} update(s) before it were applied.`,
            changedFields && "Its other fields were changed, but it wasn't positioned.",
            updated.length === 0 && !changedFields && "No changes were made."
          ].filter(Boolean);
          return toolError([`updates[${index}] (${taskId}): ${message}`, ...applied].join("\n"));
        }
      }
      return toolResult({ tasks: updated.map(toTaskSummary) });
    }
  );
}
