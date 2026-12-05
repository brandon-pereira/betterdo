import { styled } from "@linaria/react";
import BaseReactCanvasConfetti from "react-canvas-confetti";
import { colord } from "colord";
import type { CreateTypes } from "canvas-confetti";

import BetterDo from "@components/Icon/svgs/betterdo.svg";
import BaseBanner from "@components/Banner";
import useCurrentListId from "@hooks/useCurrentListId";
import useListDetails from "@hooks/useListDetails";

const Wrapper = styled.div`
  position: relative;
  flex: 1;
  overflow: hidden;
`;

const Banner = styled(BaseBanner)`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  margin: 5rem 0;
`;

const ReactCanvasConfetti = styled(BaseReactCanvasConfetti)`
  width: 100%;
  height: 100vh;
`;

interface Props {
  celebrate: boolean;
}

export default function AllCaughtUpBanner({ celebrate }: Props) {
  const currentListId = useCurrentListId();
  const { error, list } = useListDetails(currentListId);

  if (list.tasks?.length !== 0 || error) {
    return null;
  }

  // Called once, when the canvas mounts
  const fireOnMount = (confetti: CreateTypes | null) => {
    if (!confetti || !celebrate) return;
    confetti({
      colors:
        list?.color && list?.type === "default"
          ? [list.color, colord(list.color).darken(0.5).toHex(), colord(list.color).lighten(0.5).toHex()]
          : ["#228BE6", "#66A80F", "#F03E3E", "#FAB005"],
      particleCount: 50,
      shapes: ["square"],
      spread: 80,
      scalar: 1.8
    });
  };

  return (
    <Wrapper>
      <ReactCanvasConfetti refConfetti={fireOnMount} />
      <Banner icon={BetterDo} body="You're all caught up!" />
    </Wrapper>
  );
}
