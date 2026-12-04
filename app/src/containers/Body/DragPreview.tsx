import { LiftedTask } from "./TaskList.styles";

import TaskType from "@customTypes/task";
import Task from "@components/Task";

function DragPreview({ task }: { task: TaskType }) {
  return (
    <LiftedTask data-drag-overlay>
      <Task {...task} />
    </LiftedTask>
  );
}

export default DragPreview;
