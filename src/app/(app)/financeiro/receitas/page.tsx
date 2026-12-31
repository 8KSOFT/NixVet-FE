'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslation } from '@/hooks/useTranslation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { PlanUpgradeGate } from '@/components/billing/PlanUpgradeGate';
import { useCurrencyFormatter } from '@/lib/i18n/currency';
import { useIsMobile } from '@/hooks/use-mobile';
import { useRevenueBySourceQuery } from '@/hooks/apiHooks/useFinancialReports';
import { EstadoErro } from '@/components/estado-erro';

const RevenueDistributionChart = dynamic(() => import('./RevenueDistributionChart'), {
  ssr: false,
  loading: () => <Skeleton className="h-64 w-full" />,
});

function ReceitasPageContent() {
  const { t } = useTranslation();
  const fmt = useCurrencyFormatter();
  const isMobile = useIsMobile(768);
  const now = new Date();
  const [period, setPeriod] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
  );
  const { data, isLoading: loading, isError, error, refetch } = useRevenueBySourceQuery(period);
  // Sem dado para o período: erro explícito em vez de R$ 0,00 nos três cards.
  const loadFailed = isError && !data;

  useEffect(() => {
    if (isError) toast.error(getApiErrorMessage(error, t('financeiroReceitas.loadError')));
  }, [isError, error, t]);

  const total = (data?.particular ?? 0) + (data?.health_plan ?? 0);
  const chartData = data
    ? [
        { name: t('financeiroReceitas.particular'), value: data.particular },
        { name: t('financeiroReceitas.healthPlan'), value: data.health_plan },
      ]
    : [];

  const periods = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('financeiroReceitas.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('financeiroReceitas.subtitle')}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              {period} <ChevronDown className="ml-2 size-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {periods.map((p) => (
              <DropdownMenuItem key={p} onClick={() => setPeriod(p)}>{p}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {loadFailed ? (
        <EstadoErro error={error} onRetry={() => refetch()} mensagem={t('financeiroReceitas.loadError')} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { label: t('financeiroReceitas.total'), value: total, color: 'text-foreground' },
              { label: t('financeiroReceitas.particular'), value: data?.particular ?? 0, color: 'text-blue-600 dark:text-state-info-fg' },
              { label: t('financeiroReceitas.healthPlan'), value: data?.health_plan ?? 0, color: 'text-green-600 dark:text-state-success-fg' },
            ].map(({ label, value, color }) => (
              <Card key={label}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
                </CardHeader>
                <CardContent>
                  {loading ? <Skeleton className="h-7 w-32" /> : <p className={`text-2xl font-bold ${color}`}>{fmt(value)}</p>}
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">{t('financeiroReceitas.distribution')}</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <RevenueDistributionChart chartData={chartData} isMobile={isMobile} fmt={fmt} />
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

export default function ReceitasPage() {
  const { t } = useTranslation();
  return (
    <PlanUpgradeGate requiredPlan="clinica" feature={t('financeiroReceitas.title')}>
      <ReceitasPageContent />
    </PlanUpgradeGate>
  );
}
