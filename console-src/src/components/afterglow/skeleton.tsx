// Adapted from Afterglow (MIT, (c) Daniel Schmidt), item "skeleton". https://afterglow.thebuilder.dk
// Changes: import paths, no all-caps.
import type * as React from "react";

import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-none bg-surface-2 motion-reduce:animate-none",
        className
      )}
      data-slot="skeleton"
      {...props}
    />
  );
}

export { Skeleton };
