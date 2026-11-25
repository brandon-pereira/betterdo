import { useCallback, useMemo, useRef, useState } from "react";
import { AnimatePresence, PresenceContext } from "framer-motion";
import { CSS } from "@dnd-kit/utilities";
import { restrictToWindowEdges } from "@dnd-kit/modifiers";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  MeasuringStrategy,
  closestCenter,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent
} from "@dnd-kit/core";
import {
  useSortable,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from "@dnd-kit/sortable";
import { defaultRangeExtractor, measureElement, useVirtualizer } from "@tanstack/react-virtual";
import type { Range, VirtualItem } from "@tanstack/react-virtual";

import { AnimatedRow, Row, TaskRows } from "./SortableList.styles";

import TaskType from "@customTypes/task";
import Task from "@components/Task";
import useExitingTasks from "@hooks/useExitingTasks";
import type { ExitingTask } from "@hooks/useExitingTasks";
import { vibrate } from "@utilities/haptics";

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

const completedExit = { x: "50vw", opacity: 0 };
const rowTransition = { type: "easeOut" };

// Rows that are rendered but not part of the in-flow window of tasks: the task
// being dragged after it's scrolled away, or a completed task finishing its
// exit animation out of view.
const hiddenRowStyle: React.CSSProperties = { position: "absolute", top: 0, left: 0, right: 0, visibility: "hidden" };

// Matches a task's height plus its bottom margin, until a real one is measured
const estimateRowSize = () => parseFloat(getComputedStyle(document.documentElement).fontSize || "16") * 4.1;

const getId = (task: TaskType, index: number) => (typeof task === "object" ? task.id : `${index}`);

interface SortableItemProps {
  id: string;
  task: TaskType;
  index?: number;
  measureRef?: (element: HTMLDivElement | null) => void;
  style?: React.CSSProperties;
  isExiting?: boolean;
  onExitComplete?: (taskId: string) => void;
}

const SortableItem = function ({ id, task, index, measureRef, style, isExiting, onExitComplete }: SortableItemProps) {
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
      style={style}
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
};

interface SortableListProps {
  listId: string;
  tasks: TaskType[];
  /** Shown below the tasks when loaded; not sortable */
  completedTasks: TaskType[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onSortEnd?: (payload: { oldIndex: number; newIndex: number }) => void;
}

function SortableList({ listId, tasks, completedTasks, scrollRef, onSortEnd }: SortableListProps) {
  const isSortable = typeof onSortEnd === "function";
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

  const ids = useMemo(() => tasks.map(getId), [tasks]);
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
        const oldIndex = tasks.findIndex(task => task.id === active.id);
        const newIndex = tasks.findIndex(task => task.id === over.id);
        return onSortEnd({ oldIndex, newIndex });
      }
    },
    [tasks, onSortEnd]
  );

  // tracking of previous list length for when
  // bouncing from 'all caught up' to tasks list
  // for smoother transition
  const [prevLength, setPrevLength] = useState(tasks.length);
  const [lastSeenLength, setLastSeenLength] = useState(tasks.length);
  if (lastSeenLength !== tasks.length) {
    setPrevLength(lastSeenLength);
    setLastSeenLength(tasks.length);
  }

  const { exiting, onExitComplete } = useExitingTasks(listId, tasks);

  // Where the list starts in the scroller, below the add task input
  const [scrollMargin, setScrollMargin] = useState(0);
  const containerRef = useCallback((element: HTMLDivElement | null) => {
    if (element) {
      setScrollMargin(element.offsetTop);
    }
  }, []);
  const [initialRowSize] = useState(estimateRowSize);
  const rowSize = useRef(initialRowSize);

  // Keeps the task being dragged rendered, even once it's scrolled out of view
  const rangeExtractor = useCallback(
    (range: Range) => {
      const indexes = defaultRangeExtractor(range);
      return activeIndex < 0 || indexes.includes(activeIndex)
        ? indexes
        : [...indexes, activeIndex].sort((a, b) => a - b);
    },
    [activeIndex]
  );

  const virtualizer = useVirtualizer({
    count: tasks.length + completedTasks.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowSize.current,
    measureElement: (element, entry, instance) => {
      rowSize.current = measureElement(element, entry, instance);
      return rowSize.current;
    },
    getItemKey: index =>
      index < tasks.length ? getId(tasks[index], index) : `completed-${completedTasks[index - tasks.length].id}`,
    overscan: 10,
    scrollMargin,
    rangeExtractor
  });

  const virtualItems = virtualizer.getVirtualItems();
  const isRendered = (index: number) => virtualItems.some(item => item.index === index);
  // The dragged task is pulled out of the flow if it's no longer next to the visible tasks
  const pinnedItem = virtualItems.find(
    item =>
      item.index === activeIndex &&
      virtualItems.length > 1 &&
      !isRendered(activeIndex - 1) &&
      !isRendered(activeIndex + 1)
  );
  const inFlowItems = pinnedItem ? virtualItems.filter(item => item !== pinnedItem) : virtualItems;
  const firstItem = inFlowItems[0];
  const lastItem = inFlowItems[inFlowItems.length - 1];
  const paddingTop = firstItem ? firstItem.start - scrollMargin : 0;
  const paddingBottom = virtualizer.getTotalSize() - (lastItem ? lastItem.end - scrollMargin : 0);

  const taskItems = inFlowItems.filter(item => item.index < tasks.length);
  const completedItems = inFlowItems.filter(item => item.index >= tasks.length);

  // Completed tasks animate out where they were, between the tasks around them
  const exitingAt = new Map<number, ExitingTask[]>();
  const hiddenExiting: ExitingTask[] = [];
  const firstTaskIndex = taskItems.length ? taskItems[0].index : 0;
  const lastTaskIndex = taskItems.length ? taskItems[taskItems.length - 1].index : -1;
  const hasTaskWindow = taskItems.length > 0 || tasks.length === 0;
  for (const exitingTask of exiting) {
    const afterIndex = exitingTask.afterId === null ? -1 : ids.indexOf(exitingTask.afterId);
    const position = afterIndex + 1;
    const isVisible =
      hasTaskWindow &&
      (exitingTask.afterId === null || afterIndex >= 0) &&
      position >= firstTaskIndex &&
      position <= lastTaskIndex + 1;
    if (isVisible) {
      exitingAt.set(position, [...(exitingAt.get(position) ?? []), exitingTask]);
    } else {
      hiddenExiting.push(exitingTask);
    }
  }

  // Exiting tasks keep their element so the animation continues from where it is.
  // An index of -1 tells the virtualizer to stop measuring it.
  const renderExitingTask = ({ task }: ExitingTask, style?: React.CSSProperties) => (
    <SortableItem
      key={task.id + task.isTemporaryTask}
      id={task.id}
      task={task}
      index={-1}
      measureRef={virtualizer.measureElement}
      style={style}
      isExiting
      onExitComplete={onExitComplete}
    />
  );
  const renderExiting = (position: number) =>
    exitingAt.get(position)?.map(exitingTask => renderExitingTask(exitingTask));

  const renderTask = (item: VirtualItem, style?: React.CSSProperties) => {
    const task = tasks[item.index];
    return (
      <SortableItem
        key={getId(task, item.index) + task.isTemporaryTask}
        id={getId(task, item.index)}
        task={task}
        index={item.index}
        measureRef={virtualizer.measureElement}
        style={style}
      />
    );
  };

  const taskRows = [
    ...taskItems.flatMap(item => [renderExiting(item.index), renderTask(item)]),
    renderExiting(lastTaskIndex + 1),
    ...hiddenExiting.map(exitingTask => renderExitingTask(exitingTask, hiddenRowStyle)),
    pinnedItem &&
      renderTask(pinnedItem, {
        position: "absolute",
        top: pinnedItem.start - scrollMargin - paddingTop,
        left: 0,
        right: 0
      })
  ];

  return (
    <div ref={containerRef} style={{ paddingTop, paddingBottom }}>
      <DndContext
        sensors={isSortable ? sensors : []}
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
          <Row key={task.id} ref={virtualizer.measureElement} data-index={item.index}>
            <Task {...task} isCompleted={true} />
          </Row>
        );
      })}
    </div>
  );
}

export default SortableList;
