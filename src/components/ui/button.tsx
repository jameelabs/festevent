import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-xl border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none select-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-[#007AFF]/20 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-button-primary text-button-foreground shadow-sm [&_svg]:text-button-foreground hover:bg-[var(--core-button-hover,#0062CC)]",
        outline:
          "border-black/[0.08] bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-muted/70 dark:border-white/10 aria-expanded:bg-muted",
        secondary:
          "bg-button-soft text-button-text hover:opacity-90 aria-expanded:opacity-90",
        ghost:
          "hover:bg-black/[0.04] hover:text-foreground aria-expanded:bg-black/[0.04] dark:hover:bg-white/[0.06]",
        destructive:
          "bg-[#FDECE6] text-[#C83E14] hover:bg-[#FAD8CD] focus-visible:border-[#E85A28] focus-visible:ring-[#E85A28]/20",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-8 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xs: "h-6 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        lg: "h-9 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        icon: "size-8",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7",
        "icon-lg": "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  tourTitle,
  tourDescription,
  tourCategory,
  tourShortcut,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    tourTitle?: string
    tourDescription?: string
    tourCategory?: string
    tourShortcut?: string
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-tour-title={tourTitle}
      data-tour-desc={tourDescription}
      data-tour-category={tourCategory}
      data-tour-shortcut={tourShortcut}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
