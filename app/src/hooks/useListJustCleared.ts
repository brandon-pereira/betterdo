import { useState } from "react";

/**
 * True once the given list goes from having tasks to having none,
 * until the list or its task count changes again.
 */
function useListJustCleared(listId: string | undefined, taskCount: number | undefined) {
  const [prev, setPrev] = useState({ listId, taskCount });
  const [justCleared, setJustCleared] = useState(false);

  if (prev.listId !== listId || prev.taskCount !== taskCount) {
    setPrev({ listId, taskCount });
    setJustCleared(prev.listId === listId && !!prev.taskCount && taskCount === 0);
  }

  return justCleared;
}

export default useListJustCleared;
