"use client";

import React, { useLayoutEffect, useState, useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  CreditCard,
  Settings,
  LogOut,
  Bell,
  AlertOctagon,
  UserRound,
  MessageSquare,
  PackageX,
  Receipt,
  Menu,
  User,
  ChevronDown,
  Lock,
  Search,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { planMeetsRequirement } from "@/lib/plans";
import { destroySession } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useProfileQuery } from "@/hooks/apiHooks/useUsers";
import { saudacaoDoUsuario } from "@/lib/saudacao";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { SeletorDeTema } from "@/components/tema/SeletorDeTema";
import { TemaDaAreaLogada } from "@/components/tema/TemaDaAreaLogada";
import { fetchPublicBranding } from "@/lib/branding";
import { useMinhasPermissoesQuery } from '@/hooks/apiHooks/useMinhasPermissoes';
import { useBillingStatus } from "@/hooks/useBillingStatus";
import { TrialBanner } from "@/components/billing/TrialBanner";
import { AtalhoDoPlano } from "@/components/billing/AtalhoDoPlano";
import { EmailConfirmationBanner } from "@/components/onboarding/EmailConfirmationBanner";
import { SetupChecklistWidget } from "@/components/onboarding/SetupChecklistWidget";
import { useOnboardingStatusQuery } from "@/hooks/apiHooks/useOnboarding";
import { LogoCompactoDynamic } from "@/components/shared/componentizedImages/LogoCompactoDynamic";
import {
  useUnreadNotificationsCountQuery,
  useNotificationsListQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} from "@/hooks/apiHooks/useNotifications";
import {
  BALCAO_NAV_ITEM,
  BOTTOM_SECTION_KEYS,
  NAV_PLAN_REQUIREMENTS,
  NAV_SECTIONS,
  getVisibleNavSections,
  type NavSection,
} from "@/config/navigation";
import { CommandPalette } from "@/components/command-palette";
import { QuickCreateMenu } from "@/components/quick-create-menu";
import { MobileActionBar } from "@/components/mobile-action-bar";

const SIDEBAR_COLLAPSED_STORAGE_KEY = "nixvet:sidebar-collapsed";

// Chaves dos itens filhos do grupo "Financeiro" — vive fora do componente pra
// não virar um array novo (referência diferente) a cada render de SidebarNav.
const FINANCE_CHILD_KEYS = [
  "financeiro-receitas",
  "financeiro-custos",
  "budgets",
  "financeiro-receita",
];

function notificationTypeMeta(type: string, t: TFunction): {
  label: string;
  icon: React.ElementType;
  badgeClass: string;
} {
  if (type === "emergency") {
    return { label: t("notifications.types.emergency"), icon: AlertOctagon, badgeClass: "bg-red-100 text-red-600 dark:bg-state-danger-bg dark:text-state-danger-fg" };
  }
  if (type === "human_attention") {
    return { label: t("notifications.types.humanAttention"), icon: UserRound, badgeClass: "bg-amber-100 text-amber-600 dark:bg-state-warning-bg dark:text-state-warning-fg" };
  }
  if (type === "conversation_alert") {
    return {
      label: t("notifications.types.conversationAlert"),
      icon: MessageSquare,
      badgeClass: "bg-amber-100 text-amber-600 dark:bg-state-warning-bg dark:text-state-warning-fg",
    };
  }
  if (type === "low_stock") {
    return { label: t("notifications.types.lowStock"), icon: PackageX, badgeClass: "bg-amber-100 text-amber-600 dark:bg-state-warning-bg dark:text-state-warning-fg" };
  }
  if (type === "payment_reminder") {
    return { label: t("notifications.types.paymentReminder"), icon: Receipt, badgeClass: "bg-amber-100 text-amber-600 dark:bg-state-warning-bg dark:text-state-warning-fg" };
  }
  return { label: t("notifications.types.default"), icon: Bell, badgeClass: "bg-primary/10 text-primary" };
}

