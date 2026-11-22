import { useLayoutEffect, useRef } from "react";

const ROOT_COLOR_VAR = "--current-list-color";

/**
 * Tints the browser chrome (toolbar / status bar) for as long as the caller is
 * mounted. Sets both the theme-color meta tag and the root background color:
 * Safari 26+ ignores theme-color and samples the html/body background instead
 * (see globalStyles.css).
 */
function useThemeColor(color: string) {
  const meta = useRef<HTMLMetaElement | null>(null);

  useLayoutEffect(() => {
    const element = document.createElement("meta");
    element.name = "theme-color";
    document.head.append(element);
    meta.current = element;
    return () => {
      element.remove();
      document.documentElement.style.removeProperty(ROOT_COLOR_VAR);
    };
  }, []);

  useLayoutEffect(() => {
    meta.current!.content = color;
    document.documentElement.style.setProperty(ROOT_COLOR_VAR, color);
  }, [color]);
}

export default useThemeColor;
