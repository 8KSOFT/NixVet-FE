import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        data-slot="input"
        className={cn(
          // Estilos base
          "min-h-10 h-10 w-full min-w-0 rounded-lg border border-input bg-white px-3 dark:bg-input/30 py-2 text-base shadow-none transition-[color,box-shadow,border-color] duration-200 selection:bg-primary/20 selection:text-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm sm:h-11",
          
          // Foco visível (WCAG 2.4.7): borda na cor de ação (>= 3:1) + halo suave.
          // Antes o foco era removido por completo.
          "outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 webkit-appearance-none",

          // Erro: borda destrutiva; o halo acompanha a cor do erro no foco.
          "aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/25",

          // Evita que o autofill/popup de valores salvos do navegador troque o
          // fundo (amarelo/azul) e a cor do texto do input
          "autofill:bg-white dark:autofill:bg-card autofill:text-foreground autofill:[-webkit-text-fill-color:var(--foreground)] autofill:[-webkit-box-shadow:0_0_0px_1000px_white_inset] dark:autofill:[-webkit-box-shadow:0_0_0px_1000px_var(--card)_inset] autofill:[transition:background-color_9999s_ease-in-out_0s]",

          className
        )}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }