import { useCallback, useState } from "react";
import { MouseSensor, TouchSensor, KeyboardSensor, useSensor, useSensors } from "@dnd-kit/core";
import type { DragCancelEvent, DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";

import { vibrate } from "@utilities/haptics";

const isTouchEvent = (event: Event | null) => typeof TouchEvent !== "undefined" && event instanceof TouchEvent;

// A long press that drops without moving would otherwise "click" the task, opening it
const suppressNextClick = () => {
  const suppress = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("click", suppress, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", suppress, { capture: true }), 400);
};

/**
 * Drag and drop sorting for a list's tasks. Without `onSortEnd` the tasks can't be dragged.
 * Also tracks which task is being dragged, so it can stay rendered while scrolled away.
 */
function useTaskDragging(ids: string[], onSortEnd?: (payload: { oldIndex: number; newIndex: number }) => void) {
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        delay: 100,
        tolerance: 50
      }
    }),
    // A long press, so swiping still scrolls the list
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 250,
        tolerance: 8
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

  const onDragCancel = useCallback((event: DragCancelEvent) => {
    setActiveId(null);
    if (isTouchEvent(event.activatorEvent)) {
      suppressNextClick();
    }
  }, []);

  const onDragEnd = useCallback(
    (event: DragEndEvent) => {
      onDragCancel(event);
      const { active, over } = event;
      if (onSortEnd && active && over && active.id !== over.id) {
        vibrate("tap");
        const oldIndex = ids.indexOf(String(active.id));
        const newIndex = ids.indexOf(String(over.id));
        return onSortEnd({ oldIndex, newIndex });
      }
    },
    [ids, onSortEnd, onDragCancel]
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
