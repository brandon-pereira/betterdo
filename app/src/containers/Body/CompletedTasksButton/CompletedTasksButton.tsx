import { m, AnimatePresence } from "framer-motion";

import { Button, Container } from "./CompletedTasksButton.styles";

import formatNumber from "@utilities/formatNumber";

const variants = {
  entering: {
    y: -50,
    opacity: 0
  },
  entered: {
    y: 0,
    opacity: 1
  },
  exiting: {
    position: "absolute",
    y: 50,
    opacity: 0
  }
};

type Props = {
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  isLoading?: boolean;
  count?: number;
  hidden: boolean;
  isAllCaughtUp: boolean;
};

function CompletedTasksButton({ onClick, isAllCaughtUp, isLoading, count, hidden }: Props) {
  if (!count) {
    return null;
  }
  return (
    <Container
      layout="position"
      transition={{
        type: "tween"
      }}
      data-all-caught-up={isAllCaughtUp ? "true" : "false"}
    >
      <Button hidden={hidden || count === 0} isLoading={isLoading} loaderColor="#888" onClick={onClick}>
        <AnimatePresence initial={false}>
          <m.span
            style={{ display: "inline-block" }}
            variants={variants}
            initial="entering"
            animate="entered"
            exit="exiting"
            key={count}
            transition={{
              type: "tween",
              duration: 0.5
            }}
          >
            {formatNumber(count)}
          </m.span>
        </AnimatePresence>
        {" completed tasks"}
      </Button>
    </Container>
  );
}

export default CompletedTasksButton;
