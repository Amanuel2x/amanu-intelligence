// Adapted from Afterglow (MIT, (c) Daniel Schmidt), item "connector". https://afterglow.thebuilder.dk
// Changes: import paths, no all-caps.
import type * as React from "react";

import { cn } from "@/lib/utils";

function Connector({
  className,
  direction = "right",
  ...props
}: React.ComponentProps<"span"> & { direction?: "left" | "right" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative block h-px w-full max-w-104 bg-line-strong",
        className
      )}
      data-direction={direction}
      data-slot="connector"
      {...props}
    >
      <span
        className={cn(
          "-top-0.5 absolute size-[5px] bg-line-strong",
          direction === "right" ? "left-0" : "right-0"
        )}
      />
    </span>
  );
}

export { Connector };
