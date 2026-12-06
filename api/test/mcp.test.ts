import { describe, test, expect, beforeEach, afterEach } from "vitest";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler, type McpHttpHandler } from "@modelcontextprotocol/server";
import createRouter, { type RouterOptions } from "./helpers/createRouter.js";
import { createBetterDoMcpServer } from "../src/mcp/server.js";
import { createAuthInfo, getUserFromAuthInfo } from "../src/mcp/context.js";
import { createList, updateListMembers } from "../src/services/lists.js";
import { createTask, getTaskById } from "../src/services/tasks.js";
import { todayForTimeZone } from "../src/utils/dueDate.js";
import type { ListSummary, TaskSummary } from "../src/mcp/schemas.js";

interface Connection {
  client: Client;
  handler: McpHttpHandler;
}

const connections: Connection[] = [];

// Mirrors routes/mcp.ts: a stateless handler that builds a fresh server per
// request from the user carried in authInfo, driven in-process by a real client.
// The route's token and origin checks are covered in mcp-route.test.ts.
async function connect(router: RouterOptions): Promise<Client> {
  const handler = createMcpHandler(({ authInfo }) =>
    createBetterDoMcpServer({ user: getUserFromAuthInfo(authInfo), notifier: router.notifier })
  );
  const authInfo = createAuthInfo(router.user, { token: "test", clientId: "test", scopes: ["tasks"] });
  const transport = new StreamableHTTPClientTransport(new URL("http://test.local/api/mcp"), {
    fetch: (url, init) => handler.fetch(new Request(url, init), { authInfo })
  });
  const client = new Client({ name: "betterdo-tests", version: "1.0.0" }, { versionNegotiation: { mode: "auto" } });
  await client.connect(transport);
  connections.push({ client, handler });
  return client;
}

async function call<T = Record<string, unknown>>(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) {
    const [content] = result.content as { text: string }[];
    throw new Error(content.text);
  }
  return result.structuredContent as T;
}

async function callExpectingError(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError).toBe(true);
  return (result.content as { text: string }[])[0].text;
}

async function createOne(client: Client, task: Record<string, unknown>) {
  const { tasks } = await call<{ tasks: TaskSummary[] }>(client, "create_tasks", { tasks: [task] });
  return tasks[0];
}

async function updateOne(client: Client, update: Record<string, unknown>) {
  const { tasks } = await call<{ tasks: TaskSummary[] }>(client, "update_tasks", { updates: [update] });
  return tasks[0];
}

async function titlesIn(client: Client, listId: string) {
  const { tasks } = await call<{ tasks: TaskSummary[] }>(client, "get_tasks", { listId });
  return tasks.map(task => task.title);
}

let router: RouterOptions;
let client: Client;

beforeEach(async () => {
  router = await createRouter();
  client = await connect(router);
});

afterEach(async () => {
  for (const { client, handler } of connections.splice(0)) {
    await client.close();
    await handler.close();
  }
});

describe("MCP server", () => {
  test("Advertises the list and task tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map(tool => tool.name).sort()).toEqual(
      ["create_list", "create_tasks", "get_lists", "get_task", "get_tasks", "update_list", "update_tasks"].sort()
    );
    expect(tools.find(tool => tool.name === "get_lists")?.annotations?.readOnlyHint).toBe(true);
  });

  test("Serves the stateless 2026-07-28 protocol", () => {
    expect(client.getNegotiatedProtocolVersion()).toBe("2026-07-28");
  });

  test("Includes today's date in the user's timezone in the instructions", () => {
    expect(client.getInstructions()).toContain(`Today is ${todayForTimeZone(router.user.timeZone)}`);
  });

  test("Explains checklist notes in the instructions", () => {
    const instructions = client.getInstructions();
    expect(instructions).toContain("no separate subtasks");
    expect(instructions).toContain('<ul data-type="taskList"><li data-type="taskItem" data-checked="false">');
  });
});

