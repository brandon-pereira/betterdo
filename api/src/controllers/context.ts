import type { Notifier } from "../notifier.js";

/** The signed-in user, as both the API session and MCP tokens provide it. */
export interface ControllerUser {
  id: string;
  name: string;
  email?: string | null;
  image?: string | null;
  timeZone: string;
  customLists?: Record<string, unknown> | null;
}

export interface ControllerContext {
  user: ControllerUser;
  notifier: Notifier;
}

export const toNotifyContext = ({ user, notifier }: ControllerContext) => ({
  notifier,
  user: { id: user.id, name: user.name }
});
