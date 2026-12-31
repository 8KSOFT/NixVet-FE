'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from '@/hooks/useTranslation';
import Link from 'next/link';
import {
  Settings,
  Clock,
  List,
  Layers,
  HeartPulse,
  Scissors,
  FlaskConical,
  Wrench,
  MessageSquare,
  Bot,
  Zap,
  DollarSign,
  CalendarOff,
  Landmark,
  Wallet,
  CreditCard,
  HeartHandshake,
  BadgeDollarSign,
  FileText,
  ShieldCheck,
  Package,
  Users,
  Stethoscope,
} from 'lucide-react';
import { podeAcessarSettings } from '@/lib/settings-access';
import { cn } from '@/lib/utils';
import { useMinhasPermissoesQuery } from '@/hooks/apiHooks/useMinhasPermissoes';

type NavSection = {
  label: string;
  items: { key: string; icon: React.ElementType; label: string }[];
};

// Observação sobre i18n: `label` (de seção e de item) guarda uma CHAVE de
// tradução (t()), não o texto literal — assim `s.label === '...'` abaixo
// continua funcionando como identificador estável em qualquer idioma. A
// tradução em si acontece só nos pontos de renderização, via t(section.label)
// / t(item.label).
const navSections: NavSection[] = [
  {
    label: 'settingsLayout.sectionGeral',
    items: [
      { key: '/settings', icon: Settings, label: 'settingsLayout.clinicData' },
      { key: '/settings/billing', icon: CreditCard, label: 'settingsLayout.subscriptionNfse' },
    ],
  },
  {
    label: 'settingsLayout.sectionAgenda',
    items: [
      { key: '/settings/hours', icon: Clock, label: 'settingsLayout.hours' },
      { key: '/settings/holidays', icon: CalendarOff, label: 'settingsLayout.holidays' },
      { key: '/settings/appointment-types', icon: List, label: 'settingsLayout.appointmentTypes' },
      { key: '/settings/resources', icon: Layers, label: 'settingsLayout.resources' },
    ],
  },
  {
    label: 'settingsLayout.sectionCatalog',
    items: [
      { key: '/settings/diseases', icon: HeartPulse, label: 'settingsLayout.diseases' },
      { key: '/settings/surgical-procedures', icon: Scissors, label: 'settingsLayout.surgicalProcedures' },
      { key: '/settings/exams', icon: FlaskConical, label: 'settingsLayout.exams' },
      { key: '/settings/materials', icon: Wrench, label: 'settingsLayout.materials' },
    ],
  },
  {
    label: 'settingsLayout.sectionFinance',
    items: [
      { key: '/settings/planos-saude', icon: HeartHandshake, label: 'settingsLayout.healthPlans' },
      { key: '/settings/pagamentos', icon: BadgeDollarSign, label: 'settingsLayout.paymentFees' },
      { key: '/settings/fiscal', icon: FileText, label: 'settingsLayout.fiscalSettings' },
    ],
  },
  {
    label: 'settingsLayout.sectionCommunicationAi',
    items: [
      { key: '/settings/whatsapp-numbers', icon: MessageSquare, label: 'settingsLayout.whatsappClinic' },
      { key: '/settings/chatbot', icon: Bot, label: 'settingsLayout.chatbotAi' },
      { key: '/settings/ai-costs', icon: DollarSign, label: 'settingsLayout.aiCosts' },
      { key: '/settings/automations', icon: Zap, label: 'settingsLayout.automations' },
    ],
  },
];

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const router = useRouter();
  const currentPathname = pathname ?? '';

  // inicia vazio/neutro (igual no server e no primeiro paint do client) e só lê
  // localStorage no useEffect abaixo — ler localStorage direto no corpo da
  // função quebra a hidratação, pois o server nunca tem acesso a ele.
  const [role, setRole] = useState('');
  const [menuAllow, setMenuAllow] = useState<Set<string>>(() => new Set());
  const [menuLoaded, setMenuLoaded] = useState(false);
  const { data: minhasPermissoes } = useMinhasPermissoesQuery();

  // Do servidor, não do localStorage (E20) — mesmo motivo do layout de `(app)`:
  // a cópia local só atualizava ao relogar e ignorava perfil customizado.
  useEffect(() => {
    if (!minhasPermissoes) return;
    setRole((minhasPermissoes.role || '').toLowerCase());
    setMenuAllow(new Set(minhasPermissoes.menu));
    setMenuLoaded(true);
  }, [minhasPermissoes]);

  const isSuperAdmin = role === 'superadmin';
  const canManageTerms = ['admin', 'manager', 'superadmin'].includes(role);

  // Quem não tem a chave 'settings' (recepção, estagiário, veterinário) só
  // entra aqui por Produtos: não vê as seções gerais, que o mandariam de volta
  // ao dashboard a cada clique (PV-190).
  const geral = menuLoaded && menuAllow.has('settings') ? navSections : [];

  // GRUPO 7 — "Termos da Clínica" visível só para admin/manager
  let sections = canManageTerms
    ? geral.map((s) =>
        s.label === 'settingsLayout.sectionGeral'
          ? {
              ...s,
              items: [
                ...s.items,
                { key: '/settings/clinic-terms', icon: FileText, label: 'settingsLayout.clinicTerms' },
              ],
            }
          : s,
      )
    : geral;

  // Fase 2 (reestruturação de navegação): Produtos e Equipe saíram da sidebar
  // fixa e moraram pra dentro de Configurações — cada um com sua seção, visível
  // só se o usuário tiver a chave de RBAC correspondente (mesmas chaves
  // 'products'/'team' já usadas em toda a checagem de menu do app).
  const contextualSections: NavSection[] = [];
  if (menuAllow.has('products')) {
    contextualSections.push({
      label: 'settingsLayout.sectionInventory',
      items: [{ key: '/settings/produtos', icon: Package, label: 'settingsLayout.products' }],
    });
  }
  if (menuAllow.has('team')) {
    contextualSections.push({
      label: 'settingsLayout.sectionTeam',
      items: [
        { key: '/settings/team', icon: Users, label: 'settingsLayout.team' },
        { key: '/settings/specialties', icon: Stethoscope, label: 'settingsLayout.specialties' },
      ],
    });
  }
  const catalogIdx = sections.findIndex((s) => s.label === 'settingsLayout.sectionCatalog');
  sections =
    catalogIdx >= 0
      ? [...sections.slice(0, catalogIdx + 1), ...contextualSections, ...sections.slice(catalogIdx + 1)]
      : [...sections, ...contextualSections];

  // "Perfis de Acesso" (RBAC) visível para admin/manager — o catálogo de permissões em si
  // é restrito a superadmin no backend, então fica em "Plataforma" (ver platformItems).
  if (canManageTerms) {
    sections = [
      ...sections,
      {
        label: 'settingsLayout.sectionAccess',
        items: [{ key: '/settings/access-control/profiles', icon: ShieldCheck, label: 'settingsLayout.accessProfiles' }],
      },
    ];
  }

  // Guarda de RBAC: esconder um item do menu não impede que alguém chegue
  // aqui pela URL. Cada rota exige a sua chave (`lib/settings-access.ts`):
  // Produtos pede 'products', Equipe pede 'team', o resto pede 'settings'.
  // Produtos não pede 'settings' junto: recepção, estagiário e veterinário têm
  // 'products' sem 'settings' (PV-190). Só roda depois que `menuAllow` foi
  // populado (menuLoaded) — antes disso o Set está vazio e redirecionaria
  // por engano até usuários com permissão.
  useEffect(() => {
    if (!menuLoaded) return;
    if (!podeAcessarSettings(currentPathname, menuAllow)) router.replace('/dashboard');
  }, [currentPathname, menuAllow, menuLoaded, router]);

  const platformItems = isSuperAdmin
    ? [
        { key: '/superadmin/clinics', icon: Landmark, label: 'settingsLayout.clinicsGlobal' },
        { key: '/superadmin/finance', icon: Wallet, label: 'settingsLayout.financeGlobal' },
        { key: '/superadmin/access-control/permissions', icon: ShieldCheck, label: 'settingsLayout.permissionsCatalog' },
      ]
    : [];

  return (
    <div className="flex flex-col gap-4 md:flex-row md:gap-6">
      {/* Mobile / tablet: dropdown de navegação */}
      <div className="md:hidden">
        <select
          value={currentPathname}
          onChange={(e) => router.push(e.target.value)}
          className="w-full rounded-lg border border-border dark:border-input bg-card px-3 py-2 text-sm font-medium text-foreground"
        >
          {platformItems.length > 0 && (
            <optgroup label={t('settingsLayout.platform')}>
              {platformItems.map((item) => (
                <option key={item.key} value={item.key}>
                  {t(item.label)}
                </option>
              ))}
            </optgroup>
          )}
          {sections.map((section) => (
            <optgroup key={section.label} label={t(section.label)}>
              {section.items.map((item) => (
                <option key={item.key} value={item.key}>
                  {t(item.label)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {/* Desktop: sidebar completa */}
      <div className="hidden w-56 shrink-0 md:block">
        <nav className="flex flex-col gap-0.5 rounded-lg border border-border bg-card p-1.5">
          {platformItems.length > 0 && (
            <>
              <p className="px-3 pt-2 pb-1 text-xs font-semibold text-muted-foreground">
                {t('settingsLayout.platform')}
              </p>
              {platformItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentPathname === item.key || currentPathname.startsWith(`${item.key}/`);
                return (
                  <Link
                    key={item.key}
                    href={item.key}
                    className={cn(
                      'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {t(item.label)}
                  </Link>
                );
              })}
              <div className="my-1 border-t border-border" />
            </>
          )}
          {sections.map((section) => (
            <div key={section.label}>
              <p className="px-3 pt-2 pb-1 text-xs font-semibold text-muted-foreground">
                {t(section.label)}
              </p>
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  currentPathname === item.key ||
                  (item.key !== '/settings' && currentPathname.startsWith(`${item.key}/`));
                return (
                  <Link
                    key={item.key}
                    href={item.key}
                    className={cn(
                      'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {t(item.label)}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