function NotificationsBell() {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);

  const { data: unreadCount = 0 } = useUnreadNotificationsCountQuery();
  const { data: list = [], isLoading: loading } = useNotificationsListQuery(open);
  // Trava defensiva: a API já é chamada com `limit: 50`, mas um backend que
  // acumula notificação duplicada sem parar (visto ao vivo: uma conversa de
  // WhatsApp travada gerando um alerta novo a cada ~5min, sem nunca marcar as
  // anteriores) pode devolver muito mais que isso. Renderizar centenas/milhares
  // de cards de uma vez trava o thread principal por vários segundos — essa
  // é a rede de segurança do lado do cliente, independente do que a API mandar.
  const visibleList = list.length > 50 ? list.slice(0, 50) : list;
  const markReadMutation = useMarkNotificationReadMutation();
  const markAllReadMutation = useMarkAllNotificationsReadMutation();

  const markRead = async (id: string) => {
    try {
      await markReadMutation.mutateAsync(id);
    } catch {}
  };

  const markAllRead = async () => {
    try {
      await markAllReadMutation.mutateAsync();
    } catch {}
  };

  return (
    <>
      <Button
        variant="outline"
        size="icon"
        className="relative size-8.5 rounded-wa border-wa-line bg-card text-wa-ink-2 shadow-none hover:bg-wa-line-2 hover:text-wa-ink"
        onClick={() => setOpen(true)}
        aria-label={t("notifications.title")}
      >
        <Bell className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white ring-2 ring-card">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-105">
          <SheetHeader className="flex flex-row items-center justify-between gap-3 space-y-0 border-b p-4 pr-14">
            <div className="min-w-0">
              <SheetTitle className="text-base">
                {t("notifications.title")}
              </SheetTitle>
              <SheetDescription className="sr-only">
                {t("shared.notificationsPanel")}
              </SheetDescription>
            </div>
            {list.some((n) => !n.is_read) && (
              <Button
                variant="ghost"
                size="sm"
                className="h-auto shrink-0 py-1 text-xs text-primary hover:text-[color:var(--primary-hover)]"
                onClick={() => void markAllRead()}
              >
                {t("notifications.markAllRead")}
              </Button>
            )}
          </SheetHeader>
          <ScrollArea className="min-h-0 flex-1 bg-muted/40">
            {loading ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                {t("notifications.loading")}
              </p>
            ) : list.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                {t("notifications.empty")}
              </p>
            ) : (
              <div className="flex flex-col gap-2 p-3">
                {visibleList.map((n) => {
                  const meta = notificationTypeMeta(n.type, t);
                  const Icon = meta.icon;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      className={cn(
                        "flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition-colors duration-150",
                        n.is_read
                          ? "border-border bg-card hover:bg-muted/60"
                          : "border-primary/20 bg-primary/4 hover:bg-primary/8",
                      )}
                      onClick={() => void markRead(n.id)}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                          meta.badgeClass,
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-muted-foreground">
                            {meta.label}
                          </span>
                          {!n.is_read && (
                            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-foreground">
                          {n.message}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </SheetContent>
      </Sheet>
    </>
  );
}

// NAV_SECTIONS, NAV_PLAN_REQUIREMENTS e os tipos NavLeaf/NavGroup/NavItem/NavSection
// vivem em src/config/navigation.ts — fonte única compartilhada pela Sidebar,
// pelo Command Palette e pelo menu "+ Novo".

function getActiveKey(pathname: string): string {
  if (pathname.includes("/profile")) return "profile";
  if (pathname.includes("/superadmin/finance"))
    return "finance-admin";
  if (pathname.includes("/superadmin/suporte"))
    return "support-admin";
  if (pathname.includes("/ajuda")) return "help";
  if (pathname.includes("/superadmin/clinics"))
    return "clinics-admin";
  if (pathname.includes("/patients")) return "patients";
  if (pathname.includes("/owners")) return "owners";
  if (pathname.includes("/balcao")) return "balcao";
  if (pathname.includes("/calendar")) return "calendar";
  if (pathname.includes("/settings")) return "settings";
  if (pathname.includes("/medical-records")) return "medical-records";
  if (pathname.includes("/prescriptions")) return "prescriptions";
  if (pathname.includes("/exams")) return "exams";
  if (pathname.includes("/internacoes")) return "hospitalizations";
  if (pathname.includes("/termos")) return "clinical-terms";
  if (pathname.includes("/financeiro/orcamentos")) return "budgets";
  if (pathname.includes("/financeiro/lancamentos"))
    return "financeiro-lancamentos";
  if (pathname.includes("/financeiro/contas-pagar"))
    return "financeiro-contas-pagar";
  if (pathname.includes("/financeiro/planos-saude"))
    return "financeiro-planos-saude";
  if (pathname.includes("/financeiro/fluxo"))
    return "financeiro-fluxo";
  if (pathname.includes("/financeiro/receitas"))
    return "financeiro-receitas";
  if (pathname.includes("/financeiro/custos-pagamento"))
    return "financeiro-custos";
  if (pathname.includes("/financeiro/receita"))
    return "financeiro-receita";
  if (pathname.includes("/financeiro")) return "financeiro";
  if (pathname.includes("/whatsapp")) return "whatsapp";
  if (
    pathname.includes("/chatbot-workflows") ||
    pathname.includes("/settings/chatbot")
  )
    return "chatbot";
  return "dashboard";
}

// Tooltip elegante (Radix) só quando a sidebar está recolhida — expandida já
// mostra o rótulo por extenso, então o tooltip nativo/duplicado seria ruído.
function NavTooltip({
  collapsed,
  label,
  children,
}: {
  collapsed: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (!collapsed) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

interface SidebarNavProps {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  menuAllow: Set<string>;
  activeKey: string;
  brandName: string;
  brandLogo: string | null;
  variant?: "medical" | "light";
  onNavigate?: () => void;
  billingPlan: string | null;
  isSuperAdmin: boolean;
  /** Trial vencido/assinatura suspensa: menu fica visível mas nenhum item navega pro destino real — todos levam pra /billing/upgrade. */
  blocked?: boolean;
  /** Drawer mobile (Sheet): mostra rodapé com idioma, já que ali some do header. */
  isMobile?: boolean;
}

function SidebarNav({
  collapsed,
  setCollapsed,
  menuAllow,
  activeKey,
  brandName,
  variant = "medical",
  onNavigate,
  billingPlan,
  isSuperAdmin,
  blocked = false,
  isMobile = false,
}: SidebarNavProps) {
  const isNavItemLocked = (key: string) => {
    if (isSuperAdmin) return false;
    if (blocked) return key !== "help";
    const requiredPlan = NAV_PLAN_REQUIREMENTS[key];
    return !!requiredPlan && !planMeetsRequirement(billingPlan, requiredPlan);
  };
  /**
   * Item bloqueado navega pra tela de plano em vez do destino real — cadeado
   * sozinho, sem link, é menos claro sobre o que fazer. "Ajuda" é exceção:
   * continua indo pro destino de verdade, é a porta de saída pra quem acha
   * que o bloqueio está errado (ex.: já pagou) abrir um chamado.
   */
  const navHref = (key: string, href: string) => (blocked && key !== "help" ? "/billing/upgrade" : href);
  const { t } = useTranslation("common");
  const medical = variant === "medical";

  // grupos colapsáveis — auto-abre se algum filho estiver ativo
  const financeActive =
    FINANCE_CHILD_KEYS.includes(activeKey) || activeKey === "financeiro";
  const [openGroups, setOpenGroups] = useState<Set<string>>(
    () => new Set(financeActive ? ["financeiro"] : []),
  );

  // auto-abre o grupo quando um filho se torna ativo
  React.useEffect(() => {
    if (FINANCE_CHILD_KEYS.includes(activeKey)) {
      setOpenGroups((prev) => new Set([...prev, "financeiro"]));
    }
  }, [activeKey]);

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      // if/else e não ternário: um ternário como statement descarta o valor
      // que ele existe para produzir, e o lint trata isso como expressão sem
      // efeito. O comportamento é idêntico.
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const linkClass = (isActive: boolean, isChild = false) =>
    cn(
      "flex items-center gap-2.5 rounded-wa transition-colors duration-150",
      isChild ? "px-3 py-1.5 text-xs" : "px-2.5 py-2.25 text-[13.5px] font-medium",
      medical
        ? isActive
          ? "bg-white/12 text-white"
          : isChild
            ? "text-white/95 hover:bg-white/6 hover:text-white"
            : "text-white/95 hover:bg-white/6 hover:text-white"
        : isActive
          ? "bg-primary/12 text-primary font-medium"
          : isChild
            ? "text-muted-foreground/70 hover:bg-muted hover:text-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
      collapsed && "justify-center px-2",
    );

  // filtra seções e itens por permissão (mesma checagem usada no Command Palette e no "+ Novo").
  // SidebarNav é instanciado duas vezes (aside desktop + Sheet mobile) com o
  // mesmo menuAllow, então sem memo esse filtro rodava em dobro a cada render
  // — e de novo em qualquer re-render de DashboardLayout que nada tem a ver
  // com o menu (ex.: só o billing/onboarding terminando de carregar).
  const { mainSections, bottomSections } = useMemo(() => {
    const visibleSections = getVisibleNavSections(NAV_SECTIONS, menuAllow);
    // superadmin/configurações renderizam fora da área de scroll (ver abaixo),
    // pra ficarem sempre ancoradas no rodapé da sidebar — e não só "o último
    // item da lista", que soma vazio no meio quando o menu principal é curto.
    return {
      mainSections: visibleSections.filter((s) => !BOTTOM_SECTION_KEYS.has(s.sectionKey)),
      bottomSections: visibleSections.filter((s) => BOTTOM_SECTION_KEYS.has(s.sectionKey)),
    };
  }, [menuAllow]);

  // bloco "Admin" do rodapé vem recolhido por padrão — abre sozinho se algum item dele estiver ativo
  const adminSectionKeys = bottomSections.flatMap((s) => s.items.map((i) => i.key));
  const [adminOpen, setAdminOpen] = useState(() => adminSectionKeys.includes(activeKey));
  React.useEffect(() => {
    if (adminSectionKeys.includes(activeKey)) setAdminOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

  const renderSectionItems = (section: NavSection) => (
    <div key={section.sectionKey} className="flex flex-col gap-0.5">
      {section.items.map((item) => {
        if (item.type === "group") {
          const isOpen = openGroups.has(item.key);
          const groupActive =
            activeKey === item.key ||
            item.children.some((c) => c.key === activeKey);
          const visibleChildren = item.children.filter((c) =>
            menuAllow.has(c.key),
          );

          return (
            <React.Fragment key={item.key}>
            <div>
              {/* cabeçalho do grupo */}
              <NavTooltip collapsed={collapsed} label={t(item.labelKey)}>
                <button
                  type="button"
                  onClick={() => toggleGroup(item.key)}
                  className={cn(
                    linkClass(groupActive && !isOpen),
                    "w-full",
                    collapsed && "justify-center",
                  )}
                >
                  <item.icon
                    className={cn(
                      "shrink-0 stroke-[1.5]",
                      collapsed ? "size-5" : "size-5",
                    )}
                  />
                  {!collapsed && (
                    <>
                      <span className="flex-1 text-left text-xs">
                        {t(item.labelKey)}
                      </span>
                      <ChevronDown
                        className={cn(
                          "size-3.5 shrink-0 transition-transform duration-300 ease-out",
                          isOpen && "rotate-180",
                        )}
                      />
                    </>
                  )}
                </button>
              </NavTooltip>

              {/* filhos */}
              {!collapsed && (
                <div
                  className={cn(
                    "ml-3 mt-0.5 overflow-hidden border-l pl-2.5 border-white/6 transition-[max-height,opacity] duration-500 ease-in-out will-change-[max-height,opacity]",
                    isOpen
                      ? "max-h-[999px] opacity-100 pointer-events-auto"
                      : "max-h-0 opacity-0 pointer-events-none",
                  )}
                >
                  {visibleChildren.map((child) => (
                    <React.Fragment key={child.key}>
                      <Link
                        href={navHref(child.key, child.href)}
                        onClick={() => onNavigate?.()}
                        prefetch={false}
                        className={cn(
                          linkClass(activeKey === child.key, true),
                          isNavItemLocked(child.key) && "opacity-50",
                        )}
                      >
                        <child.icon className="size-3.5 shrink-0 stroke-[1.5]" />
                        <span className="flex-1">{t(child.labelKey)}</span>
                        {isNavItemLocked(child.key) && (
                          <Lock className="size-3 shrink-0 opacity-60" />
                        )}
                      </Link>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
            </React.Fragment>
          );
        }

        const Icon = item.icon;
        const isActive = activeKey === item.key;
        return (
          <React.Fragment key={item.key}>
            <NavTooltip collapsed={collapsed} label={t(item.labelKey)}>
              <Link
                href={navHref(item.key, item.href)}
                onClick={() => onNavigate?.()}
                prefetch={false}
                className={cn(linkClass(isActive), isNavItemLocked(item.key) && "opacity-50")}
              >
                <Icon
                  className={cn(
                    "shrink-0 stroke-[1.5]",
                    collapsed ? "size-5" : "size-5",
                  )}
                />
                {!collapsed && (
                  <span className="flex-1 text-[12px]">{t(item.labelKey)}</span>
                )}
                {!collapsed && isNavItemLocked(item.key) && (
                  <Lock className="size-3 shrink-0 opacity-60" />
                )}
              </Link>
            </NavTooltip>
          </React.Fragment>
        );
      })}
    </div>
  );

  return (
    <div className="flex flex-col h-full">
      <div className={cn("flex items-center h-16 px-4 shrink-0")}>
        <div
          className={cn(
            "flex w-full items-center",
            collapsed ? "justify-center" : "justify-between gap-2",
          )}
        >
          {!collapsed && (
            <div className="flex min-w-0 items-center gap-2">
              <LogoCompactoDynamic width="22" height="22" />
              <h1 className="font-heading text-[17px] font-bold leading-none tracking-tight">
                <span className="text-white">{brandName.substring(0, 6)}</span>
                <span className="text-white/95">
                  {brandName.substring(6, 9)}
                </span>
              </h1>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white/70 transition-colors duration-200 hover:bg-white/10 hover:text-white md:inline-flex"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            {collapsed ? (
              <ChevronsRight className="size-5" />
            ) : (
              <ChevronsLeft className="size-5" />
            )}
          </Button>
        </div>
      </div>

      <div className={cn("flex flex-col gap-1.5 px-4 pb-1 md:gap-2 md:pb-2", collapsed && "px-2")}>
        {/* Balcão (PDV) é um sistema à parte, não um item da lista: botão
            sólido de destaque no topo, acima do "+ Novo" (o mais forte vem
            primeiro; o "+ Novo" fica colado na lista, que é o que ele cria). */}
        {menuAllow.has(BALCAO_NAV_ITEM.key) && (
          <NavTooltip collapsed={collapsed} label={t(BALCAO_NAV_ITEM.labelKey)}>
            <Link
              href={navHref(BALCAO_NAV_ITEM.key, BALCAO_NAV_ITEM.href)}
              onClick={() => onNavigate?.()}
              prefetch={false}
              aria-current={activeKey === BALCAO_NAV_ITEM.key ? "page" : undefined}
              className={cn(
                "flex w-full items-center justify-center gap-1.5 rounded-wa bg-white py-1.75 text-[13.5px] font-semibold text-wa-brand-700 dark:text-shell shadow-sm transition-colors duration-150 hover:bg-white/90 md:py-2.25",
                activeKey === BALCAO_NAV_ITEM.key && "ring-2 ring-white/40 ring-offset-2 ring-offset-wa-brand-600",
                collapsed && "px-0",
                isNavItemLocked(BALCAO_NAV_ITEM.key) && "opacity-50",
              )}
            >
              <BALCAO_NAV_ITEM.icon className="size-3.5 shrink-0" />
              {!collapsed && <span>{t(BALCAO_NAV_ITEM.labelKey)}</span>}
            </Link>
          </NavTooltip>
        )}
        <QuickCreateMenu menuAllow={menuAllow} collapsed={collapsed} />
      </div>

      <ScrollArea className="flex-1 min-h-0 overflow-y-auto py-2 ">
        <nav className="flex flex-col gap-2 px-4 pt-2 pb-3">
          {mainSections.map(renderSectionItems)}
        </nav>
      </ScrollArea>

      {menuAllow.has("settings") && !isSuperAdmin && (
        <AtalhoDoPlano billingPlan={billingPlan} collapsed={collapsed} onNavigate={onNavigate} blocked={blocked} />
      )}

      {/* superadmin/configurações — bloco fixo ancorado no rodapé da sidebar
          (fora da área de scroll), como no mockup. pb generoso + safe-area p/
          o último item não ficar sob a barra do navegador/home indicator no mobile. */}
      {bottomSections.length > 0 && (
        <div
          className={cn(
            "flex shrink-0 flex-col border-t px-4",
            medical ? "border-white/5" : "border-border",
          )}
        >
          {!collapsed && (
            <button
              type="button"
              onClick={() => setAdminOpen((prev) => !prev)}
              className={cn(
                "-mx-4 flex cursor-pointer items-center justify-between px-4 py-3.5 text-[10.5px] font-bold transition-colors duration-150",
                medical
                  ? "text-white/90 hover:bg-white/6 hover:text-white"
                  : "text-muted-foreground/70 hover:bg-muted hover:text-foreground",
              )}
            >
              <span>Admin</span>
              <ChevronDown
                className={cn(
                  "size-3 shrink-0 transition-transform duration-300 ease-out",
                  adminOpen && "rotate-180",
                )}
              />
            </button>
          )}
          {/* grid-template-rows em fr (não max-height fixo) — anima suave com base
              no tamanho real do conteúdo, em vez de esticar o easing por uma
              distância enorme (0→999px) que fazia o movimento parecer travado.
              Só UMA propriedade anima (a altura da track); padding-bottom fica
              sempre presente (não é condicional) pra não mudar a altura natural
              do conteúdo no meio da transição, e sem opacity correndo em
              paralelo — duas propriedades animando ao mesmo tempo é o que
              costuma parecer "com engasgo" em vez de um movimento só. */}
          <div
            className={cn(
              "grid transition-[grid-template-rows] duration-300 ease-in-out will-change-[grid-template-rows]",
              collapsed || adminOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
            )}
          >
            <div
              className={cn(
                "flex min-h-0 flex-col gap-2 overflow-hidden",
                // Padding só existe quando a seção está de fato aberta —
                // aplicado incondicional, ele não comprime junto com a
                // grid-row indo a 0fr (padding nunca fica menor que o
                // próprio valor), sobrando uma faixa fantasma mesmo com o
                // conteúdo "fechado". Sem padding nenhum, a altura natural
                // do bloco vai a zero de verdade.
                (collapsed || adminOpen) && (collapsed ? "pt-3" : "pt-2"),
                (collapsed || adminOpen) && "[padding-bottom:calc(1rem+env(safe-area-inset-bottom))]",
                collapsed || adminOpen ? "pointer-events-auto" : "pointer-events-none",
              )}
            >
              {bottomSections.map(renderSectionItems)}
            </div>
          </div>
        </div>
      )}

      {/* No mobile o LanguageSwitcher some do header (evita estourar a largura da
          tela) — reaparece aqui, no rodapé do drawer. */}
      {isMobile && (
        <div
          className={cn(
            "flex shrink-0 items-center justify-between gap-2 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
            medical ? "bg-black/10" : "border-t border-border",
          )}
        >
          <span
            className={cn(
              "text-xs font-medium",
              medical ? "text-white/95" : "text-muted-foreground",
            )}
          >
            {t("shared.language")}
          </span>
          <LanguageSwitcher variant={medical ? "subtle" : "default"} />
        </div>
      )}
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsedState] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [brandName, setBrandName] = useState("NixVet");
  const [brandLogo, setBrandLogo] = useState<string | null>(null);

  const router = useRouter();
  const pathname = usePathname();
  const currentPathname = pathname ?? "";
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const billing = useBillingStatus();
  const { data: onboardingStatus } = useOnboardingStatusQuery();
  const { data: minhasPermissoes } = useMinhasPermissoesQuery();

  /**
   * Menu e papel **derivados** da resposta do servidor (E20), não guardados em
   * estado.
   *
   * ─── Por que derivar e não `useState` + `useEffect` ────────────────────────
   * A primeira versão guardava os dois em estado e os preenchia num efeito
   * (`setMenuAllow(new Set(minhasPermissoes.menu))`). Isso montava um laço de
   * render: um `Set` novo nunca é igual ao anterior para o React, então cada
   * disparo do efeito re-renderizava; e cada render que produzisse um
   * `minhasPermissoes` com identidade nova disparava o efeito outra vez. O
   * `placeholderData` inline do hook garantia essa identidade nova a cada render
   * enquanto a chamada estava em voo (ver o bloco de doc de
   * `useMinhasPermissoes`) — os dois defeitos juntos fecharam o ciclo.
   *
   * Estado só existe para o que o usuário muda. Isto é uma **função** da resposta
   * do servidor: derivar torna o laço impossível em vez de improvável, e ainda faz
   * o `useMemo` de `visibleSections` (chaveado em `[menuAllow]`) voltar a acertar,
   * o que antes recomputava o filtro de `NAV_SECTIONS` em todo render — em dobro,
   * porque `SidebarNav` é instanciado duas vezes.
   *
   * O estado anterior nascia vazio para não ler `localStorage` no initializer e
   * quebrar a hidratação. Isso continua respeitado: o `placeholderData` do hook é
   * quem lê `localStorage`, e só no cliente.
   */
  const menuAllow = useMemo(
    () => new Set(minhasPermissoes?.menu ?? []),
    [minhasPermissoes?.menu],
  );
  const headerRole = minhasPermissoes?.role ?? "";

  const activeKey = getActiveKey(currentPathname);

  // Retomada automática: quem é admin de uma clínica que ainda não terminou
  // o cadastro guiado (horário/tipos de atendimento obrigatórios) é mandado
  // de volta pro wizard em vez de navegar num sistema pela metade. Só admin
  // — um funcionário comum não tem como resolver isso mesmo.
  useEffect(() => {
    if (!onboardingStatus || onboardingStatus.complete) return;
    if (headerRole !== "admin") return;
    router.replace("/register");
  }, [onboardingStatus, headerRole, router]);

  const setCollapsed = (value: boolean) => {
    setCollapsedState(value);
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, value ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  // useLayoutEffect (não useEffect) para aplicar o valor salvo antes do browser
  // pintar a tela — evita o "flash" de sidebar expandida por um frame antes de
  // recolher. É um valor puramente cosmético (largura), então o pequeno
  // mismatch de hidratação é aceitável (mesmo trade-off de um toggle de tema).
  useLayoutEffect(() => {
    try {
      const stored = localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
      if (stored === "1") setCollapsedState(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Bloqueado de verdade (não superadmin, status carregado e vencido/suspenso).
  // Usado tanto pro redirect quanto pra trocar `children` por uma tela de
  // bloqueio NO MESMO RENDER — só o redirect (useEffect) sempre deixava a
  // página real desenhar por um instante antes de trocar de rota, e nesse
  // instante ela tentava carregar dados que a API já barra (402), sobrando
  // toast de erro genérico + tabela vazia. Trocando o conteúdo já no render,
  // não sobra brecha nenhuma pra esse flash.
  const isBillingBlocked =
    headerRole !== "superadmin" &&
    !billing.loading &&
    (billing.status === "trial_expired" || billing.status === "suspended");
  // /billing/upgrade (resolver o bloqueio) e /ajuda (pedir ajuda se acha que
  // o bloqueio está errado — ex.: já pagou) continuam acessíveis mesmo
  // bloqueado. Sem isso, quem precisa abrir um chamado pra se destravar
  // ficava preso do mesmo jeito.
  const isOnUpgradePage = currentPathname.includes("/billing/upgrade");
  const isAllowedWhileBlocked = isOnUpgradePage || currentPathname.includes("/ajuda");

  useEffect(() => {
    if (isBillingBlocked && !isAllowedWhileBlocked) {
      router.replace("/billing/upgrade");
    }
  }, [isBillingBlocked, isAllowedWhileBlocked, router]);

  useEffect(() => {
    fetchPublicBranding().then((branding) => {
      setBrandName(branding.appName || "NixVet");
      setBrandLogo(branding.logoUrl);
    });
  }, []);

  // Limpeza completa de propósito: cache do React Query fica em memória e
  // sobrevive a um router.push (é o mesmo processo JS) — sem isso, trocar de
  // conta (ex.: superadmin → admin de outro tenant) podia mostrar por um
  // instante (ou até indefinidamente, dentro do staleTime) dados em cache da
  // sessão anterior. window.location.href força reload completo, garantindo
  // que absolutamente nenhum estado em memória sobreviva à troca de sessão —
  // o mesmo caminho que o logout automático por 401 já usava (src/lib/axios.ts).
  const handleLogout = async () => {
    queryClient.clear();
    if (typeof window !== "undefined") {
      // O cookie de sessão é HttpOnly: só o backend consegue apagá-lo, e é
      // ele também quem revoga o refresh token (senão a sessão seguiria viva
      // no servidor depois do "sair").
      await destroySession();
      window.location.href = "/login";
      return;
    }
    router.push("/login");
  };

  const roleLabel = headerRole
    ? t(`roles.${headerRole}`, { defaultValue: headerRole })
    : t("header.roleUnknown");

  // Foto do usuário logado no avatar do header; sem foto, segue nas iniciais.
  const { data: headerProfile } = useProfileQuery();
  const saudacao = saudacaoDoUsuario(headerProfile?.name, roleLabel);

  return (
    <div className="flex min-h-screen bg-background">
      <TemaDaAreaLogada />
      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        menuAllow={menuAllow}
      />

      <a
        href="#conteudo-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg focus:ring-2 focus:ring-ring"
      >
        {t("a11y.skipToContent")}
      </a>

      {/* Desktop sidebar — painel sólido (menos camadas que card + sombra) */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 border-r border-shell bg-shell text-sidebar-foreground transition-[width] duration-200 ease-out",
          collapsed ? "w-(--app-sidebar-w-collapsed)" : "w-(--app-sidebar-w)",
          "hidden md:flex flex-col",
        )}
      >
        <SidebarNav
          collapsed={collapsed}
          setCollapsed={setCollapsed}
          menuAllow={menuAllow}
          activeKey={activeKey}
          brandName={brandName}
          brandLogo={brandLogo}
          variant="medical"
          billingPlan={billing.billingPlan}
          isSuperAdmin={headerRole === "superadmin"}
          blocked={isBillingBlocked}
        />
      </aside>

      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          side="left"
          // h-dvh (viewport dinâmico): 100vh no mobile inclui a área atrás da
          // barra do navegador e cortava o final do menu.
          className="w-[min(100%,280px)] h-dvh border-0 bg-shell p-0 text-sidebar-foreground shadow-none [&>button]:text-white [&>button]:ring-offset-sidebar"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{t("appShell.menu")}</SheetTitle>
            <SheetDescription>{t("appShell.mainNavigation")}</SheetDescription>
          </SheetHeader>
          <SidebarNav
            collapsed={false}
            setCollapsed={setCollapsed}
            menuAllow={menuAllow}
            activeKey={activeKey}
            brandName={brandName}
            brandLogo={brandLogo}
            variant="medical"
            onNavigate={() => setMobileNavOpen(false)}
            billingPlan={billing.billingPlan}
            isSuperAdmin={headerRole === "superadmin"}
            blocked={isBillingBlocked}
            isMobile
          />
        </SheetContent>
      </Sheet>

      {/* Main content */}
      <div
        className={cn(
          "flex flex-col flex-1 min-w-0 transition-[margin-left] duration-200 ease-out",
          collapsed
            ? "md:ml-(--app-sidebar-w-collapsed)"
            : "md:ml-(--app-sidebar-w)",
        )}
      >
        {/* Header — só borda, sem sombra (composição mais leve) */}
        <header className="sticky top-0 z-40 flex h-(--app-header-h) items-center justify-between gap-3 border-b border-wa-line bg-card px-4 lg:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 text-muted-foreground lg:hidden md:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label={t("shared.openMenu")}
            >
              <Menu className="size-5" />
            </Button>
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden max-w-85 flex-1 items-center gap-2.5 rounded-wa border border-wa-line bg-wa-line-2 px-3 py-2 text-wa-ink-3 transition-colors duration-150 hover:border-wa-brand-500/40 sm:flex"
            >
              <Search className="size-4 shrink-0" />
              <span className="flex-1 text-left text-[13.5px]">{t("shared.search")}</span>
              <kbd className="rounded-[5px] border border-wa-line bg-card px-1.5 py-0.5 text-xs font-semibold text-wa-ink-2">
                Ctrl+K
              </kbd>
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground transition-colors duration-200 hover:text-primary sm:hidden"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Buscar"
            >
              <Search className="size-5" />
            </Button>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <QuickCreateMenu menuAllow={menuAllow} variant="header" />
            {/* Some do header no mobile (evita estourar a largura da tela) —
                reaparece no rodapé do drawer de navegação mobile. */}
            <LanguageSwitcher variant="wa" className="hidden sm:flex" />
            <NotificationsBell />
            <span
              className="hidden text-[13.5px] text-wa-ink-2 sm:inline"
              title={headerProfile?.name ?? undefined}
            >
              {t("header.greeting")}{" "}
              <strong className="font-semibold text-wa-ink">
                {saudacao.primeiroNome}
              </strong>
              {saudacao.primeiroNome !== roleLabel && roleLabel && (
                <span className="ml-1.5 text-[12px] text-wa-ink-2">· {roleLabel}</span>
              )}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar className="size-8 cursor-pointer transition-shadow duration-200 hover:ring-2 hover:ring-wa-brand-500/25">
                    {headerProfile?.photo_url ? (
                      <AvatarImage
                        src={headerProfile.photo_url}
                        alt={headerProfile.name ?? ""}
                        className="object-cover"
                      />
                    ) : null}
                    <AvatarFallback className="bg-wa-brand-600 text-[12.5px] font-bold text-primary-foreground">
                      {saudacao.iniciais}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild>
                  <Link
                    href="/profile"
                    className="flex items-center gap-2"
                  >
                    <User className="size-4" />
                    {t("userMenu.profile")}
                  </Link>
                </DropdownMenuItem>
                {menuAllow.has("settings") && (headerRole === "admin" || headerRole === "superadmin") && (
                  <DropdownMenuItem asChild>
                    <Link href="/settings/billing" className="flex items-center gap-2">
                      <CreditCard className="size-4" />
                      {t("userMenu.plan")}
                    </Link>
                  </DropdownMenuItem>
                )}
                {menuAllow.has("settings") && (
                  <DropdownMenuItem asChild>
                    <Link
                      href="/settings"
                      className="flex items-center gap-2"
                    >
                      <Settings className="size-4 text-black dark:text-current" />
                      {t("userMenu.settings")}
                    </Link>
                  </DropdownMenuItem>
                )}
                <SeletorDeTema papel={headerRole} />
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="flex items-center gap-2"
                  onClick={handleLogout}
                >
                  <LogOut className="size-4" />
                  {t("userMenu.logout")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <EmailConfirmationBanner />
        <TrialBanner billing={billing} />

        <main id="conteudo-principal" tabIndex={-1} className="flex-1 px-5 lg:px-8 pt-(--app-main-py) pb-(--app-main-py) outline-none">
          {isBillingBlocked && !isAllowedWhileBlocked ? (
            // Nunca desenha a página real aqui — ela dispararia suas próprias
            // buscas de dados, que a API já barra com 402, sobrando toast de
            // erro genérico + tabela vazia até o redirect (abaixo) trocar de
            // rota. Essa troca já acontece no mesmo render, então isto só
            // aparece por um instante bem curto.
            <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center text-muted-foreground">
              <Lock className="size-8 opacity-60" />
              <p className="text-sm">{t("appShell.redirectingToPlans")}</p>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      <MobileActionBar menuAllow={menuAllow} />
      <SetupChecklistWidget />
    </div>
  );
}
