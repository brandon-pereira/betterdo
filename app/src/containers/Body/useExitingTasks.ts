import { useCallback, useContext, useState } from "react";
import { LayoutGroupContext } from "framer-motion";

import type { VisibleTasks } from "./useTaskVirtualizer";

import TaskType from "@customTypes/task";

export interface ExitingTask {
  task: TaskType;
  /** The task it was shown below, or null if it was first */
  afterId: string | null;
}

/**
 * Keeps completed tasks around after they leave the list so they can animate out
 * where they were, between the tasks around them. AnimatePresence can't be used in a
 * virtualized list, as it would also hold on to (and animate out) every task that's
 * scrolled out of view.
 */
function useExitingTasks(listId: string, tasks: TaskType[], visibleTasks: VisibleTasks | null) {
  const { forceRender } = useContext(LayoutGroupContext);
  const [previous, setPrevious] = useState({ listId, tasks });
  const [exiting, setExiting] = useState<ExitingTask[]>([]);

  if (previous.tasks !== tasks || previous.listId !== listId) {
    setPrevious({ listId, tasks });
    if (previous.listId !== listId) {
      setExiting([]);
    } else {
      const ids = new Set(tasks.map(task => task.id));
      const removed: ExitingTask[] = [];
      let afterId: string | null = null;
      for (const task of previous.tasks) {
        if (ids.has(task.id)) {
          afterId = task.id;
        } else if (task.isCompleted) {
          removed.push({ task, afterId });
        }
      }
      if (removed.length || exiting.some(({ task }) => ids.has(task.id))) {
        setExiting(current => [...current.filter(({ task }) => !ids.has(task.id)), ...removed]);
      }
    }
  }

  const onExitComplete = useCallback(
    (taskId: string) => {
      setExiting(current => current.filter(({ task }) => task.id !== taskId));
      // Lets the rest of the layout group (like the completed tasks button) animate into the gap
      forceRender?.();
    },
    [forceRender]
  );

  // Exiting tasks by the index of the task they're shown before. Ones that would be
  // outside the visible tasks are still rendered, hidden, so their animation finishes.
  const exitingAt = new Map<number, ExitingTask[]>();
  const hiddenExiting: ExitingTask[] = [];
  for (const exitingTask of exiting) {
    const afterIndex = exitingTask.afterId === null ? -1 : tasks.findIndex(task => task.id === exitingTask.afterId);
    const position = afterIndex + 1;
    const isVisible =
      visibleTasks !== null &&
      (exitingTask.afterId === null || afterIndex >= 0) &&
      position >= visibleTasks.first &&
      position <= visibleTasks.last + 1;
    if (isVisible) {
      exitingAt.set(position, [...(exitingAt.get(position) ?? []), exitingTask]);
    } else {
      hiddenExiting.push(exitingTask);
    }
  }

  return { exitingAt, hiddenExiting, onExitComplete };
}

export default useExitingTasks;
