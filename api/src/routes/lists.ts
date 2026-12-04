import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import {
  createListForUser,
  deleteListForUser,
  getListForUser,
  getListsOverview,
  updateListForUser
} from "../controllers/lists.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { createListSchema, updateListSchema } from "../validators/lists.js";
import { handleApiError } from "../utils/handleApiError.js";
import { validationErrorHook } from "../utils/validationErrorHook.js";

const listsApi = new Hono();
listsApi.onError(handleApiError);

listsApi.get("/", authMiddleware, async c => {
  return c.json(await getListsOverview(c.get("user")));
});

listsApi.get("/:id", authMiddleware, async c => {
  const includeCompleted = c.req.query("includeCompleted") === "true";
  return c.json(await getListForUser(c.get("user"), c.req.param("id"), includeCompleted));
});

listsApi.put("/", authMiddleware, zValidator("json", createListSchema, validationErrorHook), async c => {
  return c.json(await createListForUser(c.get("user"), c.req.valid("json")));
});

listsApi.post("/:id", authMiddleware, zValidator("json", updateListSchema, validationErrorHook), async c => {
  return c.json(await updateListForUser(c.get("user"), c.req.param("id"), c.req.valid("json")));
});

listsApi.delete("/:id", authMiddleware, async c => {
  return c.json(await deleteListForUser(c.get("user"), c.req.param("id")));
});

export default listsApi;
