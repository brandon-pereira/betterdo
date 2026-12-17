import { useMemo } from "react";
import { styled } from "@linaria/react";
import { colord } from "colord";

import BetterDo from "@components/Icon/svgs/betterdo.svg";
import BaseBanner from "@components/Banner";
import useCurrentListId from "@hooks/useCurrentListId";
import useListDetails from "@hooks/useListDetails";

import BaseConfetti from "./Confetti";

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

const Confetti = styled(BaseConfetti)`
  width: 100%;
  height: 100vh;
`;

const DEFAULT_COLORS = ["#228BE6", "#66A80F", "#F03E3E", "#FAB005"];

interface Props {
  celebrate: boolean;
}

export default function AllCaughtUpBanner({ celebrate }: Props) {
  const currentListId = useCurrentListId();
  const { error, list } = useListDetails(currentListId);
  const { color, type } = list;

  // Memoized so a re-render doesn't burst the confetti again
  const colors = useMemo(
    () =>
      color && type === "default"
        ? [color, colord(color).darken(0.5).toHex(), colord(color).lighten(0.5).toHex()]
        : DEFAULT_COLORS,
    [color, type]
  );

  if (list.tasks?.length !== 0 || error) {
    return null;
  }

  return (
    <Wrapper>
      <Confetti fire={celebrate} colors={colors} />
      <Banner icon={BetterDo} body="You're all caught up!" />
    </Wrapper>
  );
}
