import React from "react";
import { LookPhoneArt } from "./LookPhoneArt";

/**
 * A look's drawn set behind a page that is not a game screen: the landing screen and the site pages (2026-11-12). It is the
 * phone's own set (LookPhoneArt), so a look reads the same on the landing screen as on the solo and room screens that follow.
 * Nothing in Today, where the page keeps its cones and lights.
 */
export const LookPageArt: React.FC = React.memo(() => (
  <div className="look-page-art" aria-hidden="true" data-role="look-page-art">
    <LookPhoneArt />
  </div>
));

LookPageArt.displayName = "LookPageArt";

export default LookPageArt;
