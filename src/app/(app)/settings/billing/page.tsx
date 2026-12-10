'use client';

import { urlDePagamentoSegura } from '@/lib/url-pagamento';
import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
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
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import {
  useBillingStatusQuery,
  useBillingInvoicesQuery,
  usePaymentLinkMutation,
  useCancelBillingMutation,
} from '@/hooks/apiHooks/useBilling';
import { planFullLabel } from '@/lib/plans';
import { useCurrencyFormatter } from '@/lib/i18n/currency';

const STATUS_CONFIG: Record<string, { labelKey: string; color: string; icon: React.ElementType }> = {
  active: { labelKey: 'settingsBilling.status.active', color: 'text-green-600 bg-green-50 border-green-200', icon: CheckCircle2 },
  trial: { labelKey: 'settingsBilling.status.trial', color: 'text-blue-600 bg-blue-50 border-blue-200', icon: Clock },
  trial_expired: { labelKey: 'settingsBilling.status.trialExpired', color: 'text-orange-600 bg-orange-50 border-orange-200', icon: AlertTriangle },
  overdue: { labelKey: 'settingsBilling.status.overdue', color: 'text-red-600 bg-red-50 border-red-200', icon: AlertTriangle },
  suspended: { labelKey: 'settingsBilling.status.suspended', color: 'text-muted-foreground bg-muted border-border', icon: XCircle },
  cancelled: { labelKey: 'settingsBilling.status.cancelled', color: 'text-muted-foreground bg-muted border-border', icon: XCircle },
};

export default function BillingSettingsPage() {
  const { t } = useTranslation();
  const fmt = useCurrencyFormatter();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const { data: billing, isLoading: loadingStatus } = useBillingStatusQuery();
  const { data: invoices = [], isLoading: loadingInvoices } = useBillingInvoicesQuery();
  const paymentLinkMutation = usePaymentLinkMutation();
  const cancelMutation = useCancelBillingMutation();
  const paying = paymentLinkMutation.isPending;
  const cancelling = cancelMutation.isPending;

  const handlePayPending = async () => {
    try {
      const data = await paymentLinkMutation.mutateAsync();
      const destino = urlDePagamentoSegura(data?.paymentUrl);
      if (destino) {
        window.location.href = destino;
      } else if (data?.paymentUrl) {
        toast.error(t('settingsBilling.getChargeError'));
      } else {
        toast.info(t('settingsBilling.noPendingCharge'));
      }
    } catch (error: unknown) {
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
                <p className="text-sm text-orange-700">
                  {t('settingsBilling.cancelScheduledPrefix')} <strong>{cancelAtDate}</strong>
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              {(billing.status === 'trial' || billing.status === 'trial_expired' || billing.status === 'overdue') && (
                <Link href="/billing/upgrade">
                  <Button size="sm" className="w-full sm:w-auto">
                    <CreditCard className="mr-2 size-4" />
                    {billing.status === 'overdue' ? t('settingsBilling.regularizePayment') : t('settingsBilling.choosePlan')}
                  </Button>
                </Link>
              )}

              {(billing.status === 'active' || billing.status === 'overdue') && (
                <Button size="sm" onClick={handlePayPending} disabled={paying}>
                  {paying ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CreditCard className="mr-2 size-4" />}
                  {t('settingsBilling.payPendingCharge')}
                </Button>
              )}

              {billing.status === 'active' && !cancelAtDate && (
                <Link href="/billing/upgrade">
                  <Button size="sm" variant="outline" className="w-full sm:w-auto">
                    {t('settingsBilling.changePlan')}
                  </Button>
                </Link>
              )}

              {billing.status === 'active' && !cancelAtDate && (
                <>
                  {!confirmCancel ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-red-200 text-red-600 hover:bg-red-50"
                      onClick={() => setConfirmCancel(true)}
                    >
                      {t('settingsBilling.cancelSubscription')}
                    </Button>
                  ) : (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                      <p className="mb-3 font-medium">{t('settingsBilling.confirmCancelTitle')}</p>
                      <p className="mb-3 text-xs text-red-700">
                        {t('settingsBilling.confirmCancelDescription')}
                      </p>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => setConfirmCancel(false)}
                          disabled={cancelling}
                        >
                          {t('settingsBilling.keepPlan')}
                        </Button>
                        <Button
                          size="sm"
                          className="flex-1 bg-red-600 hover:bg-red-700"
                          onClick={handleCancel}
                          disabled={cancelling}
                        >
                          {cancelling ? <Loader2 className="mr-1 size-3 animate-spin" /> : null}
                          {t('settingsBilling.confirmCancelButton')}
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </Card>
      ) : null}

      {/* Invoices */}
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
            <FileText className="size-8 text-slate-200" />
            <p className="text-sm text-muted-foreground">{t('settingsBilling.noInvoices')}</p>
          </Card>
        ) : (
          <Card className="divide-y overflow-hidden">
            {invoices.map((inv, i) => {
              const hasNfse = inv.status === 'DONE' && (inv.pdfUrl || inv.invoiceUrl);
              return (
                <div key={i} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {new Date(inv.date).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {inv.status === 'DONE' ? t('settingsBilling.nfseIssued') : inv.status === 'PENDING' ? t('settingsBilling.notePending') : inv.status}
                    </p>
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
                        className="flex items-center gap-1 rounded-md bg-green-50 border border-green-200 text-green-700 px-2 py-1 text-xs font-medium hover:bg-green-100 transition-colors"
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
    </div>
  );
}
