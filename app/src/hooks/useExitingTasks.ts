import { useCallback, useContext, useState } from "react";
import { LayoutGroupContext } from "framer-motion";

import TaskType from "@customTypes/task";

export interface ExitingTask {
  task: TaskType;
  /** The task it was shown below, or null if it was first */
  afterId: string | null;
}

/**
 * Keeps completed tasks around after they leave the list so they can animate out.
 * AnimatePresence can't be used in a virtualized list, as it would also hold on to
 * (and animate out) every task that's scrolled out of view.
 */
function useExitingTasks(listId: string, tasks: TaskType[]) {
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

  return { exiting, onExitComplete };
}

export default useExitingTasks;