describe("MCP list tools", () => {
  test("get_lists returns the inbox first with task counts", async () => {
    const done = await createOne(client, { title: "Inbox task" });
    await updateOne(client, { taskId: done.id, isCompleted: true });
    await createOne(client, { title: "Another" });

    const { lists } = await call<{ lists: ListSummary[] }>(client, "get_lists");
    expect(lists[0]).toMatchObject({
      type: "inbox",
      title: "Inbox",
      incompleteTaskCount: 1,
      completedTaskCount: 1,
      memberCount: 1
    });
  });

  test("get_lists includes enabled smart lists after the inbox", async () => {
    const smartRouter = await createRouter();
    smartRouter.user.customLists = { highPriority: true, today: false };
    const smartClient = await connect(smartRouter);

    const { lists } = await call<{ lists: ListSummary[] }>(smartClient, "get_lists");
    expect(lists.map(list => [list.type, list.id])).toEqual([
      ["inbox", lists[0].id],
      ["smart", "highPriority"]
    ]);
  });

  test("create_list creates a list that shows up in get_lists", async () => {
    const created = await call<ListSummary>(client, "create_list", { title: "Groceries", color: "#22c55e" });
    expect(created).toMatchObject({ title: "Groceries", color: "#22c55e", type: "default", memberCount: 1 });

    const { lists } = await call<{ lists: ListSummary[] }>(client, "get_lists");
    expect(lists.map(list => list.id)).toContain(created.id);
  });

  test("create_list rejects invalid input", async () => {
    expect(await callExpectingError(client, "create_list", { title: "  " })).toMatch(/Title is required/);
    expect(await callExpectingError(client, "create_list", { title: "Ok", color: "red" })).toMatch(/hex/);
  });

  test("update_list renames and recolors a list", async () => {
    const list = await createList({ title: "Old", createdById: router.user.id });
    const updated = await call<ListSummary>(client, "update_list", { listId: list.id, title: "New", color: "#000000" });
    expect(updated).toMatchObject({ id: list.id, title: "New", color: "#000000" });
  });

  test("update_list accepts the inbox alias", async () => {
    const updated = await call<ListSummary>(client, "update_list", { listId: "inbox", color: "#111111" });
    expect(updated).toMatchObject({ type: "inbox", color: "#111111" });
  });

  test("update_list refuses smart lists, empty updates and other users' lists", async () => {
    const stranger = await createRouter();
    const strangersList = await createList({ title: "Private", createdById: stranger.user.id });
    const list = await createList({ title: "Mine", createdById: router.user.id });

    expect(await callExpectingError(client, "update_list", { listId: "today", title: "x" })).toMatch(/smart list/);
    expect(await callExpectingError(client, "update_list", { listId: list.id })).toMatch(/at least one/);
    expect(await callExpectingError(client, "update_list", { listId: strangersList.id, title: "Mine now" })).toMatch(
      /not found/
    );
    expect(await callExpectingError(client, "update_list", { listId: "not-a-list", title: "x" })).toMatch(
      /Invalid arguments/
    );
  });
});

