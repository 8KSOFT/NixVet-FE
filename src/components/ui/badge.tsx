import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full px-3 py-1 text-xs whitespace-nowrap transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary:
          "bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
        destructive:
          "bg-destructive text-white focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40 [a&]:hover:bg-destructive/90",
        veterinarian: "bg-emerald-100 text-emerald-800 dark:bg-state-success-bg dark:text-state-success-fg [a&]:hover:bg-emerald-100",
        reception: "bg-sky-100 text-sky-800 dark:bg-state-info-bg dark:text-state-info-fg [a&]:hover:bg-sky-100",
        intern: "bg-violet-100 text-violet-800 dark:bg-wa-pink-bg dark:text-wa-pink [a&]:hover:bg-violet-100",
        manager: "bg-amber-100 text-amber-800 dark:bg-state-warning-bg dark:text-state-warning-fg [a&]:hover:bg-amber-100",
        admin: "bg-red-100 text-red-800 dark:bg-state-danger-bg dark:text-state-danger-fg [a&]:hover:bg-red-100",
        success: "bg-state-success-bg text-state-success-fg",
        warning: "bg-state-warning-bg text-state-warning-fg",
        danger: "bg-state-danger-bg text-state-danger-fg",
        info: "bg-state-info-bg text-state-info-fg",
        outline:
          "border-border text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        ghost: "[a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        link: "text-primary underline-offset-4 [a&]:hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span";

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
