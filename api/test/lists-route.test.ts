import { describe, test, expect, vi, beforeAll } from "vitest";
import createRouter, { type RouterOptions } from "./helpers/createRouter.js";
import { createList, getListById, updateListMembers } from "../src/services/lists.js";
import { createTask } from "../src/services/tasks.js";

let router: RouterOptions;

// Route tests sign in as the test user instead of looking up a real session.
vi.mock("../src/middlewares/authMiddleware.js", async () => {
  const { createMiddleware } = await import("hono/factory");
  return {
    authMiddleware: createMiddleware(async (c, next) => {
      c.set("user", router.user);
      return next();
    })
  };
});

const { default: listsApi } = await import("../src/routes/lists.js");

const sendToListsApi = (method: string, path: string, body?: unknown) =>
  listsApi.request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });

interface ListBody {
  id: string;
  title: string;
  type: string;
  color: string;
  tasks: { id: string }[];
  completedTasks: unknown[];
  additionalTasks: number;
  members: { id: string }[];
}

const json = async <T = ListBody>(res: Response | Promise<Response>) => (await (await res).json()) as T;

let strangersListId: string;

beforeAll(async () => {
  router = await createRouter();
  const stranger = await createRouter();
  strangersListId = (await createList({ title: "Theirs", createdById: stranger.user.id })).id;
});

describe("Lists route", () => {
  test("Lists the inbox first, then enabled smart lists, then other lists", async () => {
    await createList({ title: "Groceries", createdById: router.user.id });
    const customLists = router.user.customLists;
    router.user.customLists = { highPriority: true, today: true };
    try {
      const lists = await json<ListBody[]>(sendToListsApi("GET", "/"));
      expect(lists.map(list => list.type)).toEqual(["inbox", "highPriority", "today", "default"]);
      expect(lists[0].members.map(member => member.id)).toEqual([router.user.id]);
    } finally {
      router.user.customLists = customLists;
    }
  });

  test("Gets lists by ID, the inbox alias and smart list IDs", async () => {
    const list = await createList({ title: "Work", createdById: router.user.id });
    const byId = await sendToListsApi("GET", `/${list.id}`);
    expect(byId.status).toBe(200);
    expect((await json(byId)).title).toBe("Work");
    expect((await json(sendToListsApi("GET", "/inbox"))).type).toBe("inbox");
    expect((await json(sendToListsApi("GET", "/today"))).id).toBe("today");
  });

  test("Returns completed tasks only when asked", async () => {
    const list = await createList({ title: "Done soon", createdById: router.user.id });
    await createTask({ listId: list.id, title: "Done", isCompleted: true, createdById: router.user.id });
    const without = await json(sendToListsApi("GET", `/${list.id}`));
    expect(without).toMatchObject({ completedTasks: [], additionalTasks: 1 });
    const withCompleted = await json(sendToListsApi("GET", `/${list.id}?includeCompleted=true`));
    expect(withCompleted.completedTasks).toHaveLength(1);
  });

  test("Responds not found for other users' lists and malformed IDs", async () => {
    for (const path of [`/${strangersListId}`, "/not-a-list"]) {
      for (const [method, body] of [["GET"], ["POST", { title: "Mine" }], ["DELETE"]] as const) {
        const res = await sendToListsApi(method, path, body);
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: "Invalid List ID" });
      }
    }
  });

  test("Updates a list's details and task order", async () => {
    const list = await createList({ title: "Old", createdById: router.user.id });
    const [first] = await createTask({ listId: list.id, title: "First", createdById: router.user.id });
    const [second] = await createTask({ listId: list.id, title: "Second", createdById: router.user.id });
    const res = await sendToListsApi("POST", `/${list.id}`, { title: "New", tasks: [first.id, second.id] });
    expect(res.status).toBe(200);
    const updated = await json(res);
    expect(updated.title).toBe("New");
    expect(updated.tasks.map(task => task.id)).toEqual([first.id, second.id]);
  });

  test("Answers unexpected errors with a generic 500 and logs them", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const list = await createList({ title: "Reorder me", createdById: router.user.id });
      // A task order that doesn't match the list makes reorderTasks throw a plain Error
      const res = await sendToListsApi("POST", `/${list.id}`, { tasks: [crypto.randomUUID()] });
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: "Internal server error" });
      expect(consoleError).toHaveBeenCalledWith("[api]", expect.any(Error));
    } finally {
      consoleError.mockRestore();
    }
  });

  test("Updates the inbox through its alias", async () => {
    const res = await sendToListsApi("POST", "/inbox", { color: "#111111" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ type: "inbox", color: "#111111" });
  });

  test("Refuses to change or delete smart lists", async () => {
    const update = await sendToListsApi("POST", "/today", { title: "Mine" });
    expect(update.status).toBe(400);
    expect(await update.json()).toEqual({ error: "Custom lists cannot be modified" });
    const remove = await sendToListsApi("DELETE", "/today");
    expect(remove.status).toBe(400);
    expect(await remove.json()).toEqual({ error: "Custom lists cannot be deleted" });
  });

  test("Members can update a list shared with them, but not remove its owner", async () => {
    const owner = await createRouter();
    const shared = await createList({ title: "Shared", createdById: owner.user.id });
    await updateListMembers(shared.id, [owner.user.id, router.user.id]);

    expect((await sendToListsApi("POST", `/${shared.id}`, { title: "Renamed" })).status).toBe(200);
    const removeOwner = await sendToListsApi("POST", `/${shared.id}`, { members: [router.user.id] });
    expect(removeOwner.status).toBe(403);
    expect(await removeOwner.json()).toEqual({ error: "Cannot remove the owner from the list" });
  });

  test("Deletes the user's own lists", async () => {
    const list = await createList({ title: "Temporary", createdById: router.user.id });
    const res = await sendToListsApi("DELETE", `/${list.id}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(await getListById({ userId: router.user.id, listId: list.id })).toBeNull();
  });
});
