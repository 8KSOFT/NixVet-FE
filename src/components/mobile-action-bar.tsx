"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QUICK_CREATE_ACTIONS, type QuickCreateAction } from "@/config/quick-create";
import { escolherAtalhos, rotaSemBarra } from "@/lib/mobile-action-bar";

interface MobileActionBarProps {
  menuAllow: Set<string>;
}

/** Chave de tradução do rótulo curto (cabe numa barra de 5 botões). */
function shortLabelKey(action: QuickCreateAction): string {
  return action.labelKey.replace("quickCreate.", "quickCreate.short.");
}

/**
 * Bottom bar de ações do backoffice mobile (PV-224). Aparece só abaixo de md
 * (1200px no tema do projeto, o mesmo ponto em que o menu lateral vira
 * gaveta); no desktop, o menu "+ Novo" da lateral cumpre esse papel. As ações
 * são as mesmas do "+ Novo" e respeitam a permissão do usuário.
 *
 * Enquanto está na tela, marca o <body> com `has-action-bar`: o CSS reserva o
 * espaço no fim da página e as outras barras fixas (checklist de implantação)
 * se empilham acima dela, em vez de ficarem por baixo.
 */
export function MobileActionBar({ menuAllow }: MobileActionBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useTranslation();
  const [moreOpen, setMoreOpen] = useState(false);

  const actions = useMemo(
    () => QUICK_CREATE_ACTIONS.filter((a) => menuAllow.has(a.menuKey)),
    [menuAllow],
  );
  const { visiveis, restantes } = useMemo(() => escolherAtalhos(actions), [actions]);
  const mostrar = visiveis.length > 0 && !rotaSemBarra(pathname);

  useEffect(() => {
    if (!mostrar) return;
    document.body.classList.add("has-action-bar");
    return () => document.body.classList.remove("has-action-bar");
  }, [mostrar]);

  if (!mostrar) return null;

  const go = (href: string) => {
    setMoreOpen(false);
    router.push(href);
  };

  const botao =
    "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold text-wa-ink-2 active:bg-wa-line-2";

  return (
    <>
      <nav
        aria-label={t("quickCreate.barTitle")}
        className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-stretch border-t border-wa-line bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,.06)] md:hidden"
      >
        {visiveis.map((action) => (
          <button key={action.key} type="button" onClick={() => go(action.href)} className={botao}>
            <action.icon className="size-5 shrink-0" />
            <span className="w-full truncate text-center">{t(shortLabelKey(action))}</span>
          </button>
        ))}
        {restantes.length > 0 && (
          <button type="button" onClick={() => setMoreOpen(true)} className={botao}>
            <LayoutGrid className="size-5 shrink-0" />
            <span className="w-full truncate text-center">{t("quickCreate.more")}</span>
          </button>
        )}
      </nav>

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="md:hidden">
          <DialogHeader>
            <DialogTitle>{t("quickCreate.menuTitle")}</DialogTitle>
            <DialogDescription className="sr-only">{t("quickCreate.barTitle")}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {restantes.map((action) => (
              <button
                key={action.key}
                type="button"
                onClick={() => go(action.href)}
                className="flex items-center gap-2 rounded-lg border border-wa-line bg-card p-3 text-left text-[13px] font-semibold text-wa-ink active:bg-wa-line-2"
              >
                <action.icon className="size-4 shrink-0" />
                <span className="min-w-0 break-words">{t(action.labelKey)}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
