import { useCallback, useState } from "react";
import { PointerSensor, KeyboardSensor, useSensor, useSensors } from "@dnd-kit/core";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";

import { vibrate } from "@utilities/haptics";

/**
 * Drag and drop sorting for a list's tasks. Without `onSortEnd` the tasks can't be dragged.
 * Also tracks which task is being dragged, so it can stay rendered while scrolled away.
 */
function useTaskDragging(ids: string[], onSortEnd?: (payload: { oldIndex: number; newIndex: number }) => void) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        delay: 100,
        tolerance: 50
      }
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates
    })
  );

  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIndex = activeId ? ids.indexOf(activeId) : -1;

  const onDragStart = useCallback((event: DragStartEvent) => {
    vibrate("pickup");
    setActiveId(String(event.active.id));
  }, []);

  const onDragCancel = useCallback(() => setActiveId(null), []);

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveId(null);
      const { active, over } = event;
      if (onSortEnd && active && over && active.id !== over.id) {
        vibrate("tap");
        const oldIndex = ids.indexOf(String(active.id));
        const newIndex = ids.indexOf(String(over.id));
        return onSortEnd({ oldIndex, newIndex });
      }
    },
    [ids, onSortEnd]
  );

  return {
    sensors: onSortEnd ? sensors : [],
    activeIndex,
    onDragStart,
    onDragEnd,
    onDragCancel
  };
}

export default useTaskDragging;
