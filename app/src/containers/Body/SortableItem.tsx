import { memo, useMemo } from "react";
import { CSS } from "@dnd-kit/utilities";
import { useSortable } from "@dnd-kit/sortable";
import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";

import { AnimatedRow } from "./TaskList.styles";

import TaskType from "@customTypes/task";
import Task from "@components/Task";

const completedExit = { x: "50vw", opacity: 0 };
const rowTransition = { type: "tween" } as const;

// Rendered, but outside the visible tasks: a completed task finishing its exit animation out of view
const hiddenStyle: React.CSSProperties = { position: "absolute", top: 0, left: 0, right: 0, visibility: "hidden" };

interface SortableItemProps {
  id: string;
  task: TaskType;
  index?: number;
  measureRef?: (element: HTMLDivElement | null) => void;
  style?: React.CSSProperties;
  isHidden?: boolean;
  isExiting?: boolean;
  onExitComplete?: (taskId: string) => void;
}

function SortableItem({ id, isExiting, ...props }: SortableItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isSorting } = useSortable({
    id,
    // `false` would override SortableContext's `disabled`, so leave it unset unless exiting
    disabled: isExiting || undefined
  });

  // Every task re-renders as a task is dragged; only pass along what changes when it moves
  return (
    <SortableRow
      {...props}
      isExiting={isExiting}
      attributes={attributes}
      listeners={listeners}
      setNodeRef={setNodeRef}
      transform={CSS.Transform.toString(transform)}
      transition={transition}
      isDragging={isDragging}
      isSorting={isSorting}
    />
  );
}

interface SortableRowProps extends Omit<SortableItemProps, "id"> {
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners;
  setNodeRef: (element: HTMLElement | null) => void;
  transform?: string;
  transition?: string;
  isDragging: boolean;
  /** Whether any task is being dragged */
  isSorting: boolean;
}

const SortableRow = memo(function SortableRow({
  task,
  index,
  measureRef,
  style,
  isHidden,
  isExiting,
  onExitComplete,
  attributes,
  listeners,
  setNodeRef,
  transform,
  transition,
  isDragging,
  isSorting
}: SortableRowProps) {
  // The checkbox area is the drag handle; on touch, a long press anywhere else on the task works too
  const { onTouchStart, ...handleListeners } = listeners || {};

  const containerProps: React.ButtonHTMLAttributes<HTMLButtonElement> = useMemo(
    () => ({
      style: {
        transform,
        // Jumps straight to where it'll drop; easing would trail behind while the list scrolls
        transition: isDragging ? undefined : transition,
        pointerEvents: isDragging ? "none" : "all",
        // Marks where the task will drop, while a copy of it follows the pointer
        opacity: isDragging ? 0.35 : undefined
      },
      onTouchStart: onTouchStart as React.TouchEventHandler<HTMLButtonElement> | undefined,
      ...attributes
    }),
    [attributes, onTouchStart, transform, transition, isDragging]
  );

  return (
    <AnimatedRow
      // we need to tell framer to re-calculate if isTemporary changes
      key={task.id + task.isTemporaryTask}
      ref={measureRef}
      data-index={index}
      style={isHidden ? hiddenStyle : style}
      // Disable animations because ghost element prob did this already.
      // Exiting tasks stay put; layout measuring would interrupt their exit animation.
      // Sorting moves tasks itself, and they're already in place when dropped.
      layout={!task.isTemporaryTask && !isExiting && !isSorting}
      animate={isExiting ? completedExit : undefined}
      onAnimationComplete={isExiting ? () => onExitComplete?.(task.id) : undefined}
      transition={rowTransition}
    >
      <Task ref={setNodeRef} containerProps={containerProps} touchEvents={handleListeners} {...task} />
    </AnimatedRow>
  );
});

export default SortableItem;
