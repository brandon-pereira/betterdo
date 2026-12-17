import { useCallback } from "react";
import { create as createConfetti } from "canvas-confetti";

interface Props {
  // Bursts once, when mounted with this set
  fire: boolean;
  colors: string[];
  className?: string;
}

export default function Confetti({ fire, colors, className }: Props) {
  const fireOnMount = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas || !fire) return;
      const confetti = createConfetti(canvas, { resize: true });
      confetti({ colors, particleCount: 50, shapes: ["square"], spread: 80, scalar: 1.8 });
      return () => confetti.reset();
    },
    [fire, colors]
  );

  return <canvas ref={fireOnMount} className={className} />;
}
