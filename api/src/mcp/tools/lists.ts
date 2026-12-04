import z from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { createListForUser, getListsOverview, updateListForUser } from "../../controllers/lists.js";
import type { CustomListId } from "../../services/customLists.js";
import {
  colorSchema,
  listIdSchema,
  listSummarySchema,
  listTitleSchema,
  toolResult,
  withToolErrors,
  type ListSummary
} from "../schemas.js";
import type { McpContext } from "../context.js";

interface ListLike {
  id: string;
  title: string;
  /** Smart lists use their own ID as their type */
  type: "inbox" | "default" | CustomListId;
  color: string;
  tasks: unknown[];
  additionalTasks?: number;
  members: unknown[];
}

const toListSummary = (list: ListLike): ListSummary => ({
  id: list.id,
  title: list.title,
  type: list.type === "inbox" || list.type === "default" ? list.type : "smart",
  color: list.color,
  incompleteTaskCount: list.tasks.length,
  completedTaskCount: list.additionalTasks ?? 0,
  memberCount: list.members.length
});

export function registerListTools(server: McpServer, { user }: McpContext) {
  server.registerTool(
    "get_lists",
    {
      title: "Get lists",
      description:
        "List all of the user's lists: their inbox, enabled smart lists (computed views such as Today or High " +
        "Priority), and their own and shared lists. Use the returned IDs with get_tasks.",
      outputSchema: z.object({ lists: z.array(listSummarySchema) }),
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    async () => toolResult({ lists: (await getListsOverview(user)).map(toListSummary) })
  );

  server.registerTool(
    "create_list",
    {
      title: "Create list",
      description: "Create a new list owned by the user.",
      inputSchema: z.object({
        title: listTitleSchema,
        color: colorSchema.optional()
      }),
      outputSchema: listSummarySchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async ({ title, color }) => {
      const list = await createListForUser(user, { title, color });
      return toolResult({
        id: list.id,
        title: list.title,
        type: list.type,
        color: list.color,
        incompleteTaskCount: 0,
        completedTaskCount: 0,
        memberCount: 1
      } satisfies ListSummary);
    }
  );

  server.registerTool(
    "update_list",
    {
      title: "Update list",
      description: "Rename a list or change its color. Smart lists cannot be modified.",
      inputSchema: z
        .object({
          listId: listIdSchema,
          title: listTitleSchema.optional(),
          color: colorSchema.optional()
        })
        .refine(({ title, color }) => title !== undefined || color !== undefined, {
          message: "Provide at least one of title or color to update."
        }),
      outputSchema: listSummarySchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async ({ listId, title, color }) =>
      withToolErrors({ listId }, async () => {
        const list = await updateListForUser(user, listId, {
          ...(title !== undefined && { title }),
          ...(color !== undefined && { color })
        });
        if (!list) throw new Error("List disappeared during update");
        return toolResult(toListSummary(list));
      })
  );
}