describe("MCP task tools", () => {
  test("create_task defaults to the inbox and adds to the top", async () => {
    const first = await createOne(client, { title: "First" });
    const second = await createOne(client, { title: "Second", priority: "high" });
    expect(second).toMatchObject({ title: "Second", priority: "high", isCompleted: false, dueDate: null });

    const { list, tasks } = await call<{ list: { type: string }; tasks: TaskSummary[] }>(client, "get_tasks", {
      listId: "inbox"
    });
    expect(list.type).toBe("inbox");
    expect(tasks.map(task => task.id)).toEqual([second.id, first.id]);
  });

  test("Due dates round-trip as calendar dates stored at local midnight", async () => {
    const task = await createOne(client, { title: "Holiday", dueDate: "2026-12-25" });
    expect(task.dueDate).toBe("2026-12-25");

    // Matches how the app stores due dates (see routes/tasks.ts).
    const stored = await getTaskById(task.id);
    expect(stored!.dueDate).toEqual(new Date(2026, 11, 25));

    const cleared = await updateOne(client, { taskId: task.id, dueDate: null });
    expect(cleared.dueDate).toBeNull();
  });

  test("create_task in a smart list goes to the inbox with that list's defaults", async () => {
    const task = await createOne(client, { title: "Do it today", listId: "today" });
    const { tasks } = await call<{ tasks: TaskSummary[] }>(client, "get_tasks", { listId: "inbox" });

    expect(task.dueDate).toBe(todayForTimeZone(router.user.timeZone));
    expect(tasks.map(t => t.id)).toContain(task.id);

    const explicit = await createOne(client, {
      title: "Explicit date wins",
      listId: "today",
      dueDate: "2030-01-01"
    });
    expect(explicit.dueDate).toBe("2030-01-01");
  });

  test("create_task rejects lists the user is not a member of", async () => {
    const stranger = await createRouter();
    const strangersList = await createList({ title: "Private", createdById: stranger.user.id });
    expect(
      await callExpectingError(client, "create_tasks", { tasks: [{ title: "Sneaky", listId: strangersList.id }] })
    ).toMatch(/not found/);
  });

  test("get_tasks for a smart list spans all of the user's lists", async () => {
    const list = await createList({ title: "Work", createdById: router.user.id });
    const urgent = await createOne(client, {
      title: "Urgent",
      listId: list.id,
      priority: "high"
    });
    await createOne(client, { title: "Not urgent", listId: list.id });

    const result = await call<{ list: { id: string; type: string }; tasks: TaskSummary[] }>(client, "get_tasks", {
      listId: "highPriority"
    });
    expect(result.list).toMatchObject({ id: "highPriority", type: "smart" });
    expect(result.tasks.map(task => [task.id, task.listId])).toEqual([[urgent.id, list.id]]);
  });

  test("get_tasks rejects lists the user is not a member of", async () => {
    const stranger = await createRouter();
    const strangersList = await createList({ title: "Private", createdById: stranger.user.id });
    expect(await callExpectingError(client, "get_tasks", { listId: strangersList.id })).toMatch(/not found/);
  });

  test("get_task returns notes, creator and list", async () => {
    const list = await createList({ title: "Projects", createdById: router.user.id });
    const task = await createOne(client, {
      title: "Write spec",
      listId: list.id,
      notes: "<p>Outline first</p>"
    });

    const detail = await call(client, "get_task", { taskId: task.id });
    expect(detail).toMatchObject({
      id: task.id,
      title: "Write spec",
      notes: "<p>Outline first</p>",
      list: { id: list.id, title: "Projects" },
      createdBy: { id: router.user.id, name: router.user.name, email: router.user.email }
    });
  });

  test("Completing a task hides it from the default view", async () => {
    const task = await createOne(client, { title: "Finish me" });

    const completed = await updateOne(client, { taskId: task.id, isCompleted: true });
    expect(completed.isCompleted).toBe(true);
    expect(completed.completedAt).not.toBeNull();

    const defaultView = await call<{ tasks: TaskSummary[]; completedTasks: TaskSummary[]; completedTaskCount: number }>(
      client,
      "get_tasks",
      { listId: "inbox" }
    );
    expect(defaultView.tasks.map(t => t.id)).not.toContain(task.id);
    expect(defaultView.completedTasks).toEqual([]);
    expect(defaultView.completedTaskCount).toBe(1);

    const withCompleted = await call<{ completedTasks: TaskSummary[] }>(client, "get_tasks", {
      listId: "inbox",
      includeCompleted: true
    });
    expect(withCompleted.completedTasks.map(t => t.id)).toEqual([task.id]);

    const reopened = await updateOne(client, { taskId: task.id, isCompleted: false });
    expect(reopened.completedAt).toBeNull();
  });

  test("update_task edits fields and moves tasks between lists", async () => {
    const list = await createList({ title: "Someday", createdById: router.user.id });
    const task = await createOne(client, { title: "Draft", notes: "old" });

    const updated = await updateOne(client, {
      taskId: task.id,
      title: "Final",
      priority: "low",
      notes: null,
      listId: list.id
    });
    expect(updated).toMatchObject({ title: "Final", priority: "low", listId: list.id });
    expect((await getTaskById(task.id))!.notes).toBeNull();

    const { tasks } = await call<{ tasks: TaskSummary[] }>(client, "get_tasks", { listId: list.id });
    expect(tasks.map(t => t.id)).toEqual([task.id]);
  });

  test("update_task refuses moving a task into another user's list", async () => {
    const stranger = await createRouter();
    const strangersList = await createList({ title: "Private", createdById: stranger.user.id });
    const task = await createOne(client, { title: "Stay put" });

    expect(
      await callExpectingError(client, "update_tasks", { updates: [{ taskId: task.id, listId: strangersList.id }] })
    ).toContain(`List "${strangersList.id}" not found.`);
    expect((await getTaskById(task.id))!.listId).not.toBe(strangersList.id);
  });

  test("create_tasks creates several tasks on top of their lists in the given order", async () => {
    const list = await createList({ title: "Errands", createdById: router.user.id });
    await createOne(client, { title: "Existing" });

    const { tasks } = await call<{ tasks: TaskSummary[] }>(client, "create_tasks", {
      tasks: [
        { title: "One" },
        { title: "Elsewhere", listId: list.id, priority: "high" },
        { title: "Two", listId: "today" }
      ]
    });
    expect(tasks.map(task => task.title)).toEqual(["One", "Elsewhere", "Two"]);
    expect(tasks[1]).toMatchObject({ listId: list.id, priority: "high" });
    expect(tasks[2].dueDate).toBe(todayForTimeZone(router.user.timeZone));

    expect(await titlesIn(client, "inbox")).toEqual(["One", "Two", "Existing"]);
    expect(await titlesIn(client, list.id)).toEqual(["Elsewhere"]);
  });

  test("create_tasks creates nothing when any task is invalid", async () => {
    const stranger = await createRouter();
    const strangersList = await createList({ title: "Private", createdById: stranger.user.id });

    const error = await callExpectingError(client, "create_tasks", {
      tasks: [{ title: "Fine" }, { title: "Sneaky", listId: strangersList.id }]
    });
    expect(error).toContain("No changes were made");
    expect(error).toContain("tasks[1]");
    expect(await titlesIn(client, "inbox")).toEqual([]);
  });

  test("get_tasks includes notes only when requested", async () => {
    await createOne(client, { title: "With notes", notes: "<p>Hi</p>", priority: "high" });
    await createOne(client, { title: "Without notes" });

    const plain = await call<{ tasks: (TaskSummary & { notes?: string | null })[] }>(client, "get_tasks", {
      listId: "inbox"
    });
    expect(plain.tasks.every(task => !("notes" in task))).toBe(true);

    const withNotes = await call<{ tasks: (TaskSummary & { notes?: string | null })[] }>(client, "get_tasks", {
      listId: "inbox",
      includeNotes: true
    });
    expect(withNotes.tasks.map(task => [task.title, task.notes])).toEqual([
      ["Without notes", null],
      ["With notes", "<p>Hi</p>"]
    ]);

    const smart = await call<{ tasks: (TaskSummary & { notes?: string | null })[] }>(client, "get_tasks", {
      listId: "highPriority",
      includeNotes: true
    });
    expect(smart.tasks.map(task => task.notes)).toEqual(["<p>Hi</p>"]);
  });

  test("update_tasks applies several updates at once", async () => {
    const list = await createList({ title: "Someday", createdById: router.user.id });
    const a = await createOne(client, { title: "A" });
    const b = await createOne(client, { title: "B" });

    const { tasks } = await call<{ tasks: TaskSummary[] }>(client, "update_tasks", {
      updates: [
        { taskId: a.id, isCompleted: true },
        { taskId: b.id, listId: list.id, dueDate: "2030-01-01" }
      ]
    });
    expect(tasks).toMatchObject([
      { id: a.id, isCompleted: true },
      { id: b.id, listId: list.id, dueDate: "2030-01-01" }
    ]);
  });

  test("update_tasks moves tasks without listing every task", async () => {
    const list = await createList({ title: "Errands", createdById: router.user.id });
    const { tasks } = await call<{ tasks: TaskSummary[] }>(client, "create_tasks", {
      tasks: ["A", "B", "C", "D", "E"].map(title => ({ title, listId: list.id }))
    });
    const [a, b, c, d, e] = tasks;
    const done = await createOne(client, { title: "Done", listId: list.id });
    await updateOne(client, { taskId: done.id, isCompleted: true });

    await updateOne(client, { taskId: a.id, position: "bottom" });
    expect(await titlesIn(client, list.id)).toEqual(["B", "C", "D", "E", "A"]);

    await updateOne(client, { taskId: e.id, position: "top" });
    expect(await titlesIn(client, list.id)).toEqual(["E", "B", "C", "D", "A"]);

    // Group several tasks: position the first, then chain "after".
    await call(client, "update_tasks", {
      updates: [
        { taskId: d.id, position: "before", anchorTaskId: b.id },
        { taskId: a.id, position: "after", anchorTaskId: d.id }
      ]
    });
    expect(await titlesIn(client, list.id)).toEqual(["E", "D", "A", "B", "C"]);

    await updateOne(client, { taskId: c.id, position: "after", anchorTaskId: e.id, title: "C!" });
    expect(await titlesIn(client, list.id)).toEqual(["E", "C!", "D", "A", "B"]);
  });

  test("update_tasks can move a task into another list at a position", async () => {
    const list = await createList({ title: "Work", createdById: router.user.id });
    const { tasks } = await call<{ tasks: TaskSummary[] }>(client, "create_tasks", {
      tasks: [{ title: "X", listId: list.id }, { title: "Y", listId: list.id }, { title: "Moving" }]
    });
    const [x, , moving] = tasks;

    await updateOne(client, { taskId: moving.id, listId: list.id, position: "after", anchorTaskId: x.id });
    expect(await titlesIn(client, list.id)).toEqual(["X", "Moving", "Y"]);
  });

  test("update_tasks works on the inbox and shared lists", async () => {
    const first = await createOne(client, { title: "First" });
    await createOne(client, { title: "Second" });
    await updateOne(client, { taskId: first.id, position: "top" });
    expect(await titlesIn(client, "inbox")).toEqual(["First", "Second"]);

    const owner = await createRouter();
    const shared = await createList({ title: "Shared", createdById: owner.user.id });
    await updateListMembers(shared.id, [owner.user.id, router.user.id]);
    const [x] = await createTask({ title: "X", listId: shared.id, createdById: owner.user.id });
    await createTask({ title: "Y", listId: shared.id, createdById: owner.user.id });
    await updateOne(client, { taskId: x.id, position: "top" });
    expect(await titlesIn(client, shared.id)).toEqual(["X", "Y"]);
  });

  test("update_tasks rejects invalid positions", async () => {
    const list = await createList({ title: "Chores", createdById: router.user.id });
    const a = await createOne(client, { title: "A", listId: list.id });
    const b = await createOne(client, { title: "B", listId: list.id });
    const done = await createOne(client, { title: "Done", listId: list.id });
    await updateOne(client, { taskId: done.id, isCompleted: true });
    const other = await createOne(client, { title: "Elsewhere" });

    const update = (updates: Record<string, unknown>[]) => callExpectingError(client, "update_tasks", { updates });
    expect(await update([{ taskId: a.id, position: "after" }])).toMatch(/anchorTaskId is required/);
    expect(await update([{ taskId: a.id, position: "top", anchorTaskId: b.id }])).toMatch(/does not apply/);
    expect(await update([{ taskId: a.id, title: "x", anchorTaskId: b.id }])).toMatch(/only applies/);
    expect(await update([{ taskId: a.id, position: "after", anchorTaskId: a.id }])).toMatch(/itself/);
    expect(await update([{ taskId: a.id, position: "after", anchorTaskId: done.id }])).toMatch(/not an incomplete/);
    expect(await update([{ taskId: a.id, position: "after", anchorTaskId: other.id }])).toMatch(/not an incomplete/);
    expect(await update([{ taskId: done.id, position: "top" }])).toMatch(/Completed tasks cannot be positioned/);
    expect(await update([{ taskId: a.id, isCompleted: true, position: "top" }])).toMatch(/Completed tasks/);
    expect(await update([{ taskId: a.id }])).toMatch(/at least one/);
    expect(
      await update([
        { taskId: a.id, title: "x" },
        { taskId: a.id, position: "top" }
      ])
    ).toMatch(/more than once/);

    // A malformed update stops the whole batch before anything is applied.
    const malformed = await update([
      { taskId: a.id, title: "Renamed" },
      { taskId: b.id, position: "after" }
    ]);
    expect(malformed).toMatch(/anchorTaskId is required/);
    expect(await titlesIn(client, list.id)).toEqual(["B", "A"]);
  });

  test("update_tasks stops at the first update that fails, keeping the ones before it", async () => {
    const list = await createList({ title: "Chores", createdById: router.user.id });
    const a = await createOne(client, { title: "A", listId: list.id });
    const b = await createOne(client, { title: "B", listId: list.id });
    const other = await createOne(client, { title: "Elsewhere" });
    const update = (updates: Record<string, unknown>[]) => callExpectingError(client, "update_tasks", { updates });

    const error = await update([
      { taskId: a.id, title: "Renamed" },
      { taskId: b.id, position: "after", anchorTaskId: other.id },
      { taskId: other.id, title: "Skipped" }
    ]);
    expect(error).toContain(`updates[1] (${b.id})`);
    expect(error).toMatch(/not an incomplete/);
    expect(error).toContain("The 1 update(s) before it were applied.");
    expect(await titlesIn(client, list.id)).toEqual(["B", "Renamed"]);
    expect((await getTaskById(other.id))!.title).toBe("Elsewhere");

    // A failed position after the task's own fields changed says so
    const partial = await update([{ taskId: b.id, title: "B!", position: "after", anchorTaskId: other.id }]);
    expect(partial).toContain("Its other fields were changed, but it wasn't positioned.");
    expect((await getTaskById(b.id))!.title).toBe("B!");

    expect(await update([{ taskId: other.id, position: "after", anchorTaskId: a.id }])).toContain(
      "No changes were made."
    );
  });

  test("update_tasks validates anchors against earlier updates in the batch", async () => {
    const list = await createList({ title: "Work", createdById: router.user.id });
    const anchor = await createOne(client, { title: "Anchor" });
    const moving = await createOne(client, { title: "Moving" });

    // The anchor only joins the list in the first update.
    await call(client, "update_tasks", {
      updates: [
        { taskId: anchor.id, listId: list.id },
        { taskId: moving.id, listId: list.id, position: "before", anchorTaskId: anchor.id }
      ]
    });
    expect(await titlesIn(client, list.id)).toEqual(["Moving", "Anchor"]);
  });

  test("Tasks in other users' lists are not accessible", async () => {
    const stranger = await createRouter();
    const strangersList = await createList({ title: "Private", createdById: stranger.user.id });
    const [secret] = await createTask({ title: "Secret", listId: strangersList.id, createdById: stranger.user.id });

    expect(await callExpectingError(client, "get_task", { taskId: secret.id })).toMatch(/not found/);
    expect(
      await callExpectingError(client, "update_tasks", { updates: [{ taskId: secret.id, title: "Mine" }] })
    ).toMatch(/not found/);
    expect((await getTaskById(secret.id))!.title).toBe("Secret");
  });

  test("Shared list members can manage tasks and others are notified", async () => {
    const list = await createList({ title: "Household", createdById: router.user.id });
    const member = await createRouter();
    await updateListMembers(list.id, [router.user.id, member.user.id]);
    const memberClient = await connect(member);

    const task = await createOne(memberClient, { title: "Buy milk", listId: list.id });
    await updateOne(client, { taskId: task.id, isCompleted: true });

    // Each actor's notifier pings the *other* members of the shared list.
    expect(member.notifier.send).toHaveBeenCalledWith(
      router.user.id,
      expect.objectContaining({ title: expect.stringContaining("added Buy milk to Household") })
    );
    expect(router.notifier.send).toHaveBeenCalledWith(
      member.user.id,
      expect.objectContaining({ title: expect.stringContaining("completed Buy milk in Household") })
    );
  });
});
