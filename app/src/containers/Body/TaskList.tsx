import { useMemo, useState } from "react";
import { AnimatePresence, PresenceContext } from "framer-motion";
import { restrictToWindowEdges } from "@dnd-kit/modifiers";
import { DndContext, MeasuringStrategy, closestCenter } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { VirtualItem } from "@tanstack/react-virtual";

import { Row, TaskRows } from "./TaskList.styles";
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

interface TaskListProps {
  listId: string;
  tasks: TaskType[];
  /** Shown below the tasks when loaded; not sortable */
  completedTasks: TaskType[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onSortEnd?: (payload: { oldIndex: number; newIndex: number }) => void;
}

function TaskList({ listId, tasks, completedTasks, scrollRef, onSortEnd }: TaskListProps) {
  const ids = useMemo(() => tasks.map(getId), [tasks]);
  const { sensors, activeIndex, onDragStart, onDragEnd, onDragCancel } = useTaskDragging(ids, onSortEnd);
  const { containerRef, measureElement, paddingTop, paddingBottom, taskItems, completedItems, visibleTasks, pinned } =
    useTaskVirtualizer({ ids, completedTasks, scrollRef, activeIndex });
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
        // Tasks mount and unmount as the list scrolls during a drag
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        modifiers={[restrictToWindowEdges]}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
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
