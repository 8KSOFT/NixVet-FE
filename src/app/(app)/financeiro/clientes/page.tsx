'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from '@/hooks/useTranslation';
import { Loader2, Repeat, UserPlus, Users, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EstadoErro } from '@/components/estado-erro';
import { useCurrencyFormatter } from '@/lib/i18n/currency';
import { useCustomersReportQuery } from '@/hooks/apiHooks/useFinancialReports';

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function Kpi({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 pt-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          <p className="truncate text-lg font-bold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default function ClientesReportPage() {
  const { t, i18n } = useTranslation('common');
  const fmt = useCurrencyFormatter();
  const [period, setPeriod] = useState(currentMonth());
  const { data, isLoading, isError, error, refetch } = useCustomersReportQuery(period);

  const dia = (iso: string) => new Date(`${iso.substring(0, 10)}T12:00:00`).toLocaleDateString(i18n.language);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold">{t('financeiroClientes.title')}</h1>
        <div className="w-full sm:w-auto">
          <label htmlFor="period" className="mb-1 block text-xs text-muted-foreground">
            {t('financeiroClientes.periodLabel')}
          </label>
          <Input
            id="period"
            type="month"
            value={period}
            max={currentMonth()}
            onChange={(e) => e.target.value && setPeriod(e.target.value)}
            className="w-full sm:w-44"
          />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{t('financeiroClientes.description')}</p>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : isError || !data ? (
        <EstadoErro error={error} onRetry={() => refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Kpi icon={Users} label={t('financeiroClientes.kpi.active')} value={String(data.active_customers)} />
            <Kpi icon={UserPlus} label={t('financeiroClientes.kpi.new')} value={String(data.new_customers)} />
            <Kpi icon={Wallet} label={t('financeiroClientes.kpi.paying')} value={String(data.paying_customers)} />
            <Kpi
              icon={Repeat}
              label={t('financeiroClientes.kpi.returning')}
              value={`${data.returning_customers} / ${data.first_time_customers}`}
            />
            <Kpi icon={Wallet} label={t('financeiroClientes.kpi.revenue')} value={fmt(data.revenue_from_customers)} />
            <Kpi icon={Wallet} label={t('financeiroClientes.kpi.average')} value={fmt(data.average_per_customer)} />
          </div>
          <p className="text-xs text-muted-foreground">{t('financeiroClientes.returningHint')}</p>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('financeiroClientes.topTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              {data.top_customers.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('financeiroClientes.topEmpty')}</p>
              ) : (
                <>
                  <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('financeiroClientes.col.customer')}</TableHead>
                          <TableHead className="text-right">{t('financeiroClientes.col.payments')}</TableHead>
                          <TableHead className="text-right">{t('financeiroClientes.col.total')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.top_customers.map((c) => (
                          <TableRow key={c.tutor_id}>
                            <TableCell>
                              <span className="font-medium">{c.name}</span>{' '}
                              {c.returning && <Badge variant="secondary">{t('financeiroClientes.returningBadge')}</Badge>}
                            </TableCell>
                            <TableCell className="text-right">{c.payments}</TableCell>
                            <TableCell className="text-right font-semibold">{fmt(c.total)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <ul className="space-y-2 md:hidden">
                    {data.top_customers.map((c) => (
                      <li key={c.tutor_id} className="rounded-lg border border-border-strong p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 truncate font-medium">{c.name}</p>
                          <p className="shrink-0 font-semibold">{fmt(c.total)}</p>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {t('financeiroClientes.paymentsCount', { count: c.payments })}
                          {c.returning ? ` · ${t('financeiroClientes.returningBadge')}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t('financeiroClientes.inactiveTitle', { days: data.inactive_days_threshold })}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.inactive_customers.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('financeiroClientes.inactiveEmpty')}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {data.inactive_customers.map((c) => (
                    <li key={c.tutor_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {t('financeiroClientes.lastPayment', { date: dia(c.last_payment) })}
                        </p>
                      </div>
                      <span className="shrink-0 text-muted-foreground">{fmt(c.total_spent)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <p className="text-xs text-muted-foreground">
        <Link href="/financeiro/receita" className="underline">
          {t('financeiroClientes.backToRevenue')}
        </Link>
      </p>
    </div>
  );
}
