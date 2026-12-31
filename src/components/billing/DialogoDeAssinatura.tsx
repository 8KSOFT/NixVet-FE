'use client';

import React, { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { PagamentoEmAndamento } from '@/components/billing/PagamentoEmAndamento';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useActivateBillingMutation, useBillingStatusQuery } from '@/hooks/apiHooks/useBilling';
import { useTenantMeQuery } from '@/hooks/apiHooks/useTenantSettings';
import { GA_EVENTS, readGaClientId, trackEvent } from '@/lib/analytics';
import { cpfCnpjCompleto, formatarCpfCnpj } from '@/lib/cpf-cnpj';
import { usePlanText } from '@/lib/i18n/plans';
import { acaoDoPlano } from '@/lib/plano-acao';
import { PLAN_BY_ID, type PlanId } from '@/lib/plans';
import { reservarAbaDePagamento, urlDePagamentoSegura } from '@/lib/url-pagamento';
import { cn } from '@/lib/utils';

const FORMAS = ['PIX', 'CREDIT_CARD', 'BOLETO'] as const;
type Forma = (typeof FORMAS)[number];

/** Conteúdo da janela: confirma o plano, abre o checkout e espera a confirmação. */
export function DialogoDeAssinatura({ plano, aoFechar }: { plano: PlanId; aoFechar: () => void }) {
  const { t } = useTranslation('common');
  const planText = usePlanText();
  const nome = planText(PLAN_BY_ID[plano]).name;
  const preco = PLAN_BY_ID[plano].price;

  /** Checkout aberto: a janela passa a esperar a confirmação. */
  const [pagamento, setPagamento] = useState<{ url: string; jaEra: boolean; abriu: boolean } | null>(null);
  const { data: billing } = useBillingStatusQuery({ aguardandoPagamento: !!pagamento });
  const { data: clinica } = useTenantMeQuery();
  const ativar = useActivateBillingMutation();
  const [forma, setForma] = useState<Forma>('PIX');
  // `null`: ninguém digitou, vale o documento já gravado na clínica.
  const [digitado, setDigitado] = useState<string | null>(null);
  const documento = digitado ?? formatarCpfCnpj(clinica?.cpf_cnpj ?? '');
  const troca = ['upgrade', 'downgrade'].includes(acaoDoPlano(plano, billing));

  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cpfCnpjCompleto(documento)) {
      toast.error(t('billingUpgrade.cpfRequiredError'));
      return;
    }
    // Antes da chamada: é intenção de assinar. Quem paga vira `purchase`, e
    // esse sai do webhook do Asaas no backend, nunca daqui.
    trackEvent(GA_EVENTS.BEGIN_CHECKOUT, { plan: plano, value: preco, currency: 'BRL', forma });

    const aba = reservarAbaDePagamento();
    try {
      const data = await ativar.mutateAsync({
        plan: plano,
        billingType: forma,
        cpfCnpj: documento.replace(/\D/g, ''),
        gaClientId: readGaClientId() ?? undefined,
      });
      const url = urlDePagamentoSegura(data?.paymentUrl);
      if (url) {
        setPagamento({
          url,
          // Já estava ativa neste plano: o status não serve de sinal de pagamento.
          jaEra: billing?.status === 'active' && billing.billingPlan === plano,
          abriu: aba.abrir(url),
        });
        return;
      }
      aba.fechar();
      if (data?.paymentUrl) {
        // Veio um destino fora do Asaas: não segue (lib/url-pagamento.ts).
        toast.error(t('billingUpgrade.paymentOpenError'));
        return;
      }
      toast.success(t('billingUpgrade.created'));
      aoFechar();
    } catch (error: unknown) {
      aba.fechar();
      toast.error(getApiErrorMessage(error, t('billingUpgrade.activateError')));
    }
  };

  if (pagamento) {
    return (
      <PagamentoEmAndamento
        url={pagamento.url}
        abriu={pagamento.abriu}
        confirmado={!pagamento.jaEra && billing?.status === 'active' && billing.billingPlan === plano}
        aoFechar={aoFechar}
      />
    );
  }

  return (
    <form onSubmit={confirmar} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {t(troca ? 'billingUpgrade.changeDialogTitle' : 'billingUpgrade.dialogTitle', { plan: nome })}
        </DialogTitle>
        <DialogDescription>{t(troca ? 'billingUpgrade.changeSubtitle' : 'billingUpgrade.dialogHint')}</DialogDescription>
      </DialogHeader>

      <p className="rounded-lg bg-muted px-4 py-3 text-sm">
        <span className="text-2xl font-bold">R${preco}</span>
        <span className="text-muted-foreground">{t('billingUpgrade.perMonth')}</span>
        <span className="mt-1 block text-muted-foreground">
          {t(billing?.status === 'trial' ? 'billingUpgrade.firstChargeTrial' : 'billingUpgrade.firstChargeNow')}
        </span>
      </p>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{t('billingUpgrade.paymentMethod')}</legend>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          {FORMAS.map((f) => (
            <label
              key={f}
              className={cn(
                'flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2.5 text-center text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                forma === f ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:border-primary/40',
              )}
            >
              <input
                type="radio"
                name="forma"
                value={f}
                checked={forma === f}
                onChange={() => setForma(f)}
                className="sr-only"
              />
              {t(`billingUpgrade.methods.${f}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <Label htmlFor="cpf-cnpj-cobranca">{t('billingUpgrade.cpfCnpj')}</Label>
        <Input
          id="cpf-cnpj-cobranca"
          inputMode="numeric"
          placeholder={t('billingUpgrade.cpfPlaceholder')}
          value={documento}
          onChange={(e) => setDigitado(formatarCpfCnpj(e.target.value))}
        />
        <p className="mt-1 text-xs text-muted-foreground">{t('billingUpgrade.cpfHint')}</p>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={aoFechar}>
          {t('billingUpgrade.cancel')}
        </Button>
        <Button type="submit" disabled={ativar.isPending}>
          {ativar.isPending && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />}
          {t('billingUpgrade.goToPayment')}
        </Button>
      </DialogFooter>
    </form>
  );
}
