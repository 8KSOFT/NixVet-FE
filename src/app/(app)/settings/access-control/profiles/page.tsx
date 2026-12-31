'use client';

import React, { useMemo, useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DashboardCreateFormDialog } from '@/components/dashboard-create-form-dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { useForm, Controller } from 'react-hook-form';
import { Plus, Pencil, Trash2, Loader2, ShieldCheck, Lock } from 'lucide-react';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { API_PAGE_SIZE } from '@/lib/pagination';
import { ListPagination } from '@/components/list-pagination';
import { CheckboxMultiSelect } from '@/components/checkbox-multi-select';
import {
  useAccessProfilesListQuery,
  useAccessProfilesPagedQuery,
  useCreateAccessProfileMutation,
  useUpdateAccessProfileMutation,
  useDeleteAccessProfileMutation,
} from '@/hooks/apiHooks/useAccessProfiles';
import type { AccessProfile, AccessProfilePayload } from '@/app/types/access-profile';
import type { Permission } from '@/app/types/permission';
import type { ApiRequestError } from '@/app/types/api-error';

type FormValues = {
  name: string;
  slug: string;
  description: string;
  is_active: boolean;
  permission_ids: string[];
};

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export default function AccessControlProfilesPage() {
  const { t } = useTranslation();
  const [listPage, setListPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<AccessProfile | null>(null);

  const { register, handleSubmit, reset, control, watch, setValue } = useForm<FormValues>({
    defaultValues: { is_active: true, permission_ids: [] },
  });

  const { data, isLoading: loading, error } = useAccessProfilesPagedQuery(listPage);
  const forbidden = (error as ApiRequestError | null)?.response?.status === 403;
  const list = forbidden ? [] : (data?.items ?? []);
  const listTotal = data?.total ?? 0;
  const listTotalPages = data?.totalPages ?? 1;

  // O catálogo bruto (`GET /access-control/permissions`) é restrito a superadmin no backend.
  // Para montar o seletor aqui, derivamos as permissões disponíveis a partir dos perfis
  // visíveis ao tenant (sistema + customizados), que já vêm com as permissões embutidas.
  const {
    data: allProfiles,
    isLoading: permissionsLoading,
    error: permissionsError,
  } = useAccessProfilesListQuery(modalOpen);
  const permissionsForbidden = (permissionsError as ApiRequestError | null)?.response?.status === 403;
  const permissionCatalog = useMemo(() => {
    const byId = new Map<string, Permission>();
    for (const profile of allProfiles ?? []) {
      for (const permission of profile.permissions) {
        byId.set(permission.id, permission);
      }
    }
    return [...byId.values()].sort(
      (a, b) => a.resource.localeCompare(b.resource) || a.action.localeCompare(b.action),
    );
  }, [allProfiles]);
  const permissionOptions = permissionCatalog.map((p) => ({
    value: p.id,
    label: `${p.name} (${p.key})`,
    description: p.description,
  }));

  const createMutation = useCreateAccessProfileMutation();
  const updateMutation = useUpdateAccessProfileMutation();
  const deleteMutation = useDeleteAccessProfileMutation();

  const nameValue = watch('name');
  const isEditing = !!editingProfile;

  const openCreate = () => {
    setEditingProfile(null);
    reset({ name: '', slug: '', description: '', is_active: true, permission_ids: [] });
    setModalOpen(true);
  };

  const openEdit = (row: AccessProfile) => {
    setEditingProfile(row);
    reset({
      name: row.name,
      slug: row.slug,
      description: row.description ?? '',
      is_active: row.is_active,
      permission_ids: row.permissions.map((p) => p.id),
    });
    setModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteMutation.mutateAsync(id);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsAccessProfiles.toasts.deleteError')));
    }
  };

  const onSubmit = async (values: FormValues) => {
    const payload: AccessProfilePayload = {
      name: values.name.trim(),
      slug: (values.slug.trim() || slugify(values.name)) || values.name,
      description: values.description.trim() || undefined,
      permission_ids: values.permission_ids,
      is_active: values.is_active,
    };
    try {
      if (editingProfile) {
        await updateMutation.mutateAsync({ id: editingProfile.id, payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      setModalOpen(false);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('settingsAccessProfiles.toasts.saveError')));
    }
  };

  if (forbidden) {
    return (
      <div>
        <h1 className="mb-4 flex items-center gap-2 text-2xl font-heading font-bold text-primary">
          <ShieldCheck className="h-6 w-6" /> {t('settingsAccessProfiles.title')}
        </h1>
        <p className="text-muted-foreground">{t('settingsAccessProfiles.forbidden')}</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="mb-2 flex items-center gap-2 text-2xl font-heading font-bold text-primary">
        <ShieldCheck className="h-6 w-6" /> {t('settingsAccessProfiles.title')}
      </h1>
      <p className="mb-6 text-sm text-muted-foreground">
        {t('settingsAccessProfiles.description')}{' '}
        <span className="font-medium">{t('settingsAccessProfiles.team')}</span>.
      </p>
      <Card className="rounded-none border-0 bg-transparent py-0 shadow-none sm:rounded-xl sm:border sm:border-border/80 sm:bg-card sm:py-6 sm:shadow-(--shadow-card)">
        <CardContent className="px-0 pt-0 sm:px-6 sm:pt-6">
          <Button onClick={openCreate} className="mb-4 w-full bg-primary sm:w-auto">
            <Plus className="w-4 h-4 mr-2" /> {t('settingsAccessProfiles.newProfile')}
          </Button>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : list.length === 0 ? (
            <div className="rounded-lg border border-border-strong bg-card py-8 text-center text-sm text-muted-foreground">
              {t('settingsAccessProfiles.emptyState')}
            </div>
          ) : (
            <div>
              {/* Desktop / tablet: tabela */}
              <div className="hidden overflow-x-auto rounded-lg border border-border-strong md:block">
                <Table className="min-w-full border-collapse bg-card text-sm">
                  <TableHeader>
                    <TableRow className="border-b border-border-strong h-15">
                      <TableHead>{t('settingsAccessProfiles.table.name')}</TableHead>
                      <TableHead>{t('settingsAccessProfiles.table.slug')}</TableHead>
                      <TableHead>{t('settingsAccessProfiles.table.permissions')}</TableHead>
                      <TableHead>{t('settingsAccessProfiles.table.origin')}</TableHead>
                      <TableHead>{t('settingsAccessProfiles.table.status')}</TableHead>
                      <TableHead className="w-30">{t('settingsAccessProfiles.table.actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {list.map((r) => (
                      <TableRow className="border-b border-border-strong h-15" key={r.id}>
                        <TableCell>{r.name}</TableCell>
                        <TableCell className="font-mono text-xs">{r.slug}</TableCell>
                        <TableCell>{r.permissions.length}</TableCell>
                        <TableCell>
                          <Badge variant={r.is_system ? 'secondary' : 'default'}>
                            {r.is_system ? t('settingsAccessProfiles.origin.system') : t('settingsAccessProfiles.origin.custom')}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={r.is_active ? 'success' : 'secondary'}>
                            {r.is_active ? t('settingsAccessProfiles.status.active') : t('settingsAccessProfiles.status.inactive')}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {r.is_system ? (
                            <div className="flex items-center gap-1 text-muted-foreground" title={t('settingsAccessProfiles.systemReadOnlyTooltip')}>
                              <Lock className="w-4 h-4" />
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <Button variant="ghost" size="icon" aria-label={t('a11y.edit')} className="p-0" onClick={() => openEdit(r)}>
                                <Pencil className="w-4 h-4" />
                              </Button>
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon" aria-label={t('a11y.delete')}
                                    className="p-0 text-destructive hover:text-destructive"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>{t('settingsAccessProfiles.deleteDialog.title')}</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      {t('settingsAccessProfiles.deleteDialog.description', { name: r.name })}
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>{t('settingsAccessProfiles.deleteDialog.cancel')}</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => handleDelete(r.id)}>
                                      {t('settingsAccessProfiles.deleteDialog.confirm')}
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </div>
                          )}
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
                        <p className="font-mono text-xs text-muted-foreground">{r.slug}</p>
                      </div>
                      {r.is_system ? (
                        <div
                          className="flex shrink-0 items-center gap-1 text-muted-foreground"
                          title={t('settingsAccessProfiles.systemReadOnlyTooltip')}
                        >
                          <Lock className="w-4 h-4" />
                        </div>
                      ) : (
                        <div className="flex shrink-0 items-center gap-2">
                          <Button variant="ghost" size="icon" aria-label={t('a11y.edit')} className="p-0" onClick={() => openEdit(r)}>
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon" aria-label={t('a11y.delete')}
                                className="p-0 text-destructive hover:text-destructive"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>{t('settingsAccessProfiles.deleteDialog.title')}</AlertDialogTitle>
                                <AlertDialogDescription>
                                  {t('settingsAccessProfiles.deleteDialog.description', { name: r.name })}
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>{t('settingsAccessProfiles.deleteDialog.cancel')}</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDelete(r.id)}>
                                  {t('settingsAccessProfiles.deleteDialog.confirm')}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Badge variant={r.is_system ? 'secondary' : 'default'}>
                        {r.is_system ? t('settingsAccessProfiles.origin.system') : t('settingsAccessProfiles.origin.custom')}
                      </Badge>
                      <Badge variant={r.is_active ? 'success' : 'secondary'}>
                        {r.is_active ? t('settingsAccessProfiles.status.active') : t('settingsAccessProfiles.status.inactive')}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{t('settingsAccessProfiles.permissionsCount', { count: r.permissions.length })}</span>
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
        title={isEditing ? t('settingsAccessProfiles.formDialog.editTitle') : t('settingsAccessProfiles.formDialog.createTitle')}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="border border-border-strong"
              onClick={() => setModalOpen(false)}
            >
              {t('settingsAccessProfiles.formDialog.cancel')}
            </Button>
            <Button type="submit" form="access-profile-form" className="bg-primary" disabled={!nameValue}>
              {isEditing ? t('settingsAccessProfiles.formDialog.save') : t('settingsAccessProfiles.formDialog.create')}
            </Button>
          </div>
        }
      >
        <form id="access-profile-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4 md:space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">{t('settingsAccessProfiles.formDialog.nameLabel')}</Label>
              <Input
                id="name"
                placeholder={t('settingsAccessProfiles.formDialog.namePlaceholder')}
                {...register('name', { required: true })}
                onChange={(e) => {
                  setValue('name', e.target.value);
                  if (!isEditing) setValue('slug', slugify(e.target.value));
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="slug">{t('settingsAccessProfiles.formDialog.slugLabel')}</Label>
              <Input id="slug" placeholder={t('settingsAccessProfiles.formDialog.slugPlaceholder')} {...register('slug', { required: true })} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">{t('settingsAccessProfiles.formDialog.descriptionLabel')}</Label>
            <Input id="description" placeholder={t('settingsAccessProfiles.formDialog.descriptionPlaceholder')} {...register('description')} />
          </div>
          <div className="flex items-center gap-2">
            <Controller
              name="is_active"
              control={control}
              render={({ field }) => (
                <Switch id="is_active" checked={field.value} onCheckedChange={field.onChange} />
              )}
            />
            <Label htmlFor="is_active">{t('settingsAccessProfiles.formDialog.activeLabel')}</Label>
          </div>
          <div className="space-y-2">
            <Label className="block">{t('settingsAccessProfiles.formDialog.permissionsLabel')}</Label>
            {permissionsLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
              </div>
            ) : permissionsForbidden ? (
              <p className="text-sm text-muted-foreground">{t('settingsAccessProfiles.formDialog.permissionsLoadError')}</p>
            ) : (
              <Controller
                name="permission_ids"
                control={control}
                render={({ field }) => (
                  <CheckboxMultiSelect
                    options={permissionOptions}
                    selected={field.value}
                    onChange={field.onChange}
                    emptyMessage={t('settingsAccessProfiles.formDialog.permissionsEmptyMessage')}
                  />
                )}
              />
            )}
          </div>
        </form>
      </DashboardCreateFormDialog>
    </div>
  );
}
