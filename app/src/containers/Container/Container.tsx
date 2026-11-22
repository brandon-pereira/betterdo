import { _Container } from "./Container.styles";

import useHamburgerNav from "@hooks/useHamburgerNav";
import useChromeColor from "@hooks/useChromeColor";

function Container({ children }: { children: React.ReactNode }) {
  const [isMobileNavVisible] = useHamburgerNav();
  const { listColor } = useChromeColor();

  // Helmet promotes the chrome color onto the document root (via useThemeColor);
  // children keep the plain list color via this local override.
  return (
    <_Container
      data-mobile-nav={isMobileNavVisible ? "true" : "false"}
      style={{ "--current-list-color": listColor } as React.CSSProperties}
    >
      {children}
    </_Container>
  );
}

export default Container;
