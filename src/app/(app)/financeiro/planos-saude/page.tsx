'use client';

import React, { useEffect, useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { ListPagination } from '@/components/list-pagination';
import { API_PAGE_SIZE } from '@/lib/pagination';
import { AlertTriangle, CheckCircle, CircleDollarSign, FileWarning } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useCurrencyFormatter } from '@/lib/i18n/currency';
import { EstadoErro } from '@/components/estado-erro';
import { useHealthPlansListQuery } from '@/hooks/apiHooks/useHealthPlans';
import {
  type Aging,
  type AgingBucket,
  type Receivable,
  type ReceivableStatus,
  useContestReceivableMutation,
  useGlosaReceivableMutation,
  useHealthPlanReceivablesAgingQuery,
  useHealthPlanReceivablesQuery,
  useMarkReceivableReceivedMutation,
} from '@/hooks/apiHooks/useHealthPlanReceivables';

const STATUS_META: Record<ReceivableStatus, { variant: 'secondary' | 'destructive' | 'default' | 'outline'; className?: string }> = {
  pending: { variant: 'secondary' },
  received: { variant: 'default', className: 'bg-green-600 hover:bg-green-600' },
  partial: { variant: 'default', className: 'bg-orange-500 hover:bg-orange-500' },
  glossed: { variant: 'destructive' },
  contested: { variant: 'outline' },
};

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function PlanosSaudeReceivablesPage() {
  const { t } = useTranslation();
  const fmt = useCurrencyFormatter();
  const now = new Date();
  const [planFilter, setPlanFilterState] = useState('all');
  const [statusFilter, setStatusFilterState] = useState('all');
  const [monthFilter, setMonthFilterState] = useState('all');
  const [listPage, setListPage] = useState(1);
  // Trocar filtro volta para a primeira página.
  const setPlanFilter = (v: string) => {
    setPlanFilterState(v);
    setListPage(1);
  };
  const setStatusFilter = (v: string) => {
    setStatusFilterState(v);
    setListPage(1);
  };
  const setMonthFilter = (v: string) => {
    setMonthFilterState(v);
    setListPage(1);
  };
  // Três consultas independentes: o aging e a lista de convênios não dependem
  // dos filtros, então trocar filtro só refaz a lista — e uma falha no select
  // de convênios não derruba mais a tela inteira.
  const receivablesQuery = useHealthPlanReceivablesQuery({
    healthPlanId: planFilter,
    status: statusFilter,
    month: monthFilter,
  }, listPage);
  const agingQuery = useHealthPlanReceivablesAgingQuery();
  const { data: plans = [] } = useHealthPlansListQuery();
  const receivables = receivablesQuery.data?.items ?? [];
  const aging = agingQuery.data;
  const loading = receivablesQuery.isLoading;
  const loadingAging = agingQuery.isLoading;
  // Falha sem nada em cache: erro explícito em vez de "nenhum repasse".
  const listFailed = receivablesQuery.isError && !receivablesQuery.data;
  const agingFailed = agingQuery.isError && !aging;

  // Modal de recebimento
  const [receiving, setReceiving] = useState<Receivable | null>(null);
  const [receivedAmount, setReceivedAmount] = useState('');
  const [receivedAt, setReceivedAt] = useState(todayISO());

  // Modal de glosa
  const [glossing, setGlossing] = useState<Receivable | null>(null);
  const [glosaAmount, setGlosaAmount] = useState('');
  const [glosaReason, setGlosaReason] = useState('');

  const markReceived = useMarkReceivableReceivedMutation();
  const glosaMutation = useGlosaReceivableMutation();
  const contestMutation = useContestReceivableMutation();
  const submitting = markReceived.isPending || glosaMutation.isPending;

  const STATUS_LABELS: Record<ReceivableStatus, string> = {
    pending: t('financeiroPlanosSaude.statusPending'),
    received: t('financeiroPlanosSaude.statusReceived'),
    partial: t('financeiroPlanosSaude.statusPartial'),
    glossed: t('financeiroPlanosSaude.statusGlossed'),
    contested: t('financeiroPlanosSaude.statusContested'),
  };

  const REFERENCE_LABELS: Record<string, string> = {
    consultation: t('financeiroPlanosSaude.referenceConsultation'),
    hospitalization: t('financeiroPlanosSaude.referenceHospitalization'),
    exam: t('financeiroPlanosSaude.referenceExam'),
    surgical_procedure: t('financeiroPlanosSaude.referenceSurgicalProcedure'),
  };

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  const loadFailedAny = receivablesQuery.isError || agingQuery.isError;
  useEffect(() => {
    if (loadFailedAny) toast.error(t('financeiroPlanosSaude.loadError'));
  }, [loadFailedAny, t]);

  const lateTotal = aging
    ? aging.late_1_30.amount + aging.late_31_60.amount + aging.late_61_90.amount + aging.late_over_90.amount
    : 0;

  const openReceive = (r: Receivable) => {
    setReceiving(r);
    setReceivedAmount(String(r.expected_amount));
    setReceivedAt(todayISO());
  };

  const submitReceive = async () => {
    if (!receiving) return;
    const amount = Number(receivedAmount) || 0;
    if (amount <= 0) {
      toast.error(t('financeiroPlanosSaude.receivedAmountRequired'));
      return;
    }
    try {
      await markReceived.mutateAsync({ id: receiving.id, receivedAmount: amount, receivedAt });
      toast.success(t('financeiroPlanosSaude.receivedSuccess'));
      setReceiving(null);
    } catch {
      toast.error(t('financeiroPlanosSaude.receivedError'));
    }
  };

  const openGlosa = (r: Receivable) => {
    setGlossing(r);
    setGlosaAmount(String(r.expected_amount));
    setGlosaReason('');
  };

  const submitGlosa = async () => {
    if (!glossing) return;
    const amount = Number(glosaAmount) || 0;
    if (amount <= 0) {
      toast.error(t('financeiroPlanosSaude.glosaAmountRequired'));
      return;
    }
    try {
      await glosaMutation.mutateAsync({ id: glossing.id, glosaAmount: amount, glosaReason: glosaReason || undefined });
      toast.success(t('financeiroPlanosSaude.glosaSuccess'));
      setGlossing(null);
    } catch {
      toast.error(t('financeiroPlanosSaude.glosaError'));
    }
  };

  const contest = async (r: Receivable) => {
    try {
      await contestMutation.mutateAsync(r.id);
      toast.success(t('financeiroPlanosSaude.contestSuccess'));
    } catch {
      toast.error(t('financeiroPlanosSaude.contestError'));
    }
  };

  const agingCols: { key: keyof Aging['by_plan'][string]; label: string; late?: boolean }[] = [
    { key: 'on_time', label: t('financeiroPlanosSaude.agingOnTime') },
    { key: 'late_1_30', label: t('financeiroPlanosSaude.agingLate1to30'), late: true },
    { key: 'late_31_60', label: t('financeiroPlanosSaude.agingLate31to60'), late: true },
    { key: 'late_61_90', label: t('financeiroPlanosSaude.agingLate61to90'), late: true },
    { key: 'late_over_90', label: t('financeiroPlanosSaude.agingLateOver90'), late: true },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('financeiroPlanosSaude.title')}</h1>
        <p className="text-sm text-muted-foreground">
          {t('financeiroPlanosSaude.subtitle')}
        </p>
      </div>

      {/* Cards de resumo */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t('financeiroPlanosSaude.cardReceivableOnTime')}</CardTitle>
            <CircleDollarSign className="size-4 text-blue-600 dark:text-state-info-fg" />
          </CardHeader>
          <CardContent>
            {loadingAging ? <Skeleton className="h-7 w-28" /> : <p className="text-2xl font-bold text-blue-600 dark:text-state-info-fg">{agingFailed ? '—' : fmt(aging?.on_time.amount)}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t('financeiroPlanosSaude.cardOverdue')}</CardTitle>
            <AlertTriangle className="size-4 text-red-600 dark:text-state-danger-fg" />
          </CardHeader>
          <CardContent>
            {loadingAging ? <Skeleton className="h-7 w-28" /> : <p className="text-2xl font-bold text-red-600 dark:text-state-danger-fg">{agingFailed ? '—' : fmt(lateTotal)}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t('financeiroPlanosSaude.cardGlossed')}</CardTitle>
            <FileWarning className="size-4 text-orange-500 dark:text-state-warning-fg" />
          </CardHeader>
          <CardContent>
            {loadingAging ? <Skeleton className="h-7 w-28" /> : <p className="text-2xl font-bold text-orange-500 dark:text-state-warning-fg">{agingFailed ? '—' : fmt(aging?.total_glossed)}</p>}
          </CardContent>
        </Card>
      </div>

      {/* Tabela de aging por plano */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t('financeiroPlanosSaude.agingByPlan')}</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingAging ? (
            <Skeleton className="h-32 w-full" />
          ) : agingFailed ? (
            <EstadoErro
              error={agingQuery.error}
              onRetry={() => agingQuery.refetch()}
              mensagem={t('financeiroPlanosSaude.loadError')}
            />
          ) : !aging || Object.keys(aging.by_plan).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t('financeiroPlanosSaude.noPendingTransfers')}</p>
          ) : (
            <>
              {/* Desktop: matriz plano x faixa de atraso */}
              <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
                <Table className="min-w-full text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-3 py-2 text-left text-xs text-muted-foreground">{t('financeiroPlanosSaude.columnPlan')}</TableHead>
                      {agingCols.map((c) => (
                        <TableHead
                          key={String(c.key)}
                          className={cn(
                            'border-l border-border px-3 py-2 text-right text-xs ',
                            c.late ? 'text-red-600 dark:text-state-danger-fg' : 'text-muted-foreground',
                          )}
                        >
                          {c.label}
                        </TableHead>
                      ))}
                      <TableHead className="border-l border-border px-3 py-2 text-right text-xs text-muted-foreground">{t('financeiroPlanosSaude.columnTotal')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {Object.entries(aging.by_plan).map(([planId, row]) => (
                      <TableRow key={planId}>
                        <TableCell className="border border-border px-3 py-3 font-medium text-foreground">{row.plan_name}</TableCell>
                        {agingCols.map((c) => {
                          const bucket = row[c.key] as AgingBucket;
                          return (
                            <TableCell
                              key={String(c.key)}
                              className={cn(
                                'border border-border px-3 py-3 text-right tabular-nums',
                                c.late && bucket.amount > 0 ? 'bg-red-50 dark:bg-state-danger-bg font-medium text-red-700 dark:text-state-danger-fg' : 'text-muted-foreground',
                              )}
                            >
                              {bucket.amount > 0 ? fmt(bucket.amount) : '—'}
                            </TableCell>
                          );
                        })}
                        <TableCell className="border border-border px-3 py-3 text-right font-semibold tabular-nums text-foreground">
                          {fmt(row.total)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile: um card por plano — 7 colunas de valor não cabem
                  lado a lado, e essa é uma matriz densa que o usuário
                  precisa LER, não só espiar; empilhar as faixas verticalmente
                  por plano mantém tudo legível sem rolagem lateral. */}
              <div className="space-y-3 md:hidden">
                {Object.entries(aging.by_plan).map(([planId, row]) => (
                  <div key={planId} className="rounded-lg border border-border p-3">
                    <p className="font-medium text-foreground">{row.plan_name}</p>
                    <div className="mt-2 space-y-1.5">
                      {agingCols.map((c) => {
                        const bucket = row[c.key] as AgingBucket;
                        if (bucket.amount <= 0) return null;
                        return (
                          <div key={String(c.key)} className="flex items-center justify-between text-sm">
                            <span className={cn(c.late ? 'text-red-600 dark:text-state-danger-fg' : 'text-muted-foreground')}>{c.label}</span>
                            <span className={cn('tabular-nums', c.late ? 'font-medium text-red-700 dark:text-state-danger-fg' : 'text-muted-foreground')}>
                              {fmt(bucket.amount)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-sm font-semibold text-foreground">
                      <span>{t('financeiroPlanosSaude.columnTotal')}</span>
                      <span className="tabular-nums">{fmt(row.total)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Lista detalhada */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t('financeiroPlanosSaude.transfers')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:gap-3">
            <div className="w-full sm:w-auto">
              <Label className="text-xs text-muted-foreground">{t('financeiroPlanosSaude.filterPlan')}</Label>
              <Select value={planFilter} onValueChange={setPlanFilter}>
                <SelectTrigger className="w-full sm:w-[190px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('financeiroPlanosSaude.all')}</SelectItem>
                  {plans.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-auto">
              <Label className="text-xs text-muted-foreground">{t('financeiroPlanosSaude.filterStatus')}</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('financeiroPlanosSaude.all')}</SelectItem>
                  <SelectItem value="pending">{STATUS_LABELS.pending}</SelectItem>
                  <SelectItem value="received">{STATUS_LABELS.received}</SelectItem>
                  <SelectItem value="partial">{STATUS_LABELS.partial}</SelectItem>
                  <SelectItem value="glossed">{STATUS_LABELS.glossed}</SelectItem>
                  <SelectItem value="contested">{STATUS_LABELS.contested}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-auto">
              <Label className="text-xs text-muted-foreground">{t('financeiroPlanosSaude.filterMonth')}</Label>
              <Select value={monthFilter} onValueChange={setMonthFilter}>
                <SelectTrigger className="w-full sm:w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('financeiroPlanosSaude.all')}</SelectItem>
                  {months.map((m) => (
                    <SelectItem key={m} value={m}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : listFailed ? (
            <EstadoErro
              error={receivablesQuery.error}
              onRetry={() => receivablesQuery.refetch()}
              mensagem={t('financeiroPlanosSaude.loadError')}
            />
          ) : receivables.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('financeiroPlanosSaude.noTransfersFound')}</p>
          ) : (
            <>
              {/* Desktop: tabela de 6 colunas */}
              <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
                <Table className="min-w-full text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-3 py-2 text-left text-xs text-muted-foreground">{t('financeiroPlanosSaude.columnPlan')}</TableHead>
                      <TableHead className="border-l border-border px-3 py-2 text-left text-xs text-muted-foreground">{t('financeiroPlanosSaude.columnReference')}</TableHead>
                      <TableHead className="border-l border-border px-3 py-2 text-right text-xs text-muted-foreground">{t('financeiroPlanosSaude.columnExpectedAmount')}</TableHead>
                      <TableHead className="border-l border-border px-3 py-2 text-left text-xs text-muted-foreground">{t('financeiroPlanosSaude.columnTransferDate')}</TableHead>
                      <TableHead className="border-l border-border px-3 py-2 text-left text-xs text-muted-foreground">{t('financeiroPlanosSaude.columnStatus')}</TableHead>
                      <TableHead className="border-l border-border px-3 py-2 text-right text-xs text-muted-foreground">{t('financeiroPlanosSaude.columnActions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {receivables.map((r) => {
                      const meta = STATUS_META[r.status];
                      const overdue =
                        (r.status === 'pending' || r.status === 'partial') && r.expected_repasse_date < todayISO();
                      return (
                        <TableRow key={r.id} className={cn(overdue && 'bg-red-50/50 dark:bg-state-danger-bg/50')}>
                          <TableCell className="border border-border px-3 py-3 font-medium text-foreground">
                            {r.health_plan?.name ?? '—'}
                          </TableCell>
                          <TableCell className="border border-border px-3 py-3 text-muted-foreground">
                            {r.reference_type ? (REFERENCE_LABELS[r.reference_type] ?? r.reference_type) : '—'}
                          </TableCell>
                          <TableCell className="border border-border px-3 py-3 text-right tabular-nums text-muted-foreground">
                            {fmt(r.expected_amount)}
                            {r.status === 'partial' && (
                              <span className="block text-xs text-orange-600 dark:text-state-warning-fg">
                                {t('financeiroPlanosSaude.receivedPartial', { amount: fmt(r.received_amount) })}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className={cn('border border-border px-3 py-3', overdue ? 'font-medium text-red-700 dark:text-state-danger-fg' : 'text-muted-foreground')}>
                            {new Date(`${r.expected_repasse_date}T12:00:00`).toLocaleDateString('pt-BR')}
                          </TableCell>
                          <TableCell className="border border-border px-3 py-3">
                            <Badge variant={meta.variant} className={meta.className}>{STATUS_LABELS[r.status]}</Badge>
                          </TableCell>
                          <TableCell className="border border-border px-3 py-3 text-right">
                            {r.status === 'pending' || r.status === 'partial' || r.status === 'contested' ? (
                              <div className="flex justify-end gap-2">
                                <Button size="sm" className="bg-green-600 hover:bg-green-700 dark:hover:bg-green-500" onClick={() => openReceive(r)}>
                                  <CheckCircle className="mr-1 size-3.5" />
                                  {t('financeiroPlanosSaude.receiveButton')}
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => openGlosa(r)}>
                                  {t('financeiroPlanosSaude.glosaButton')}
                                </Button>
                              </div>
                            ) : r.status === 'glossed' ? (
                              <Button size="sm" variant="outline" onClick={() => contest(r)}>
                                {t('financeiroPlanosSaude.contestButton')}
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile: cards */}
              <div className="space-y-3 md:hidden">
                {receivables.map((r) => {
                  const meta = STATUS_META[r.status];
                  const overdue =
                    (r.status === 'pending' || r.status === 'partial') && r.expected_repasse_date < todayISO();
                  return (
                    <div key={r.id} className={cn('rounded-lg border border-border p-3', overdue && 'bg-red-50/50 dark:bg-state-danger-bg/50')}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{r.health_plan?.name ?? '—'}</p>
                          <p className="text-xs text-muted-foreground">
                            {r.reference_type ? (REFERENCE_LABELS[r.reference_type] ?? r.reference_type) : '—'}
                          </p>
                        </div>
                        <Badge variant={meta.variant} className={cn('shrink-0', meta.className)}>{STATUS_LABELS[r.status]}</Badge>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-sm">
                        <span className={cn(overdue ? 'font-medium text-red-700 dark:text-state-danger-fg' : 'text-muted-foreground')}>
                          {new Date(`${r.expected_repasse_date}T12:00:00`).toLocaleDateString('pt-BR')}
                        </span>
                        <span className="tabular-nums text-foreground">
                          {fmt(r.expected_amount)}
                          {r.status === 'partial' && (
                            <span className="block text-right text-xs text-orange-600 dark:text-state-warning-fg">
                              {t('financeiroPlanosSaude.receivedPartial', { amount: fmt(r.received_amount) })}
                            </span>
                          )}
                        </span>
                      </div>
                      {(r.status === 'pending' || r.status === 'partial' || r.status === 'contested' || r.status === 'glossed') && (
                        <div className="mt-2 flex justify-end gap-2 border-t border-border pt-2">
                          {r.status === 'glossed' ? (
                            <Button size="sm" variant="outline" onClick={() => contest(r)}>
                              {t('financeiroPlanosSaude.contestButton')}
                            </Button>
                          ) : (
                            <>
                              <Button size="sm" className="bg-green-600 hover:bg-green-700 dark:hover:bg-green-500" onClick={() => openReceive(r)}>
                                <CheckCircle className="mr-1 size-3.5" />
                                {t('financeiroPlanosSaude.receiveButton')}
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => openGlosa(r)}>
                                {t('financeiroPlanosSaude.glosaButton')}
                              </Button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
          <ListPagination
            page={listPage}
            totalPages={receivablesQuery.data?.totalPages ?? 1}
            total={receivablesQuery.data?.total ?? 0}
            pageSize={API_PAGE_SIZE}
            onPageChange={setListPage}
            disabled={receivablesQuery.isFetching}
          />
        </CardContent>
      </Card>

      {/* Modal de recebimento */}
      <Dialog open={!!receiving} onOpenChange={(o) => !o && setReceiving(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('financeiroPlanosSaude.receiveModalTitle')}</DialogTitle>
          </DialogHeader>
          {receiving && (
            <div className="space-y-4">
              <div className="rounded-md bg-muted/50 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{receiving.health_plan?.name}</span>
                  <span className="font-semibold">{fmt(receiving.expected_amount)}</span>
                </div>
              </div>
              <div>
                <Label htmlFor="recv-amount">{t('financeiroPlanosSaude.receivedAmountLabel')}</Label>
                <CurrencyInput id="recv-amount" value={receivedAmount} onValueChange={setReceivedAmount} />
                {Number(receivedAmount) > 0 && Number(receivedAmount) < Number(receiving.expected_amount) && (
                  <p className="mt-1 text-xs text-orange-600 dark:text-state-warning-fg">
                    {t('financeiroPlanosSaude.partialReceiptWarning', {
                      amount: fmt(Number(receiving.expected_amount) - Number(receivedAmount)),
                    })}
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="recv-date">{t('financeiroPlanosSaude.receivedDateLabel')}</Label>
                <Input
                  id="recv-date"
                  type="date"
                  value={receivedAt}
                  onChange={(ev) => setReceivedAt(ev.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiving(null)} disabled={submitting}>
              {t('financeiroPlanosSaude.cancel')}
            </Button>
            <Button className="bg-green-600 hover:bg-green-700 dark:hover:bg-green-500" onClick={submitReceive} disabled={submitting}>
              {t('financeiroPlanosSaude.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de glosa */}
      <Dialog open={!!glossing} onOpenChange={(o) => !o && setGlossing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('financeiroPlanosSaude.glosaModalTitle')}</DialogTitle>
          </DialogHeader>
          {glossing && (
            <div className="space-y-4">
              <div className="rounded-md bg-muted/50 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{glossing.health_plan?.name}</span>
                  <span className="font-semibold">{fmt(glossing.expected_amount)}</span>
                </div>
              </div>
              <div>
                <Label htmlFor="glosa-amount">{t('financeiroPlanosSaude.glosaAmountLabel')}</Label>
                <CurrencyInput id="glosa-amount" value={glosaAmount} onValueChange={setGlosaAmount} />
              </div>
              <div>
                <Label htmlFor="glosa-reason">{t('financeiroPlanosSaude.glosaReasonLabel')}</Label>
                <Textarea
                  id="glosa-reason"
                  value={glosaReason}
                  onChange={(ev) => setGlosaReason(ev.target.value)}
                  rows={3}
                  placeholder={t('financeiroPlanosSaude.glosaReasonPlaceholder')}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setGlossing(null)} disabled={submitting}>
              {t('financeiroPlanosSaude.cancel')}
            </Button>
            <Button variant="destructive" onClick={submitGlosa} disabled={submitting}>
              {t('financeiroPlanosSaude.registerGlosaButton')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
