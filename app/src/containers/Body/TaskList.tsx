import { useCallback, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { arrayMoveImmutable } from "array-move";
import { AnimatePresence, PresenceContext } from "framer-motion";
import { restrictToFirstScrollableAncestor, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  closestCenter,
  defaultDropAnimationSideEffects
} from "@dnd-kit/core";
import type { DropAnimation } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { VirtualItem } from "@tanstack/react-virtual";

import { Row, TaskRows } from "./TaskList.styles";
import DragPreview from "./DragPreview";
import SortableItem from "./SortableItem";
import useExitingTasks from "./useExitingTasks";
import type { ExitingTask } from "./useExitingTasks";
import useTaskDragging from "./useTaskDragging";
import useTaskVirtualizer from "./useTaskVirtualizer";

import TaskType from "@customTypes/task";
import Task from "@components/Task";

const variants = {
  visible: {
    opacity: 1,
    x: 0
  },
  beforeEnter: {
    x: -100,
    opacity: 0
  },
  exit: ({ newListLength }: { newListLength: number }) => ({
    x: 100,
    opacity: 0,
    transition: {
      duration: newListLength ? undefined : 0
    }
  })
};

const getId = (task: TaskType, index: number) => (typeof task === "object" ? task.id : `${index}`);

// Dragged tasks stay upright and inside the list, rather than sliding under the header
const modifiers = [restrictToVerticalAxis, restrictToFirstScrollableAncestor];
// Tasks mount and unmount as the list scrolls during a drag
const measuring = { droppable: { strategy: MeasuringStrategy.Always } };

// The dragged task settles into the faded spot it's dropped on, with a slight overshoot
const keepDropTargetFaded = defaultDropAnimationSideEffects({ styles: { active: { opacity: "0.35" } } });
const dropAnimation: DropAnimation = {
  duration: 250,
  easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)",
  sideEffects: params => {
    params.dragOverlay.node.dataset.dropping = "true";
    return keepDropTargetFaded(params);
  }
};

interface TaskListProps {
  listId: string;
  tasks: TaskType[];
  /** Shown below the tasks when loaded; not sortable */
  completedTasks: TaskType[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onSortEnd?: (payload: { oldIndex: number; newIndex: number }) => void;
}

function TaskList({ listId, tasks: listTasks, completedTasks, scrollRef, onSortEnd }: TaskListProps) {
  // A dropped task's new order shows right away, without waiting for the list to update,
  // so it lands in place rather than briefly jumping back
  const [dropped, setDropped] = useState<{ from: TaskType[]; to: TaskType[] } | null>(null);
  const tasks = dropped?.from === listTasks ? dropped.to : listTasks;
  const onDrop = useCallback(
    (payload: { oldIndex: number; newIndex: number }) => {
      setDropped({ from: listTasks, to: arrayMoveImmutable(listTasks, payload.oldIndex, payload.newIndex) });
      onSortEnd?.(payload);
    },
    [listTasks, onSortEnd]
  );

  const ids = useMemo(() => tasks.map(getId), [tasks]);
  const { sensors, activeIndex, onDragStart, onDragEnd, onDragCancel } = useTaskDragging(ids, onSortEnd && onDrop);
  const { containerRef, measureElement, paddingTop, paddingBottom, taskItems, completedItems, visibleTasks, pinned } =
    useTaskVirtualizer({ ids, completedTasks, scrollRef, activeIndex });
  const activeTask = activeIndex >= 0 ? tasks[activeIndex] : undefined;
  const { exitingAt, hiddenExiting, onExitComplete } = useExitingTasks(listId, tasks, visibleTasks);

  // tracking of previous list length for when
  // bouncing from 'all caught up' to tasks list
  // for smoother transition
  const [prevLength, setPrevLength] = useState(tasks.length);
  const [lastSeenLength, setLastSeenLength] = useState(tasks.length);
  if (lastSeenLength !== tasks.length) {
    setPrevLength(lastSeenLength);
    setLastSeenLength(tasks.length);
  }

  const renderTask = (item: VirtualItem, style?: React.CSSProperties) => (
    <SortableItem
      key={ids[item.index] + tasks[item.index].isTemporaryTask}
      id={ids[item.index]}
      task={tasks[item.index]}
      index={item.index}
      measureRef={measureElement}
      style={style}
    />
  );

  // Exiting tasks keep their element so the animation continues from where it is.
  // An index of -1 tells the virtualizer to stop measuring it.
  const renderExiting = ({ task }: ExitingTask, isHidden?: boolean) => (
    <SortableItem
      key={task.id + task.isTemporaryTask}
      id={task.id}
      task={task}
      index={-1}
      measureRef={measureElement}
      isHidden={isHidden}
      isExiting
      onExitComplete={onExitComplete}
    />
  );
  const renderExitingAt = (position: number) => exitingAt.get(position)?.map(exitingTask => renderExiting(exitingTask));

  const taskRows = [
    ...taskItems.flatMap(item => [renderExitingAt(item.index), renderTask(item)]),
    visibleTasks && renderExitingAt(visibleTasks.last + 1),
    ...hiddenExiting.map(exitingTask => renderExiting(exitingTask, true)),
    pinned && renderTask(pinned.item, pinned.style)
  ];

  return (
    <div ref={containerRef} style={{ paddingTop, paddingBottom }}>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        measuring={measuring}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        modifiers={modifiers}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={!onSortEnd}>
          <AnimatePresence mode={prevLength === 0 ? "sync" : "wait"} custom={{ newListLength: tasks.length }}>
            <TaskRows
              key={listId}
              initial="beforeEnter"
              animate="visible"
              exit="exit"
              variants={variants}
              custom={{ newListLength: tasks.length }}
            >
              {/* Tasks animate with the list, but shouldn't hold up its exit when switching lists */}
              <PresenceContext.Provider value={null}>{taskRows}</PresenceContext.Provider>
            </TaskRows>
          </AnimatePresence>
        </SortableContext>
        {/* Follows the pointer above everything else, so it's never clipped by the list or moved as it scrolls */}
        {createPortal(
          <DragOverlay dropAnimation={dropAnimation}>{activeTask && <DragPreview task={activeTask} />}</DragOverlay>,
          document.body
        )}
      </DndContext>
      {completedItems.map(item => {
        const task = completedTasks[item.index - tasks.length];
        return (
          <Row key={task.id} ref={measureElement} data-index={item.index}>
            <Task {...task} isCompleted={true} />
          </Row>
        );
      })}
    </div>
  );
}

export default TaskList;
