'use client';

import { reservarAbaDePagamento, urlDePagamentoSegura } from '@/lib/url-pagamento';
import React, { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import {
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  FileText,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CentralDePlano } from '@/components/billing/CentralDePlano';
import { SituacaoNfse } from '@/components/billing/SituacaoNfse';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import {
  useBillingStatusQuery,
  useBillingInvoicesQuery,
  usePaymentLinkMutation,
  useCancelBillingMutation,
} from '@/hooks/apiHooks/useBilling';
import { usePodeGerirAssinatura } from '@/hooks/usePodeGerirAssinatura';
import { usePlanFullLabel } from '@/lib/i18n/plans';
import { useCurrencyFormatter } from '@/lib/i18n/currency';

const STATUS_CONFIG: Record<string, { labelKey: string; color: string; icon: React.ElementType }> = {
  active: { labelKey: 'settingsBilling.status.active', color: 'text-green-600 dark:text-state-success-fg bg-green-50 dark:bg-state-success-bg border-green-200 dark:border-state-success-fg/30', icon: CheckCircle2 },
  trial: { labelKey: 'settingsBilling.status.trial', color: 'text-blue-600 dark:text-state-info-fg bg-blue-50 dark:bg-state-info-bg border-blue-200 dark:border-state-info-fg/30', icon: Clock },
  trial_expired: { labelKey: 'settingsBilling.status.trialExpired', color: 'text-orange-600 dark:text-state-warning-fg bg-orange-50 dark:bg-state-warning-bg border-orange-200 dark:border-state-warning-fg/30', icon: AlertTriangle },
  overdue: { labelKey: 'settingsBilling.status.overdue', color: 'text-red-600 dark:text-state-danger-fg bg-red-50 dark:bg-state-danger-bg border-red-200 dark:border-state-danger-fg/30', icon: AlertTriangle },
  suspended: { labelKey: 'settingsBilling.status.suspended', color: 'text-muted-foreground bg-muted border-border', icon: XCircle },
  cancelled: { labelKey: 'settingsBilling.status.cancelled', color: 'text-muted-foreground bg-muted border-border', icon: XCircle },
};

export default function BillingSettingsPage() {
  const { t } = useTranslation();
  const planFullLabel = usePlanFullLabel();
  const fmt = useCurrencyFormatter();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const [aguardandoPagamento, setAguardandoPagamento] = useState(false);
  const { data: billing, isLoading: loadingStatus } = useBillingStatusQuery({ aguardandoPagamento });
  const podeGerir = usePodeGerirAssinatura() === true;
  const { data: invoices = [], isLoading: loadingInvoices } = useBillingInvoicesQuery({ enabled: podeGerir });
  const paymentLinkMutation = usePaymentLinkMutation();
  const cancelMutation = useCancelBillingMutation();
  const paying = paymentLinkMutation.isPending;
  const cancelling = cancelMutation.isPending;

  const handlePayPending = async () => {
    const aba = reservarAbaDePagamento();
    try {
      const data = await paymentLinkMutation.mutateAsync();
      const destino = urlDePagamentoSegura(data?.paymentUrl);
      if (destino) {
        setAguardandoPagamento(true);
        if (!aba.abrir(destino)) {
          // Pop-up bloqueado: o clique no aviso é um gesto novo e passa.
          toast.info(t('billingUpgrade.waiting.blocked'), {
            action: { label: t('billingUpgrade.waiting.open'), onClick: () => window.open(destino, '_blank', 'noopener,noreferrer') },
          });
        }
        return;
      }
      aba.fechar();
      if (data?.paymentUrl) {
        toast.error(t('settingsBilling.getChargeError'));
      } else {
        toast.info(t('settingsBilling.noPendingCharge'));
      }
    } catch (error: unknown) {
      aba.fechar();
      toast.error(getApiErrorMessage(error, t('settingsBilling.getChargeError')));
    }
  };

  const handleCancel = async () => {
    if (!confirmCancel) { setConfirmCancel(true); return; }
    try {
      await cancelMutation.mutateAsync();
      setConfirmCancel(false);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsBilling.cancelPlanError')));
    }
  };

  const cfg = billing ? (STATUS_CONFIG[billing.status] ?? STATUS_CONFIG.suspended) : null;

  const daysLeft = billing?.trialEndsAt
    ? Math.max(0, Math.ceil((new Date(billing.trialEndsAt).getTime() - Date.now()) / 86400000))
    : null;

  const cancelAtDate = billing?.cancelAt ? new Date(billing.cancelAt).toLocaleDateString('pt-BR') : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-foreground">{t('settingsBilling.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('settingsBilling.subtitle')}</p>
      </div>

      {/* Status card */}
      {loadingStatus ? (
        <Card className="flex items-center justify-center p-8">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </Card>
      ) : billing && cfg ? (
        <Card className="p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${cfg.color}`}>
                <cfg.icon className="size-3.5" />
                {t(cfg.labelKey)}
              </div>

              {billing.billingPlan && (
                <p className="text-base font-semibold text-foreground">
                  {planFullLabel(billing.billingPlan)}
                </p>
              )}

              {billing.status === 'trial' && daysLeft !== null && (
                <p className="text-sm text-muted-foreground">
                  {t('settingsBilling.trialExpiresPrefix')} <strong>{t('settingsBilling.daysCount', { count: daysLeft })}</strong>
                  {billing.trialEndsAt && ` (${new Date(billing.trialEndsAt).toLocaleDateString('pt-BR')})`}
                </p>
              )}

              {cancelAtDate && (
                <p className="text-sm text-orange-700 dark:text-state-warning-fg">
                  {t('settingsBilling.cancelScheduledPrefix')} <strong>{cancelAtDate}</strong>
                </p>
              )}
            </div>

            {podeGerir && billing.hasSubscription && ['active', 'overdue', 'read_only'].includes(billing.status) && (
              <Button size="sm" variant={billing.status === 'active' ? 'outline' : 'default'} onClick={handlePayPending} disabled={paying}>
                {paying ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CreditCard className="mr-2 size-4" />}
                {billing.status === 'active' ? t('settingsBilling.payPendingCharge') : t('settingsBilling.regularizePayment')}
              </Button>
            )}
          </div>
        </Card>
      ) : null}

      {/* Planos: escolher e pagar sem sair da tela */}
      <div>
        <h2 className="mb-1 text-base font-semibold text-foreground">{t('settingsBilling.plansTitle')}</h2>
        <p className="mb-3 text-xs text-muted-foreground">{t('settingsBilling.plansDescription')}</p>
        <CentralDePlano />
      </div>

      {/* Invoices */}
      {podeGerir && (
        <div>
          <h2 className="mb-3 text-base font-semibold text-foreground">{t('settingsBilling.invoicesTitle')}</h2>
          <p className="text-xs text-muted-foreground mb-3">
            {t('settingsBilling.invoicesDescription')}
          </p>
          {loadingInvoices ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> {t('settingsBilling.loading')}
            </div>
          ) : invoices.length === 0 ? (
            <Card className="flex flex-col items-center gap-2 p-8 text-center">
              <FileText className="size-8 text-slate-200 dark:text-muted-foreground" />
              <p className="text-sm text-muted-foreground">{t('settingsBilling.noInvoices')}</p>
            </Card>
          ) : (
            <Card className="divide-y overflow-hidden">
              {invoices.map((inv, i) => {
                const hasNfse = inv.status === 'ISSUED' && (inv.pdfUrl || inv.invoiceUrl);
                return (
                  <div key={i} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {new Date(inv.date).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                      </p>
                      <SituacaoNfse status={inv.status} detalhe={inv.statusDetail} />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-semibold text-foreground">
                        {fmt(inv.value)}
                      </span>
                      {hasNfse ? (
                        <a
                          href={inv.pdfUrl ?? inv.invoiceUrl ?? '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 rounded-md bg-green-50 dark:bg-state-success-bg border border-green-200 dark:border-state-success-fg/30 text-green-700 dark:text-state-success-fg px-2 py-1 text-xs font-medium hover:bg-green-100 dark:hover:bg-state-success-fg/20 transition-colors"
                        >
                          <FileText className="size-3" /> {t('settingsBilling.downloadNfse')} <ExternalLink className="size-3" />
                        </a>
                      ) : (inv.invoiceUrl || inv.pdfUrl) ? (
                        <a
                          href={inv.pdfUrl ?? inv.invoiceUrl ?? '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          {t('settingsBilling.viewInvoice')} <ExternalLink className="size-3" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}

      {podeGerir && billing?.status === 'active' && billing.hasSubscription && !cancelAtDate && (
        <div className="border-t pt-4">
          {!confirmCancel ? (
            <Button size="sm" variant="ghost" className="text-red-600 dark:text-state-danger-fg hover:bg-red-50 dark:hover:bg-state-danger-fg/20 hover:text-red-700 dark:hover:text-state-danger-fg" onClick={() => setConfirmCancel(true)}>
              {t('settingsBilling.cancelSubscription')}
            </Button>
          ) : (
            <div className="max-w-md rounded-lg border border-red-200 dark:border-state-danger-fg/30 bg-red-50 dark:bg-state-danger-bg p-4 text-sm text-red-800 dark:text-state-danger-fg">
              <p className="mb-3 font-medium">{t('settingsBilling.confirmCancelTitle')}</p>
              <p className="mb-3 text-xs text-red-700 dark:text-state-danger-fg">{t('settingsBilling.confirmCancelDescription')}</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="flex-1" onClick={() => setConfirmCancel(false)} disabled={cancelling}>
                  {t('settingsBilling.keepPlan')}
                </Button>
                <Button size="sm" className="flex-1 bg-red-600 hover:bg-red-700 dark:bg-destructive/60 dark:text-white dark:hover:bg-destructive/70" onClick={handleCancel} disabled={cancelling}>
                  {cancelling ? <Loader2 className="mr-1 size-3 animate-spin" /> : null}
                  {t('settingsBilling.confirmCancelButton')}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
