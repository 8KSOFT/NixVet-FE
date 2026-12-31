'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { useTranslation } from '@/hooks/useTranslation';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { DashboardCreateFormDialog } from '@/components/dashboard-create-form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { useForm, Controller } from 'react-hook-form';
import { Plus, Loader2 } from 'lucide-react';
import { API_PAGE_SIZE } from '@/lib/pagination';
import { ListPagination } from '@/components/list-pagination';
import type { VaccineReminder, VaccineReminderPayload } from '@/app/types/vaccine-reminder';
import {
  useCreateVaccineReminderMutation,
  useDueVaccineRemindersQuery,
  useVaccineRemindersQuery,
} from '@/hooks/apiHooks/useVaccineReminders';
import { PacienteBusca } from '@/components/paciente-busca';

interface VaccineFormValues {
  patient_id: string;
  vaccine_name: string;
  next_due_date: string;
}

function ReminderTable({ data, loading }: { data: VaccineReminder[]; loading: boolean }) {
  const { t } = useTranslation();

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }
  if (data.length === 0) {
    return (
      <div className="rounded-lg border border-border-strong bg-card py-8 text-center text-sm text-muted-foreground">
        {t('vaccines.emptyReminders')}
      </div>
    );
  }
  return (
    <>
      {/* Desktop / tablet: tabela */}
      <div className="hidden overflow-x-auto rounded-lg border border-border-strong md:block">
        <Table className="min-w-full border-collapse bg-card text-sm">
          <TableHeader>
            <TableRow className="border-b border-border-strong h-15">
              <TableHead>{t('vaccines.tableHeaderPatient')}</TableHead>
              <TableHead>{t('vaccines.tableHeaderVaccine')}</TableHead>
              <TableHead>{t('vaccines.tableHeaderNextDose')}</TableHead>
              <TableHead>{t('vaccines.tableHeaderStatus')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => (
              <TableRow className="border-b border-border-strong h-15" key={r.id}>
                <TableCell>{r.patient?.name}</TableCell>
                <TableCell>{r.vaccine_name}</TableCell>
                <TableCell>{r.next_due_date}</TableCell>
                <TableCell>{r.reminder_status}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile: cards */}
      <div className="space-y-3 md:hidden">
        {data.map((r) => (
          <div key={r.id} className="rounded-lg border border-border-strong bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="truncate font-medium">{r.patient?.name}</p>
              <Badge variant="secondary" className="shrink-0">
                {r.reminder_status}
              </Badge>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">{t('vaccines.tableHeaderVaccine')}</p>
                <p className="truncate">{r.vaccine_name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t('vaccines.tableHeaderNextDose')}</p>
                <p>{r.next_due_date}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function VaccinesContent() {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [duePage, setDuePage] = useState(1);
  const [allPage, setAllPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const { register, handleSubmit, reset, control } = useForm<VaccineFormValues>();

  // Entrada vinda do "+ Novo" (Command Palette / menu global) — abre o dialog de
  // criação já existente e limpa o parâmetro da URL logo em seguida.
  useEffect(() => {
    if (searchParams?.get('create') === '1') {
      setModalOpen(true);
      router.replace(pathname ?? '/vaccines', { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const { data: allPageData, isLoading: loadingAll } = useVaccineRemindersQuery(allPage);
  const { data: duePageData, isLoading: loadingDue } = useDueVaccineRemindersQuery(duePage, 30);
  const loading = loadingAll || loadingDue;

  const allReminders = allPageData?.items ?? [];
  const allTotal = allPageData?.total ?? 0;
  const allTotalPages = allPageData?.totalPages ?? 1;
  const dueSoon = duePageData?.items ?? [];
  const dueTotal = duePageData?.total ?? 0;
  const dueTotalPages = duePageData?.totalPages ?? 1;

  const createReminder = useCreateVaccineReminderMutation();

  const onSubmit = async (values: VaccineFormValues) => {
    try {
      const payload: VaccineReminderPayload = values;
      await createReminder.mutateAsync(payload);
      setModalOpen(false);
      reset();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('vaccines.createError')));
    }
  };

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-8">
        <h1 className="text-2xl font-bold">{t('vaccines.title')}</h1>
        <Button onClick={() => setModalOpen(true)} className="w-full bg-primary sm:w-auto">
          <Plus className="w-4 h-4 mr-2" /> {t('vaccines.newButton')}
        </Button>
      </div>

      <div className="bg-transparent border-none shadow-none">
        <Tabs defaultValue="due">
          <TabsList>
            <TabsTrigger value="due">{t('vaccines.tabDue')}</TabsTrigger>
            <TabsTrigger value="all">{t('vaccines.tabAll')}</TabsTrigger>
          </TabsList>
          <TabsContent value="due">
            <div className="rounded-md overflow-hidden border-none">
              <ReminderTable data={dueSoon} loading={loading} />
              <ListPagination
                page={duePage}
                totalPages={dueTotalPages}
                total={dueTotal}
                pageSize={API_PAGE_SIZE}
                onPageChange={setDuePage}
                disabled={loading}
              />
            </div>
          </TabsContent>
          <TabsContent value="all">
            <div className="rounded-md overflow-hidden border-none">
              <ReminderTable data={allReminders} loading={loading} />
              <ListPagination
                page={allPage}
                totalPages={allTotalPages}
                total={allTotal}
                pageSize={API_PAGE_SIZE}
                onPageChange={setAllPage}
                disabled={loading}
              />
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <DashboardCreateFormDialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={t('vaccines.dialogTitle')}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              {t('vaccines.cancel')}
            </Button>
            <Button type="submit" form="vaccine-reminder-form" className="bg-primary">
              {t('vaccines.createButton')}
            </Button>
          </div>
        }
      >
        <form id="vaccine-reminder-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4 md:space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-2 md:col-span-2">
              <Label>{t('vaccines.tableHeaderPatient')}</Label>
              <Controller
                name="patient_id"
                control={control}
                rules={{ required: true }}
                render={({ field }) => (
                  <PacienteBusca
                    value={field.value}
                    onChange={(v) => field.onChange(v)}
                    placeholder={t('vaccines.selectPlaceholder')}
                  />
                )}
              />
            </div>
            <div className="space-y-2">
              <Label>{t('vaccines.tableHeaderNextDose')}</Label>
              <Input type="date" {...register('next_due_date', { required: true })} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>{t('vaccines.tableHeaderVaccine')}</Label>
            <Input {...register('vaccine_name', { required: true })} placeholder={t('vaccines.vaccineNamePlaceholder')} />
          </div>
        </form>
      </DashboardCreateFormDialog>
    </div>
  );
}

export default function VaccinesPage() {
  const { t } = useTranslation();
  return (
    <Suspense fallback={<div className="p-6">{t('vaccines.loading')}</div>}>
      <VaccinesContent />
    </Suspense>
  );
}
