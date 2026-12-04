import {
  createList,
  deleteList,
  getListById,
  getListMembers,
  getUserLists,
  isUserAuthorizedToAccessList,
  OwnerRemovalError,
  resolveListId,
  updateListDetails,
  updateListMembers
} from "../services/lists.js";
import { getAccountsCustomLists, getCustomListById, isCustomList } from "../services/customLists.js";
import { reorderTasks } from "../services/tasks.js";
import { ControllerError, listNotFound } from "./errors.js";
import type { lists } from "../schema/list.js";
import type { ControllerUser } from "./context.js";

/** The sidebar's lists: the inbox, then enabled smart lists, then the user's other lists. */
export async function getListsOverview(user: ControllerUser) {
  const [userLists, customLists] = await Promise.all([
    getUserLists({ userId: user.id }),
    getAccountsCustomLists({ user })
  ]);

  const hydratedUserLists = await Promise.all(
    userLists.map(async list => ({
      ...list,
      members: await getListMembers(list.id),
      owner: list.createdById
    }))
  );

  const inbox = hydratedUserLists.find(list => list.type === "inbox");
  const defaultLists = hydratedUserLists.filter(list => list.type !== "inbox");
  return [...(inbox ? [inbox] : []), ...customLists, ...defaultLists];
}

/** A list with its tasks, by ID, "inbox" or a smart list ID. */
export async function getListForUser(user: ControllerUser, rawListId: string, includeCompleted = false) {
  if (isCustomList(rawListId)) {
    const list = await getCustomListById(rawListId, includeCompleted, { user });
    if (!list) throw listNotFound();
    return list;
  }
  const list = await getListById({
    userId: user.id,
    listId: await resolveListId(user.id, rawListId),
    includeCompleted
  });
  if (!list) throw listNotFound();
  return list;
}

export function createListForUser(user: ControllerUser, payload: Omit<typeof lists.$inferInsert, "createdById">) {
  return createList({ ...payload, createdById: user.id });
}

// Smart lists are virtual, so only real lists (by ID or "inbox") can be changed.
async function getModifiableListId(user: ControllerUser, rawListId: string, smartListMessage: string) {
  if (isCustomList(rawListId)) {
    throw new ControllerError("smart_list_readonly", 400, smartListMessage);
  }
  const listId = await resolveListId(user.id, rawListId);
  if (!(await isUserAuthorizedToAccessList({ userId: user.id, listId }))) throw listNotFound();
  return listId;
}

interface ListUpdates extends Pick<Partial<typeof lists.$inferInsert>, "title" | "color"> {
  /** The list's incomplete task IDs, in their new order */
  tasks?: string[];
  /** The full set of member IDs, which must include the owner */
  members?: string[];
}

/** Updates a list and returns it with its tasks. */
export async function updateListForUser(user: ControllerUser, rawListId: string, updates: ListUpdates) {
  const listId = await getModifiableListId(user, rawListId, "Custom lists cannot be modified");
  const { members, tasks: taskOrder, ...details } = updates;

  if (Object.keys(details).length > 0) {
    await updateListDetails(listId, details);
  }
  if (taskOrder) {
    await reorderTasks(listId, taskOrder);
  }
  if (members) {
    try {
      await updateListMembers(listId, members);
    } catch (err) {
      if (err instanceof OwnerRemovalError) {
        throw new ControllerError("owner_removal", 403, err.message);
      }
      throw err;
    }
  }
  return getListById({ userId: user.id, listId });
}

export async function deleteListForUser(user: ControllerUser, rawListId: string) {
  const listId = await getModifiableListId(user, rawListId, "Custom lists cannot be deleted");
  await deleteList(listId);
  return { success: true };
}
