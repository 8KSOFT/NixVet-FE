'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ListPagination } from '@/components/list-pagination';
import { API_PAGE_SIZE } from '@/lib/pagination';
import { useTranslation } from '@/hooks/useTranslation';
import { AlertTriangle, CalendarClock, CircleDollarSign, MoreHorizontal, Plus, Wallet } from 'lucide-react';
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
import { DashboardCreateFormDialog } from '@/components/dashboard-create-form-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import {
  type Payable,
  type PayableStatus,
  useCancelPayableMutation,
  useCreatePayableMutation,
  usePayPayableMutation,
  usePayablesQuery,
  usePayablesSummaryQuery,
  useUpdatePayableMutation,
} from '@/hooks/apiHooks/usePayables';

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function plusDaysISO(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const EMPTY_FORM = {
  description: '',
  supplier: '',
  category: '',
  amount: '',
  due_date: plusDaysISO(30),
  recurrence: 'none',
  notes: '',
  document_url: '',
};

export default function ContasPagarPage() {
  const { t } = useTranslation();
  const fmt = useCurrencyFormatter();

  const CATEGORY_OPTIONS: { value: string; label: string }[] = [
    { value: 'rent', label: t('financeiroContasPagar.categories.rent') },
    { value: 'personnel', label: t('financeiroContasPagar.categories.personnel') },
    { value: 'utilities', label: t('financeiroContasPagar.categories.utilities') },
    { value: 'marketing', label: t('financeiroContasPagar.categories.marketing') },
    { value: 'equipment', label: t('financeiroContasPagar.categories.equipment') },
    { value: 'tax', label: t('financeiroContasPagar.categories.tax') },
    { value: 'lab_cost', label: t('financeiroContasPagar.categories.labCost') },
    { value: 'medication_purchase', label: t('financeiroContasPagar.categories.medicationPurchase') },
    { value: 'material_purchase', label: t('financeiroContasPagar.categories.materialPurchase') },
    { value: 'other', label: t('financeiroContasPagar.categories.other') },
  ];

  const RECURRENCE_OPTIONS: { value: string; label: string }[] = [
    { value: 'none', label: t('financeiroContasPagar.recurrence.none') },
    { value: 'monthly', label: t('financeiroContasPagar.recurrence.monthly') },
    { value: 'weekly', label: t('financeiroContasPagar.recurrence.weekly') },
    { value: 'yearly', label: t('financeiroContasPagar.recurrence.yearly') },
  ];

  const PAY_METHODS: { value: string; label: string }[] = [
    { value: 'cash', label: t('financeiroContasPagar.payMethods.cash') },
    { value: 'pix', label: t('financeiroContasPagar.payMethods.pix') },
    { value: 'debit', label: t('financeiroContasPagar.payMethods.debit') },
    { value: 'transfer', label: t('financeiroContasPagar.payMethods.transfer') },
    { value: 'boleto', label: t('financeiroContasPagar.payMethods.boleto') },
  ];

  const STATUS_META: Record<PayableStatus, { label: string; variant: 'secondary' | 'destructive' | 'default' | 'outline'; className?: string }> = {
    pending: { label: t('financeiroContasPagar.statusPending'), variant: 'secondary' },
    overdue: { label: t('financeiroContasPagar.statusOverdue'), variant: 'destructive' },
    paid: { label: t('financeiroContasPagar.statusPaid'), variant: 'default', className: 'bg-green-600 hover:bg-green-600' },
    cancelled: { label: t('financeiroContasPagar.statusCancelled'), variant: 'outline' },
  };

  const catLabel = (cat: string) => CATEGORY_OPTIONS.find((c) => c.value === cat)?.label ?? cat;

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [month, setMonthState] = useState(currentMonth);
  const [statusFilter, setStatusFilterState] = useState('all');
  const [categoryFilter, setCategoryFilterState] = useState('all');
  const [listPage, setListPage] = useState(1);
  // Trocar filtro volta para a primeira página.
  const setMonth = (v: string) => {
    setMonthState(v);
    setListPage(1);
  };
  const setStatusFilter = (v: string) => {
    setStatusFilterState(v);
    setListPage(1);
  };
  const setCategoryFilter = (v: string) => {
    setCategoryFilterState(v);
    setListPage(1);
  };
  const payablesQuery = usePayablesQuery({ month, status: statusFilter, category: categoryFilter }, listPage);
  const summaryQuery = usePayablesSummaryQuery(month);
  const payables = payablesQuery.data?.items ?? [];
  const summary = summaryQuery.data;
  const loading = payablesQuery.isLoading || summaryQuery.isLoading;
  // Falha sem nada em cache: mostrar erro, não "nenhuma conta" / R$ 0,00 —
  // a clínica leria que não deve nada.
  const listFailed = payablesQuery.isError && !payablesQuery.data;
  const summaryFailed = summaryQuery.isError && !summary;
  const retryLoad = () => {
    if (payablesQuery.isError) payablesQuery.refetch();
    if (summaryQuery.isError) summaryQuery.refetch();
  };

  const createPayable = useCreatePayableMutation();
  const updatePayable = useUpdatePayableMutation();
  const payPayable = usePayPayableMutation();
  const cancelPayableMutation = useCancelPayableMutation();

  // Drawer de criação/edição
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Payable | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const saving = createPayable.isPending || updatePayable.isPending;

  // Dialog de pagamento
  const [paying, setPaying] = useState<Payable | null>(null);
  const [payMethod, setPayMethod] = useState('');
  const [payDate, setPayDate] = useState(todayISO());
  const submittingPay = payPayable.isPending;

  const setField = (field: string, value: string) => setForm((f) => ({ ...f, [field]: value }));

  const loadFailedAny = payablesQuery.isError || summaryQuery.isError;
  useEffect(() => {
    if (loadFailedAny) toast.error(t('financeiroContasPagar.loadError'));
  }, [loadFailedAny, t]);

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 6 + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }).reverse();

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, due_date: plusDaysISO(30) });
    setDrawerOpen(true);
  };

  const openEdit = (p: Payable) => {
    setEditing(p);
    setForm({
      description: p.description,
      supplier: p.supplier ?? '',
      category: p.category,
      amount: String(p.amount),
      due_date: p.due_date,
      recurrence: p.recurrence ?? 'none',
      notes: p.notes ?? '',
      document_url: p.document_url ?? '',
    });
    setDrawerOpen(true);
  };

  const submitForm = async () => {
    const amount = Number(form.amount) || 0;
    if (!form.description || !form.category || amount <= 0 || !form.due_date) {
      toast.error(t('financeiroContasPagar.formValidationError'));
      return;
    }
    try {
      const payload = {
        description: form.description,
        supplier: form.supplier || undefined,
        category: form.category,
        amount,
        due_date: form.due_date,
        recurrence: form.recurrence,
        notes: form.notes || undefined,
        document_url: form.document_url || undefined,
      };
      if (editing) {
        await updatePayable.mutateAsync({ id: editing.id, payload });
        toast.success(t('financeiroContasPagar.updateSuccess'));
      } else {
        await createPayable.mutateAsync(payload);
        toast.success(t('financeiroContasPagar.createSuccess'));
      }
      setDrawerOpen(false);
    } catch {
      toast.error(t('financeiroContasPagar.saveError'));
    }
  };

  const openPay = (p: Payable) => {
    setPaying(p);
    setPayMethod('');
    setPayDate(todayISO());
  };

  const submitPay = async () => {
    if (!paying || !payMethod) {
      toast.error(t('financeiroContasPagar.selectPaymentMethodError'));
      return;
    }
    try {
      await payPayable.mutateAsync({ id: paying.id, paymentMethod: payMethod, paidAt: payDate });
      toast.success(t('financeiroContasPagar.paySuccess'));
      setPaying(null);
    } catch {
      toast.error(t('financeiroContasPagar.payError'));
    }
  };

  const cancelPayable = async (p: Payable) => {
    try {
      await cancelPayableMutation.mutateAsync(p.id);
      toast.success(t('financeiroContasPagar.cancelSuccess'));
    } catch {
      toast.error(t('financeiroContasPagar.cancelError'));
    }
  };

  const renderActions = (p: Payable) => (
    p.status === 'pending' || p.status === 'overdue' ? (
      <div className="flex justify-end gap-2">
        <Button size="sm" className="bg-green-600 hover:bg-green-700 dark:hover:bg-green-500" onClick={() => openPay(p)}>
          <Wallet className="mr-1 size-3.5" />
          {t('financeiroContasPagar.payButton')}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="ghost">
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => openEdit(p)}>{t('financeiroContasPagar.editItem')}</DropdownMenuItem>
            <DropdownMenuItem className="text-red-600 dark:text-state-danger-fg" onClick={() => cancelPayable(p)}>
              {t('financeiroContasPagar.cancel')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    ) : p.status === 'paid' ? (
      <Link
        href="/financeiro/lancamentos"
        target="_blank"
        className="text-xs text-blue-600 dark:text-state-info-fg hover:underline"
      >
        {t('financeiroContasPagar.viewEntry')}
      </Link>
    ) : (
      <span className="text-xs text-muted-foreground">—</span>
    )
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t('financeiroContasPagar.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('financeiroContasPagar.subtitle')}
          </p>
        </div>
        <Button onClick={openCreate} className="w-full sm:w-auto">
          <Plus className="mr-2 size-4" />
          {t('financeiroContasPagar.newButton')}
        </Button>
      </div>

      {summary && summary.overdue > 0 && (
        <div className="flex items-center gap-2 rounded-md border border-red-300 dark:border-state-danger-fg/30 bg-red-50 dark:bg-state-danger-bg p-3 text-sm text-red-800 dark:text-state-danger-fg">
          <AlertTriangle className="size-4 shrink-0" />
          <span>
            {t('financeiroContasPagar.overdueAlert', { count: summary.overdue })}{' '}
            <strong>{fmt(summary.overdue_amount)}</strong>
          </span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t('financeiroContasPagar.totalOverdue')}</CardTitle>
            <AlertTriangle className="size-4 text-red-600 dark:text-state-danger-fg" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-7 w-28" /> : <p className="text-2xl font-bold text-red-600 dark:text-state-danger-fg">{summaryFailed ? '—' : fmt(summary?.overdue_amount)}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t('financeiroContasPagar.dueIn7Days')}</CardTitle>
            <CalendarClock className="size-4 text-orange-500 dark:text-state-warning-fg" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-7 w-28" /> : <p className="text-2xl font-bold text-orange-500 dark:text-state-warning-fg">{summaryFailed ? '—' : fmt(summary?.due_7_days)}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t('financeiroContasPagar.totalForecastMonth')}</CardTitle>
            <CircleDollarSign className="size-4 text-blue-600 dark:text-state-info-fg" />
          </CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-7 w-28" /> : <p className="text-2xl font-bold text-blue-600 dark:text-state-info-fg">{summaryFailed ? '—' : fmt(summary?.total_month)}</p>}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 sm:flex-none">
          <Label className="text-xs text-muted-foreground">{t('financeiroContasPagar.monthLabel')}</Label>
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger className="w-full sm:w-[130px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {months.map((m) => (
                <SelectItem key={m} value={m}>{m}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {/* Categoria vai pro fim da linha no mobile (order-last) e ocupa a
            largura toda sozinha — Mês e Status ficam juntos numa linha
            (cabem: 130px + 150px + gap). Desktop mantém a ordem/tamanho de
            sempre (order-none desfaz o reordenamento). */}
        <div className="order-last w-full sm:order-none sm:w-auto">
          <Label className="text-xs text-muted-foreground">{t('financeiroContasPagar.categoryLabel')}</Label>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-full sm:w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('financeiroContasPagar.allCategories')}</SelectItem>
              {CATEGORY_OPTIONS.map((c) => (
                <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 flex-1 sm:flex-none">
          <Label className="text-xs text-muted-foreground">{t('financeiroContasPagar.statusLabel')}</Label>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('financeiroContasPagar.allStatuses')}</SelectItem>
              <SelectItem value="pending">{t('financeiroContasPagar.statusPending')}</SelectItem>
              <SelectItem value="overdue">{t('financeiroContasPagar.statusOverdue')}</SelectItem>
              <SelectItem value="paid">{t('financeiroContasPagar.statusPaid')}</SelectItem>
              <SelectItem value="cancelled">{t('financeiroContasPagar.statusCancelled')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t('financeiroContasPagar.monthCardTitle', { month })}</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : listFailed ? (
            <EstadoErro
              error={payablesQuery.error}
              onRetry={retryLoad}
              mensagem={t('financeiroContasPagar.loadError')}
            />
          ) : payables.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('financeiroContasPagar.emptyState')}</p>
          ) : (
            <>
            <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
              <Table className="min-w-full border-collapse bg-card text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-3 py-2 text-left text-xs text-muted-foreground">{t('financeiroContasPagar.tableHeaderDueDate')}</TableHead>
                    <TableHead className="border-l border-border px-3 py-2 text-left text-xs text-muted-foreground">{t('financeiroContasPagar.supplierLabel')}</TableHead>
                    <TableHead className="border-l border-border px-3 py-2 text-left text-xs text-muted-foreground">{t('financeiroContasPagar.descriptionLabel')}</TableHead>
                    <TableHead className="border-l border-border px-3 py-2 text-left text-xs text-muted-foreground">{t('financeiroContasPagar.categoryLabel')}</TableHead>
                    <TableHead className="border-l border-border px-3 py-2 text-right text-xs text-muted-foreground">{t('financeiroContasPagar.amountLabel')}</TableHead>
                    <TableHead className="border-l border-border px-3 py-2 text-left text-xs text-muted-foreground">{t('financeiroContasPagar.statusLabel')}</TableHead>
                    <TableHead className="border-l border-border px-3 py-2 text-right text-xs text-muted-foreground">{t('financeiroContasPagar.tableHeaderActions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payables.map((p) => {
                    const meta = STATUS_META[p.status];
                    return (
                      <TableRow key={p.id} className={cn(p.status === 'overdue' && 'bg-red-50/50 dark:bg-state-danger-bg/50')}>
                        <TableCell className="border border-border px-3 py-3 text-muted-foreground">
                          {new Date(`${p.due_date}T12:00:00`).toLocaleDateString('pt-BR')}
                        </TableCell>
                        <TableCell className="border border-border px-3 py-3 text-muted-foreground">{p.supplier ?? '—'}</TableCell>
                        <TableCell className="max-w-[260px] truncate border border-border px-3 py-3 text-muted-foreground">{p.description}</TableCell>
                        <TableCell className="border border-border px-3 py-3 text-muted-foreground">
                          <Badge variant="secondary">{catLabel(p.category)}</Badge>
                        </TableCell>
                        <TableCell className="border border-border px-3 py-3 text-right tabular-nums text-muted-foreground">{fmt(p.amount)}</TableCell>
                        <TableCell className="border border-border px-3 py-3">
                          <Badge variant={meta.variant} className={meta.className}>{meta.label}</Badge>
                        </TableCell>
                        <TableCell className="border border-border px-3 py-3 text-right">
                          {renderActions(p)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="space-y-2 md:hidden">
              {payables.map((p) => {
                const meta = STATUS_META[p.status];
                return (
                  <div
                    key={p.id}
                    className={cn('space-y-2 rounded-lg border border-border bg-card p-3 text-sm', p.status === 'overdue' && 'bg-red-50/50 dark:bg-state-danger-bg/50')}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 break-words font-medium">{p.description}</p>
                      <Badge variant={meta.variant} className={cn('shrink-0', meta.className)}>{meta.label}</Badge>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <dt className="text-muted-foreground">{t('financeiroContasPagar.tableHeaderDueDate')}</dt>
                      <dd className="text-right">{new Date(`${p.due_date}T12:00:00`).toLocaleDateString('pt-BR')}</dd>
                      <dt className="text-muted-foreground">{t('financeiroContasPagar.supplierLabel')}</dt>
                      <dd className="break-words text-right">{p.supplier ?? '—'}</dd>
                      <dt className="text-muted-foreground">{t('financeiroContasPagar.categoryLabel')}</dt>
                      <dd className="text-right">{catLabel(p.category)}</dd>
                      <dt className="text-muted-foreground">{t('financeiroContasPagar.amountLabel')}</dt>
                      <dd className="text-right font-medium tabular-nums">{fmt(p.amount)}</dd>
                    </dl>
                    <div className="flex justify-end border-t border-border pt-2">{renderActions(p)}</div>
                  </div>
                );
              })}
            </div>
          </>
          )}
          <ListPagination
            page={listPage}
            totalPages={payablesQuery.data?.totalPages ?? 1}
            total={payablesQuery.data?.total ?? 0}
            pageSize={API_PAGE_SIZE}
            onPageChange={setListPage}
            disabled={payablesQuery.isFetching}
          />
        </CardContent>
      </Card>

      {/* Modal de criação/edição — mesmo padrão (DashboardCreateFormDialog) usado
          no resto do financeiro (ex.: Novo Orçamento), em vez do Sheet lateral
          que essa tela usava antes e destoava do resto do app. */}
      <DashboardCreateFormDialog
        open={drawerOpen}
        onOpenChange={(o) => !o && setDrawerOpen(false)}
        title={editing ? t('financeiroContasPagar.editSheetTitle') : t('financeiroContasPagar.createSheetTitle')}
        contentClassName="md:max-w-lg"
        preventOutsideClose
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="border border-border-strong" onClick={() => setDrawerOpen(false)} disabled={saving}>
              {t('financeiroContasPagar.cancel')}
            </Button>
            <Button type="button" onClick={submitForm} disabled={saving}>
              {editing ? t('financeiroContasPagar.saveChangesButton') : t('financeiroContasPagar.createButton')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 md:space-y-6">
          <div className="space-y-1">
            <Label htmlFor="p-description">{t('financeiroContasPagar.descriptionFieldLabel')}</Label>
            <Input
              id="p-description"
              value={form.description}
              onChange={(ev) => setField('description', ev.target.value)}
              placeholder={t('financeiroContasPagar.descriptionPlaceholder')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="p-supplier">{t('financeiroContasPagar.supplierLabel')}</Label>
              <Input
                id="p-supplier"
                value={form.supplier}
                onChange={(ev) => setField('supplier', ev.target.value)}
                placeholder={t('financeiroContasPagar.supplierPlaceholder')}
              />
            </div>
            <div className="space-y-1">
              <Label>{t('financeiroContasPagar.categoryFieldLabel')}</Label>
              <Select value={form.category} onValueChange={(v) => setField('category', v)}>
                <SelectTrigger>
                  <SelectValue placeholder={t('financeiroContasPagar.selectPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORY_OPTIONS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="p-amount">{t('financeiroContasPagar.amountFieldLabel')}</Label>
              <CurrencyInput
                id="p-amount"
                value={form.amount}
                onValueChange={(v) => setField('amount', v)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="p-due">{t('financeiroContasPagar.dueDateFieldLabel')}</Label>
              <Input
                id="p-due"
                type="date"
                value={form.due_date}
                onChange={(ev) => setField('due_date', ev.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>{t('financeiroContasPagar.recurrenceFieldLabel')}</Label>
              <Select value={form.recurrence} onValueChange={(v) => setField('recurrence', v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RECURRENCE_OPTIONS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="p-doc">{t('financeiroContasPagar.documentFieldLabel')}</Label>
              <Input
                id="p-doc"
                value={form.document_url}
                onChange={(ev) => setField('document_url', ev.target.value)}
                placeholder={t('financeiroContasPagar.documentPlaceholder')}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="p-notes">{t('financeiroContasPagar.notesFieldLabel')}</Label>
            <Textarea
              id="p-notes"
              value={form.notes}
              onChange={(ev) => setField('notes', ev.target.value)}
              rows={3}
            />
          </div>
        </div>
      </DashboardCreateFormDialog>

      {/* Dialog de confirmação de pagamento */}
      <Dialog open={!!paying} onOpenChange={(o) => !o && setPaying(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('financeiroContasPagar.confirmPayment')}</DialogTitle>
          </DialogHeader>

          {paying && (
            <div className="space-y-4">
              <div className="rounded-md bg-muted/50 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('financeiroContasPagar.descriptionLabel')}</span>
                  <span className="font-medium">{paying.description}</span>
                </div>
                {paying.supplier && (
                  <div className="mt-1 flex justify-between">
                    <span className="text-muted-foreground">{t('financeiroContasPagar.supplierLabel')}</span>
                    <span>{paying.supplier}</span>
                  </div>
                )}
                <div className="mt-1 flex justify-between">
                  <span className="text-muted-foreground">{t('financeiroContasPagar.amountLabel')}</span>
                  <span className="font-semibold">{fmt(paying.amount)}</span>
                </div>
              </div>

              <div>
                <Label>{t('financeiroContasPagar.paymentMethodFieldLabel')}</Label>
                <Select value={payMethod} onValueChange={setPayMethod}>
                  <SelectTrigger>
                    <SelectValue placeholder={t('financeiroContasPagar.selectPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    {PAY_METHODS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="pay-date">{t('financeiroContasPagar.paymentDateFieldLabel')}</Label>
                <Input
                  id="pay-date"
                  type="date"
                  value={payDate}
                  onChange={(ev) => setPayDate(ev.target.value)}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPaying(null)} disabled={submittingPay}>
              {t('financeiroContasPagar.cancel')}
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700 dark:hover:bg-green-500"
              onClick={submitPay}
              disabled={submittingPay || !payMethod}
            >
              <Wallet className="mr-2 size-4" />
              {t('financeiroContasPagar.confirmPayment')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
