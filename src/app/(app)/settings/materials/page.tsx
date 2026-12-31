'use client';

import React, { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DashboardCreateFormDialog } from '@/components/dashboard-create-form-dialog';
import { toast } from 'sonner';
import { useForm, Controller } from 'react-hook-form';
import { Plus, Pencil, Trash2, Loader2 } from 'lucide-react';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { API_PAGE_SIZE } from '@/lib/pagination';
import { ListPagination } from '@/components/list-pagination';
import {
  useMaterialsPagedQuery,
  useCreateMaterialMutation,
  useUpdateMaterialMutation,
  useDeleteMaterialMutation,
} from '@/hooks/apiHooks/useMaterials';
import type { Material } from '@/app/types/material';
import { useCurrencyFormatter } from '@/lib/i18n/currency';

type FormValues = {
  name: string;
  private_price?: string;
  cost_price?: string;
  tax_percentage?: string;
};

export default function SettingsMaterialsPage() {
  const { t } = useTranslation();
  const fmt = useCurrencyFormatter();
  const fmtBRL = (v?: number | null) => (v == null ? '—' : fmt(v));
  const [listPage, setListPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const { register, handleSubmit, reset, control, formState: { errors } } = useForm<FormValues>();

  const { data, isLoading: loading } = useMaterialsPagedQuery(listPage);
  const list = data?.items ?? [];
  const listTotal = data?.total ?? 0;
  const listTotalPages = data?.totalPages ?? 1;
  const createMutation = useCreateMaterialMutation();
  const updateMutation = useUpdateMaterialMutation();
  const deleteMutation = useDeleteMaterialMutation();

  const openCreate = () => {
    setEditingId(null);
    reset({ name: '', private_price: '', cost_price: '', tax_percentage: '' });
    setModalOpen(true);
  };

  const openEdit = (row: Material) => {
    setEditingId(row.id);
    reset({
      name: row.name,
      private_price: row.private_price != null ? String(row.private_price) : '',
      cost_price: row.cost_price != null ? String(row.cost_price) : '',
      tax_percentage: row.tax_percentage != null ? String(row.tax_percentage) : '',
    });
    setModalOpen(true);
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteMutation.mutateAsync(id);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsMaterials.deleteError')));
    }
  };

  const onSubmit = async (values: FormValues) => {
    const payload = {
      name: values.name,
      private_price: values.private_price ? parseFloat(values.private_price) : undefined,
      cost_price: values.cost_price ? parseFloat(values.cost_price) : undefined,
      tax_percentage: values.tax_percentage ? parseFloat(values.tax_percentage) : 0,
    };
    try {
      if (editingId) {
        await updateMutation.mutateAsync({ id: editingId, payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      setModalOpen(false);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsMaterials.saveError')));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-heading font-bold mb-6">{t('settingsMaterials.title')}</h1>
      <Card className="rounded-none border-0 bg-transparent py-0 shadow-none sm:rounded-xl sm:border sm:border-border/80 sm:bg-card sm:py-6 sm:shadow-(--shadow-card)">
        <CardContent className="px-0 pt-0 sm:px-6 sm:pt-6">
          <Button onClick={openCreate} className="mb-4 w-full bg-primary sm:w-auto">
            <Plus className="w-4 h-4 mr-2" /> {t('settingsMaterials.newMaterial')}
          </Button>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : list.length === 0 ? (
            <div className="rounded-lg border border-border-strong bg-card py-8 text-center text-sm text-muted-foreground">
              {t('settingsMaterials.emptyState')}
            </div>
          ) : (
            <div>
              {/* Desktop / tablet: tabela */}
              <div className="hidden overflow-x-auto rounded-lg border border-border-strong md:block">
              <Table className="min-w-full border-collapse bg-card text-sm">
                <TableHeader>
                  <TableRow className="border-b border-border-strong h-15">
                    <TableHead>{t('settingsMaterials.nameColumn')}</TableHead>
                    <TableHead className="text-right">{t('settingsMaterials.costColumn')}</TableHead>
                    <TableHead className="text-right">{t('settingsMaterials.saleColumn')}</TableHead>
                    <TableHead className="text-right">{t('settingsMaterials.taxColumn')}</TableHead>
                    <TableHead className="w-30">{t('settingsMaterials.actionsColumn')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((r) => (
                    <TableRow className="border-b border-border-strong h-15" key={r.id}>
                      <TableCell>{r.name}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtBRL(r.cost_price)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtBRL(r.private_price)}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.tax_percentage != null ? `${Number(r.tax_percentage)}%` : '—'}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(r)}>
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="sm" className="text-red-600 dark:text-state-danger-fg hover:text-red-700 dark:hover:text-state-danger-fg" onClick={() => handleDelete(r.id)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>

              {/* Mobile: cards */}
              <div className="space-y-2 md:hidden">
                {list.map((r) => (
                  <div key={r.id} className="rounded-lg border border-border-strong p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate font-medium">{r.name}</p>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(r)}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="sm" className="text-red-600 dark:text-state-danger-fg hover:text-red-700 dark:hover:text-state-danger-fg" onClick={() => handleDelete(r.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">{t('settingsMaterials.costColumn')}</p>
                        <p className="tabular-nums">{fmtBRL(r.cost_price)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">{t('settingsMaterials.saleColumn')}</p>
                        <p className="tabular-nums">{fmtBRL(r.private_price)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">{t('settingsMaterials.taxColumn')}</p>
                        <p className="tabular-nums">{r.tax_percentage != null ? `${Number(r.tax_percentage)}%` : '—'}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <ListPagination
                page={listPage}
                totalPages={listTotalPages}
                total={listTotal}
                pageSize={API_PAGE_SIZE}
                onPageChange={setListPage}
                disabled={loading}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <DashboardCreateFormDialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editingId ? t('settingsMaterials.editMaterial') : t('settingsMaterials.newMaterial')}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="border border-border-strong"
              onClick={() => setModalOpen(false)}
            >
              {t('settingsMaterials.cancel')}
            </Button>
            <Button type="submit" form="material-form" className="bg-primary">
              {editingId ? t('settingsMaterials.save') : t('settingsMaterials.create')}
            </Button>
          </div>
        }
      >
        <form id="material-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4 md:space-y-6">
          <div className="space-y-2">
            <Label htmlFor="name">{t('settingsMaterials.nameLabel')}</Label>
            <Input id="name" placeholder={t('settingsMaterials.namePlaceholder')} {...register('name', { required: true })} />
            {errors.name && <p className="text-sm text-destructive">{t('settingsMaterials.nameRequired')}</p>}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="cost_price">{t('settingsMaterials.costLabel')}</Label>
              <Controller
                name="cost_price"
                control={control}
                render={({ field }) => (
                  <CurrencyInput id="cost_price" value={field.value} onValueChange={field.onChange} />
                )}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="private_price">{t('settingsMaterials.saleLabel')}</Label>
              <Controller
                name="private_price"
                control={control}
                render={({ field }) => (
                  <CurrencyInput id="private_price" value={field.value} onValueChange={field.onChange} />
                )}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tax_percentage">{t('settingsMaterials.taxLabel')}</Label>
              <Input id="tax_percentage" type="number" step="0.01" min="0" max="100" placeholder="0" {...register('tax_percentage')} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('settingsMaterials.taxHint')}
          </p>
        </form>
      </DashboardCreateFormDialog>
    </div>
  );
}
