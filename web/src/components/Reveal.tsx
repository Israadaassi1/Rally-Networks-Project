"use client";

import { createContext, useContext, type CSSProperties, type ElementType, type ReactNode } from "react";

// In the deck, slides are translated in and out of view, so an
// IntersectionObserver is unreliable (an off-screen slide may never be seen).
// Instead the Deck tells each slide whether it is the active one, and a slide's
// reveals play whenever it becomes active — robust however you arrive, and the
// entrance replays each visit. Default true, so a <Reveal> used outside a
// provider is simply visible.
export const SlideActiveContext = createContext(true);

export default function Reveal({
  as: Tag = "div",
  kind = "reveal",
  className = "",
  style,
  children,
}: {
  as?: ElementType;
  kind?: "reveal" | "stagger";
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const active = useContext(SlideActiveContext);
  // For the wipe, the clip sits on an inner span so the element keeps its full
  // box; a self-clipped element would collapse to nothing.
  return (
    <Tag className={`${kind} ${className}`} data-visible={active ? "true" : "false"} style={style}>
      {kind === "reveal" ? <span className="reveal-in">{children}</span> : children}
    </Tag>
  );
}
