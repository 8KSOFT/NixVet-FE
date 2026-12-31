'use client';

import React, { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { DialogoDeAssinatura } from '@/components/billing/DialogoDeAssinatura';
import { useBillingStatusQuery } from '@/hooks/apiHooks/useBilling';
import { usePodeGerirAssinatura } from '@/hooks/usePodeGerirAssinatura';
import { usePlanText } from '@/lib/i18n/plans';
import { acaoDoPlano } from '@/lib/plano-acao';
import { PLANS, type PlanId } from '@/lib/plans';
import { cn } from '@/lib/utils';

/**
 * Os planos à vista e a assinatura numa janela por cima: quem escolhe não sai
 * da tela em que está. Usada na tela de assinatura e na de conta bloqueada.
 */
export function CentralDePlano() {
  const { t } = useTranslation('common');
  const planText = usePlanText();
  const [escolhido, setEscolhido] = useState<PlanId | null>(null);
  const { data: billing } = useBillingStatusQuery();
  const podeGerir = usePodeGerirAssinatura();

  return (
    <>
      <div className="@container w-full">
        <div className="grid w-full grid-cols-1 gap-5 pt-3 @2xl:grid-cols-3">
          {PLANS.map((plan) => {
            const acao = acaoDoPlano(plan.id, billing);
            const atual = billing?.billingPlan === plan.id;
            const texto = planText(plan);
            const destaque = acao === 'upgrade' || (acao === 'assinar' && (atual || plan.highlight));
            return (
              <Card
                key={plan.id}
                className={cn(
                  'relative flex flex-col gap-4 p-5',
                  atual ? 'border-primary ring-2 ring-primary' : plan.highlight && 'border-primary/40',
                )}
              >
                {(atual || plan.highlight) && (
                  <span
                    className={cn(
                      'absolute -top-3 left-4 rounded-full px-3 py-0.5 text-xs font-bold shadow',
                      atual ? 'bg-foreground text-background' : 'bg-primary text-primary-foreground',
                    )}
                  >
                    {t(atual ? 'billingUpgrade.current' : 'billingUpgrade.popular')}
                  </span>
                )}
                <div>
                  <h3 className="text-lg font-semibold text-foreground">{texto.name}</h3>
                  <p className="mt-1">
                    <span className="text-3xl font-bold text-foreground">R${plan.price}</span>
                    <span className="text-sm text-muted-foreground">{t('billingUpgrade.perMonth')}</span>
                  </p>
                </div>
                <ul className="flex-1 space-y-2">
                  {texto.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-500 dark:text-state-success-fg" aria-hidden />
                      {f}
                    </li>
                  ))}
                </ul>
                {podeGerir && (
                <Button
                    type="button"
                    className="w-full"
                    variant={destaque ? 'default' : 'outline'}
                    disabled={acao === 'atual' || !billing}
                    onClick={() => setEscolhido(plan.id)}
                  >
                    {t(`billingUpgrade.actions.${acao}`)}
                  </Button>
              )}
              </Card>
            );
          })}
        </div>
      </div>

      {podeGerir === false && <p className="pt-3 text-sm text-muted-foreground">{t('billingUpgrade.adminOnly')}</p>}

      {/* Montada só quando aberta: cada escolha começa limpa. */}
      <Dialog open={!!escolhido} onOpenChange={(v) => !v && setEscolhido(null)}>
        {escolhido && (
          <DialogContent>
            <DialogoDeAssinatura plano={escolhido} aoFechar={() => setEscolhido(null)} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
