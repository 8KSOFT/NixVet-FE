'use client';

import React, { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { Loader2, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ListPagination } from '@/components/list-pagination';
import { API_PAGE_SIZE } from '@/lib/pagination';
import { useCurrencyFormatter } from '@/lib/i18n/currency';
import { useTutorPaymentsQuery, useTutorSpendingQuery } from '@/hooks/apiHooks/useFinancialReports';

const METHOD_LABEL_KEYS: Record<string, string> = {
  cash: 'cash',
  pix: 'pix',
  debit: 'debit',
  credit_1x: 'credit1x',
  credit_2_6x: 'credit26x',
  credit_7_12x: 'credit712x',
  credit_installment: 'creditInstallment',
  boleto: 'boleto',
  transfer: 'transfer',
};

/**
 * Quanto o responsável já gastou na clínica (total, maior gasto, ticket médio)
 * e o histórico de pagamentos. Só monta com a sanfona aberta, então a busca
 * não acontece a cada visita à lista. Quem a exibe já checou
 * `financial_reports.read` (a recepção não tem).
 */
export function OwnerFinancePanel({ tutorId }: { tutorId: string }) {
  const { t, i18n } = useTranslation('common');
  const fmt = useCurrencyFormatter();
  const [showHistory, setShowHistory] = useState(false);
  const [page, setPage] = useState(1);

  const { data: spending, isLoading } = useTutorSpendingQuery(tutorId);
  const { data: payments, isLoading: loadingPayments } = useTutorPaymentsQuery(tutorId, page, showHistory);

  const dia = (iso: string) => new Date(`${iso.substring(0, 10)}T12:00:00`).toLocaleDateString(i18n.language);
  const metodo = (m: string | null) => {
    if (!m) return '—';
    const key = METHOD_LABEL_KEYS[m];
    return key ? t(`financeiroLancamentos.methodLabels.${key}`) : m;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-3">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!spending) return null;

  return (
    <div className="mt-3 border-t border-border pt-2">
      <div className="flex items-center gap-1.5 pb-2 text-xs font-medium text-muted-foreground">
        <Wallet className="h-3.5 w-3.5" />
        {t('owners.finance.sectionTitle')}
      </div>

      {spending.quantidade_de_pagamentos === 0 ? (
        <p className="py-1 text-sm text-muted-foreground">{t('owners.finance.empty')}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">{t('owners.finance.totalSpent')}</dt>
              <dd className="font-semibold">{fmt(spending.total_gasto)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('owners.finance.biggestSpend')}</dt>
              <dd className="font-semibold">{fmt(spending.maior_gasto)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('owners.finance.averageTicket')}</dt>
              <dd className="font-semibold">{fmt(spending.ticket_medio)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('owners.finance.lastPayment')}</dt>
              <dd className="font-semibold">
                {spending.ultimo_pagamento ? dia(spending.ultimo_pagamento) : '—'}
              </dd>
            </div>
          </dl>
          <p className="pt-1 text-xs text-muted-foreground">
            {t('owners.finance.paymentsCount', { count: spending.quantidade_de_pagamentos })}
          </p>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            aria-expanded={showHistory}
            onClick={() => setShowHistory((v) => !v)}
          >
            {showHistory ? t('owners.finance.hideHistory') : t('owners.finance.showHistory')}
          </Button>

          {showHistory && (
            <div className="mt-2">
              {loadingPayments && !payments ? (
                <div className="flex justify-center py-3">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-border rounded-md border border-border bg-card">
                    {(payments?.items ?? []).map((p) => (
                      <li key={p.id} className="flex items-start justify-between gap-3 p-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{p.description || t('owners.finance.noDescription')}</p>
                          <p className="text-xs text-muted-foreground">
                            {dia(p.date)} · {metodo(p.payment_method)}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold">{fmt(p.gross_amount)}</span>
                      </li>
                    ))}
                  </ul>
                  <ListPagination
                    page={page}
                    totalPages={payments?.totalPages ?? 1}
                    total={payments?.total ?? 0}
                    pageSize={API_PAGE_SIZE}
                    onPageChange={setPage}
                    disabled={loadingPayments}
                  />
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
