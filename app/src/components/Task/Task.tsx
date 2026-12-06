import { forwardRef, useCallback } from "react";

import { Container, CheckboxHitArea, Checkbox, Title, HighPriorityFlag, Loader } from "./Task.styles";

import TaskType from "@customTypes/task";
import useEditTaskModal from "@hooks/useEditTaskModal";
import useModifyTask from "@hooks/useModifyTask";
import { vibrate } from "@utilities/haptics";

interface Props extends TaskType {
  containerProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
  touchEvents?: import("@dnd-kit/core").DraggableSyntheticListeners;
}

const Task = forwardRef<HTMLButtonElement, Props>(
  ({ title, id, isCompleted, isLoading, priority, containerProps, touchEvents }, ref) => {
    const { openTaskModal } = useEditTaskModal();
    const modifyTask = useModifyTask();

    const onEditTask = useCallback(() => {
      openTaskModal(id);
    }, [openTaskModal, id]);

    const onToggleTaskCompletion = useCallback(() => {
      vibrate(!isCompleted ? "success" : "tap");
      modifyTask(id, {
        isCompleted: !isCompleted
      });
    }, [id, modifyTask, isCompleted]);

    const isDraggable = Boolean(touchEvents && Object.keys(touchEvents).length);

    return (
      <Container
        ref={ref}
        data-loading={isLoading ? "true" : "false"}
        onClick={onEditTask}
        data-priority={priority}
        {...containerProps}
      >
        {isLoading ? (
          <Loader color="#202020" size="1.7rem" isVisible={true} />
        ) : (
          <CheckboxHitArea
            onClick={e => e.stopPropagation()}
            data-drag-handle={isDraggable ? "true" : undefined}
            {...touchEvents}
          >
            <Checkbox
              type="checkbox"
              aria-label={`Mark ${title} ${isCompleted ? "incomplete" : "complete"}`}
              onChange={onToggleTaskCompletion}
              checked={isCompleted}
            />
          </CheckboxHitArea>
        )}
        <Title>{title}</Title>
        {priority === "high" && <HighPriorityFlag />}
      </Container>
    );
  }
);

Task.displayName = "Task";

export default Task;
