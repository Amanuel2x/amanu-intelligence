// Adapted from Afterglow (MIT, (c) Daniel Schmidt), item "led". https://afterglow.thebuilder.dk
// Changes: a flat square marker in the colour of --k, filled or hollow; no glow, no Status line.
import type * as React from "react";

import { cn } from "@/lib/utils";

function Led({ className, hollow, ...props }: React.ComponentProps<"span"> & { hollow?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2 shrink-0 border border-(--k)", !hollow && "bg-(--k)", className)}
      data-slot="led"
      {...props}
    />
  );
}

export { Led };
