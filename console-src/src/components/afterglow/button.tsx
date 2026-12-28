// Adapted from Afterglow (MIT, (c) Daniel Schmidt), item "button". https://afterglow.thebuilder.dk
// Changes: import paths, no all-caps, a border with 3:1 contrast.
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-none border font-mono font-bold whitespace-nowrap transition duration-150 ease-terminal active:transition-none disabled:pointer-events-none disabled:opacity-40 data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    defaultVariants: { size: "default", variant: "outline" },
    variants: {
      size: {
        default: "h-9 px-3.5 text-1xs",
        icon: "size-9",
        "icon-sm": "size-8",
        lg: "h-11 px-6 text-xs",
        sm: "h-8 gap-1.5 px-2.5 text-2xs",
      },
      variant: {
        outline: "border-faint text-foreground hover:-translate-y-px hover:bg-surface-2 active:translate-y-px",
      },
    },
  }
);

function Button({
  className,
  variant = "outline",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      className={cn(buttonVariants({ className, size, variant }))}
      data-size={size}
      data-slot="button"
      data-variant={variant}
      {...props}
    />
  );
}

export { Button, buttonVariants };
