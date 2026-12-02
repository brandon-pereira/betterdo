import { useMemo } from "react";
import { CSS } from "@dnd-kit/utilities";
import { useSortable } from "@dnd-kit/sortable";

import { AnimatedRow } from "./TaskList.styles";

import TaskType from "@customTypes/task";
import Task from "@components/Task";

const completedExit = { x: "50vw", opacity: 0 };
const rowTransition = { type: "easeOut" };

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

function SortableItem({ id, task, index, measureRef, style, isHidden, isExiting, onExitComplete }: SortableItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: isExiting
  });

  const containerProps: React.ButtonHTMLAttributes<HTMLButtonElement> = useMemo(
    () => ({
      style: {
        transform: CSS.Transform.toString(transform),
        transition,
        pointerEvents: isDragging ? "none" : "all",
        zIndex: isDragging ? 1 : undefined
      },
      ...attributes
    }),
    [attributes, transform, transition, isDragging]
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
      layout={!task.isTemporaryTask && !isExiting}
      animate={isExiting ? completedExit : undefined}
      onAnimationComplete={isExiting ? () => onExitComplete?.(task.id) : undefined}
      transition={rowTransition}
    >
      <Task ref={setNodeRef} containerProps={containerProps} touchEvents={listeners} {...task} />
    </AnimatedRow>
  );
}

export default SortableItem;
