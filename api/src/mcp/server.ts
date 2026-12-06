import { McpServer } from "@modelcontextprotocol/server";
import { registerListTools } from "./tools/lists.js";
import { registerTaskTools } from "./tools/tasks.js";
import { todayForTimeZone } from "../utils/dueDate.js";
import type { McpContext } from "./context.js";

// Mirrors what the app's notes editor (app/src/components/Forms/RichText.tsx) can display;
// anything else is dropped the next time the user edits the notes in the app.
const NOTES_INSTRUCTIONS = [
  "Task notes:",
  "- Notes are HTML from the app's rich text editor, which supports <p>, <h1>-<h3>, <strong>, <a href>, <ul>/<ol> with <li>, and checklists. Other markup (italics, code, tables, images) is dropped when the user edits the notes in the app, so don't use it.",
  "- BetterDo has no separate subtasks. When the user asks for subtasks, steps, a checklist, or todos within a task, add them to that task's notes as a checklist instead of creating separate tasks:",
  '  <ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>First step</p></li><li data-type="taskItem" data-checked="true"><p>Done step</p></li></ul>',
  '- data-checked="true" means the item is checked off. Only data-checked counts: the app also saves a <label><input type="checkbox"> and wraps the text in a <div>, which you can keep or leave out. Checklist items hold one paragraph of text each and cannot be nested.',
  "- Setting notes replaces them entirely. To add, check off, reword, reorder, or remove checklist items, read the current notes with get_task, change only what's needed, and send back the full HTML, keeping the other content and every item's checked state as they were.",
  "- When reporting a checklist to the user, describe it as items with their done state (e.g. 2 of 5 done) rather than showing raw HTML. A task can be completed while checklist items remain unchecked; only complete the task itself when the user asks."
].join("\n");

// Built fresh for every HTTP request (see routes/mcp.ts), so it must stay cheap
// and hold no state of its own. Everything is scoped to `context.user`.
export function createBetterDoMcpServer(context: McpContext) {
  const { timeZone } = context.user;

  const server = new McpServer(
    { name: "betterdo", title: "BetterDo", version: "1.0.0" },
    {
      instructions: [
        "BetterDo is a todo list app. Each user has an inbox, their own lists, and lists shared with them.",
        'Smart lists ("today", "tomorrow", "overdue", "week", "highPriority") are read-only views computed across all lists.',
        "Tasks and lists cannot be deleted through these tools. Mark tasks completed instead, which removes them from the default view. The user can permanently delete tasks and lists in the BetterDo app.",
        `Dates are calendar dates (YYYY-MM-DD) in the user's timezone (${timeZone}). Today is ${todayForTimeZone(timeZone)}.`,
        "",
        NOTES_INSTRUCTIONS
      ].join("\n"),
      maxToolInputElements: 1_000
    }
  );

  registerListTools(server, context);
  registerTaskTools(server, context);

  return server;
}
