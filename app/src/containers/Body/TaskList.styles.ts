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
