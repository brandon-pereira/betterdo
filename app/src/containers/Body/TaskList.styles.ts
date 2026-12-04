import { styled } from "@linaria/react";
import { m } from "framer-motion";

// flow-root keeps each task's bottom margin inside its row, so the
// virtualizer's measurements include the spacing between tasks
export const Row = styled.div`
  display: flow-root;
`;

export const AnimatedRow = styled(m.div)`
  display: flow-root;
`;

export const TaskRows = styled(m.div)`
  position: relative;
`;

// The copy of a task that follows the pointer while it's dragged
export const LiftedTask = styled.div`
  pointer-events: none;
  & > button {
    animation: task-lift 150ms ease-out forwards;
  }
  /* Set while it settles into place after being dropped */
  [data-dropping] & > button {
    animation: task-settle 250ms ease-out forwards;
  }
  @keyframes task-lift {
    to {
      transform: scale(1.01);
      box-shadow:
        0 10px 24px rgba(0, 0, 0, 0.28),
        0 2px 6px rgba(0, 0, 0, 0.2);
    }
  }
  /* Ends at the task's usual look */
  @keyframes task-settle {
    from {
      transform: scale(1.01);
      filter: brightness(1.1);
      box-shadow:
        0 10px 24px rgba(0, 0, 0, 0.28),
        0 2px 6px rgba(0, 0, 0, 0.2);
    }
  }
`;
