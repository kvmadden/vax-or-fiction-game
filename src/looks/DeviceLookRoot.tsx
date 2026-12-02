import React from "react";
import { useHostLook } from "./host-look";
import { LookRoot } from "./LookRoot";

/**
 * This device's own look on the pages that have no room to follow: the landing screen, solo play and the site pages
 * (2026-11-12). It reads the same remembered pick as the host's setup (host-look.ts), so a look picked on the landing
 * screen carries into solo play, the site pages, the host's big screen and a phone's join screen.
 */
export const DeviceLookRoot: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const look = useHostLook((state) => state.look);
  const patterns = useHostLook((state) => state.patterns);
  return <LookRoot look={look} patterns={patterns}>{children}</LookRoot>;
};

export default DeviceLookRoot;
