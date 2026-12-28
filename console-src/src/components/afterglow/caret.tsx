// Adapted from Afterglow (MIT, (c) Daniel Schmidt), item "caret". https://afterglow.thebuilder.dk
// Changes: import paths, no all-caps.
import type * as React from "react";

import { cn } from "@/lib/utils";

function Caret({
  blink = true,
  className,
  ...props
}: React.ComponentProps<"span"> & { blink?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "terminal-caret text-accent",
        blink && "animate-caret",
        className
      )}
      data-slot="caret"
      {...props}
    />
  );
}

export { Caret };
