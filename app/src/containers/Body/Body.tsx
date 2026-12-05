import { lazy, Suspense, useCallback, useRef } from "react";
import { arrayMoveImmutable } from "array-move";
import { LayoutGroup, AnimatePresence } from "framer-motion";
import { Container, TaskContainer, Scroller } from "./Body.styles";
import CompletedTasksButton from "./CompletedTasksButton";
import { ServerErrorBanner } from "./Banners";
import customLists from "@utilities/customLists";
import AddTaskPlaceholder from "@components/AddTask/AddTaskPlaceholder";
import useListDetails from "@hooks/useListDetails";
import useCurrentListId from "@hooks/useCurrentListId";
import useModifyList from "@hooks/useModifyList";
import useCompletedTasks from "@hooks/useCompletedTasks";
import useListJustCleared from "@hooks/useListJustCleared";
import type Task from "@customTypes/task";

// Started eagerly (not on first render) so these chunks download in parallel
// with the initial session/list fetches; tasks can't render without them.
const addTaskImport = import("@components/AddTask");
const AddTask = lazy(() => addTaskImport);
const taskListImport = import("./TaskList");
const TaskList = lazy(() => taskListImport);

const NotificationBanner = lazy(() => import("./NotificationBanner"));

const AllCaughtUpBanner = lazy(() => import("./AllCaughtUp"));

// Stable, so the task list can tell when its tasks actually change
const EMPTY_TASKS: Task[] = [];

function Body() {
  const currentListId = useCurrentListId();
  const { list, loading, error } = useListDetails(currentListId);
  const [isCompletedTasksIncluded, setIncludeCompletedTasks] = useCompletedTasks();
  const modifyList = useModifyList();
  const isJustCleared = useListJustCleared(list.id, list.tasks?.length);
  const scrollRef = useRef<HTMLDivElement>(null);

  const onSortEnd = useCallback(
    ({ oldIndex, newIndex }: { oldIndex: number; newIndex: number }) => {
      // Indexes match, no change
      if (oldIndex === newIndex) {
        return;
      }
      try {
        modifyList(currentListId, {
          tasks: arrayMoveImmutable(list.tasks || [], oldIndex, newIndex)
        });
      } catch (err) {
        console.error(err);
      }
    },
    [list, currentListId, modifyList]
  );

  const isAllCaughtUp = Boolean(
    !error && !loading && list.tasks && list.tasks.length === 0 && !isCompletedTasksIncluded
  );

  const customListConfig = customLists.find(cl => list.id === cl.id);
  const hideAddTaskInput = Boolean(error || customListConfig?.disableTaskCreation);

  return (
    <Container>
      <Suspense>
        <NotificationBanner />
      </Suspense>
      {/* layoutScroll lets the tasks' layout animations account for scrolling */}
      <Scroller ref={scrollRef} layoutScroll>
        <Suspense fallback={<AddTaskPlaceholder isAbsolute={isAllCaughtUp} isHidden={!!hideAddTaskInput} />}>
          <AddTask isAbsolute={isAllCaughtUp} isHidden={hideAddTaskInput} />
        </Suspense>
        {!error && (
          <LayoutGroup>
            <TaskContainer>
              <Suspense>
                <TaskList
                  listId={list.id || currentListId}
                  tasks={list.tasks || EMPTY_TASKS}
                  // Completed tasks are only shown when requested
                  completedTasks={(isCompletedTasksIncluded && list.completedTasks) || EMPTY_TASKS}
                  scrollRef={scrollRef}
                  onSortEnd={customListConfig ? undefined : onSortEnd}
                />
              </Suspense>
              {/* If not loaded, show completed tasks button */}
              <CompletedTasksButton
                isAllCaughtUp={isAllCaughtUp}
                hidden={(loading && !isCompletedTasksIncluded) || error || list.additionalTasks === 0}
                count={list.additionalTasks}
                isLoading={loading && isCompletedTasksIncluded}
                onClick={() => setIncludeCompletedTasks(true)}
              />
            </TaskContainer>
          </LayoutGroup>
        )}
        <AnimatePresence initial={false}>
          {isAllCaughtUp && (
            <Suspense>
              <AllCaughtUpBanner celebrate={isJustCleared} />
            </Suspense>
          )}
        </AnimatePresence>
        {error && <ServerErrorBanner />}
      </Scroller>
    </Container>
  );
}

export default Body;
