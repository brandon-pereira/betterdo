import { useCallback, useRef, useState } from "react";
import { defaultRangeExtractor, measureElement, useVirtualizer } from "@tanstack/react-virtual";
import type { Range } from "@tanstack/react-virtual";

import TaskType from "@customTypes/task";

// Matches a task's height plus its bottom margin, until a real one is measured
const estimateRowSize = () => parseFloat(getComputedStyle(document.documentElement).fontSize || "16") * 4.1;

interface Options {
  /** Ids of the list's (sortable) tasks, which come first */
  ids: string[];
  /** Shown after the tasks */
  completedTasks: TaskType[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  /** Index of the task being dragged, or -1 */
  activeIndex: number;
}

/**
 * Only renders the tasks in (and near) view. Rendered rows stay in the normal
 * flow, between padding standing in for the rest, so layout animations work as usual.
 */
function useTaskVirtualizer({ ids, completedTasks, scrollRef, activeIndex }: Options) {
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
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: ids.length + completedTasks.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowSize.current,
    measureElement: (element, entry, instance) => {
      rowSize.current = measureElement(element, entry, instance);
      return rowSize.current;
    },
    getItemKey: index => (index < ids.length ? ids[index] : `completed-${completedTasks[index - ids.length].id}`),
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

  const taskItems = inFlowItems.filter(item => item.index < ids.length);
  const completedItems = inFlowItems.filter(item => item.index >= ids.length);

  // The tasks shown in the flow, or null if none are (only completed tasks are in view)
  const visibleTasks: VisibleTasks | null = taskItems.length
    ? { first: taskItems[0].index, last: taskItems[taskItems.length - 1].index }
    : ids.length === 0
      ? { first: 0, last: -1 }
      : null;

  const pinned = pinnedItem && {
    item: pinnedItem,
    // Positioned within the tasks, which start after the top padding
    style: {
      position: "absolute",
      top: pinnedItem.start - scrollMargin - paddingTop,
      left: 0,
      right: 0
    } satisfies React.CSSProperties
  };

  return {
    containerRef,
    measureElement: virtualizer.measureElement,
    paddingTop,
    paddingBottom,
    taskItems,
    completedItems,
    visibleTasks,
    pinned
  };
}

export interface VisibleTasks {
  first: number;
  last: number;
}

export default useTaskVirtualizer;
