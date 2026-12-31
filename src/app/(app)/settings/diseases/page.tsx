'use client';

import React, { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DashboardCreateFormDialog } from '@/components/dashboard-create-form-dialog';
import { toast } from 'sonner';
import { useForm, Controller } from 'react-hook-form';
import { Plus, Pencil, Trash2, Loader2 } from 'lucide-react';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { API_PAGE_SIZE } from '@/lib/pagination';
import { ListPagination } from '@/components/list-pagination';
import {
  useDiseaseCategoriesQuery,
  useDiseasesPagedQuery,
  useCreateDiseaseMutation,
  useUpdateDiseaseMutation,
  useDeleteDiseaseMutation,
} from '@/hooks/apiHooks/useDiseases';
import type { Disease } from '@/app/types/disease';

type FormValues = { name: string; category_id?: string };

export default function SettingsDiseasesPage() {
  const { t } = useTranslation();
  const [listPage, setListPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const { register, handleSubmit, reset, control, formState: { errors } } = useForm<FormValues>();

  const { data: categories = [] } = useDiseaseCategoriesQuery();
  const { data, isLoading: loading } = useDiseasesPagedQuery(listPage);
  const list = data?.items ?? [];
  const listTotal = data?.total ?? 0;
  const listTotalPages = data?.totalPages ?? 1;
  const createMutation = useCreateDiseaseMutation();
  const updateMutation = useUpdateDiseaseMutation();
  const deleteMutation = useDeleteDiseaseMutation();

  const openCreate = () => {
    setEditingId(null);
    reset({ name: '', category_id: undefined });
    setModalOpen(true);
  };

  const openEdit = (row: Disease) => {
    setEditingId(row.id);
    const catId = row.disease_category_id ?? row.disease_category?.id;
    reset({ name: row.name, category_id: catId ? String(catId) : undefined });
    setModalOpen(true);
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteMutation.mutateAsync(id);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsDiseases.deleteError')));
    }
  };

  const onSubmit = async (values: FormValues) => {
    const payload = {
      name: values.name,
      category_id: values.category_id ? Number(values.category_id) : undefined,
    };
    try {
      if (editingId) {
        await updateMutation.mutateAsync({ id: editingId, payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      setModalOpen(false);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsDiseases.saveError')));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-heading font-bold mb-6">{t('settingsDiseases.title')}</h1>
      <Card className="rounded-none border-0 bg-transparent py-0 shadow-none sm:rounded-xl sm:border sm:border-border/80 sm:bg-card sm:py-6 sm:shadow-(--shadow-card)">
        <CardContent className="px-0 pt-0 sm:px-6 sm:pt-6">
          <Button onClick={openCreate} className="mb-4 w-full bg-primary sm:w-auto">
            <Plus className="w-4 h-4 mr-2" /> {t('settingsDiseases.newDisease')}
          </Button>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : list.length === 0 ? (
            <div className="rounded-lg border border-border-strong bg-card py-8 text-center text-sm text-muted-foreground">
              {t('settingsDiseases.emptyState')}
            </div>
          ) : (
            <div>
              {/* Desktop / tablet: tabela */}
              <div className="hidden overflow-x-auto rounded-lg border border-border-strong md:block">
              <Table className="min-w-full border-collapse bg-card text-sm">
                <TableHeader>
                  <TableRow className="border-b border-border-strong h-15">
                    <TableHead>{t('settingsDiseases.columnName')}</TableHead>
                    <TableHead>{t('settingsDiseases.columnCategory')}</TableHead>
                    <TableHead className="w-30">{t('settingsDiseases.columnActions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((r) => (
                    <TableRow className="border-b border-border-strong h-15" key={r.id}>
                      <TableCell>{r.name}</TableCell>
                      <TableCell>{r.disease_category?.name ?? r.disease_category_id ?? '—'}</TableCell>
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
                      <div className="min-w-0">
                        <p className="truncate font-medium">{r.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {r.disease_category?.name ?? r.disease_category_id ?? '—'}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(r)}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="sm" className="text-red-600 dark:text-state-danger-fg hover:text-red-700 dark:hover:text-state-danger-fg" onClick={() => handleDelete(r.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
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
        title={editingId ? t('settingsDiseases.editDisease') : t('settingsDiseases.newDisease')}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="border border-border-strong"
              onClick={() => setModalOpen(false)}
            >
              {t('settingsDiseases.cancel')}
            </Button>
            <Button type="submit" form="disease-form" className="bg-primary">
              {editingId ? t('settingsDiseases.save') : t('settingsDiseases.create')}
            </Button>
          </div>
        }
      >
        <form id="disease-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4 md:space-y-6">
          <div className="space-y-2">
            <Label>{t('settingsDiseases.categoryLabel')}</Label>
            <Controller
              name="category_id"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue placeholder={t('settingsDiseases.selectPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="name">{t('settingsDiseases.nameLabel')}</Label>
            <Input id="name" placeholder={t('settingsDiseases.namePlaceholder')} {...register('name', { required: true })} />
            {errors.name && <p className="text-sm text-destructive">{t('settingsDiseases.requiredField')}</p>}
          </div>
        </form>
      </DashboardCreateFormDialog>
    </div>
  );
}
