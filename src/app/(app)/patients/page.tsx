'use client';

import { formatarMicrochip, microchipValido } from '@/lib/documentos';
import { logarErroDeApi } from '@/lib/problem';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import type { PatientFormValues, PatientRow } from '@/app/types/patient';
import { useForm, Controller } from 'react-hook-form';
import React, { Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import Link from 'next/link';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';

import { Plus, Pencil, Trash2, History, Stethoscope, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { API_PAGE_SIZE } from '@/lib/pagination';
import {
  patientKeys,
  useCreatePatientMutation,
  useDeletePatientMutation,
  usePatientsQuery,
  useUpdatePatientMutation,
  type PatientPayload,
} from '@/hooks/apiHooks/usePatients';
import { ProfilePhoto, ProfilePhotoUploader } from '@/components/shared/profile-photo';
import { useTutorsListQuery } from '@/hooks/apiHooks/useTutors';
import { EstadoErro } from '@/components/estado-erro';
import { useCreateMedicalRecordMutation } from '@/hooks/apiHooks/useMedicalRecords';
import {
  useCreateSupportOptionMutation,
  usePagedSupportOptionsQuery,
  useSupportOptionsQuery,
} from '@/hooks/apiHooks/useCatalogSupport';

import { ListPagination } from '@/components/list-pagination';

import { Button } from '@/components/ui/button';
import { DashboardCreateFormDialog } from '@/components/dashboard-create-form-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useHasPermission } from '@/hooks/useHasPermission';

const NO_TUTOR_REASON_LABEL_KEYS: Record<string, string> = {
  EMERGENCIA: 'patients.noTutorReason.emergencia',
  ABANDONO: 'patients.noTutorReason.abandono',
};

const BREED_DISCRIMINATOR: Record<string, string> = {
  CANINO: 'ANIMAL_RACA_CAO',
  FELINO: 'ANIMAL_RACA_GATO',
  BOVINO: 'ANIMAL_RACA_BOVINO',
  EQUINO: 'ANIMAL_RACA_EQUINO',
  OUTRO: 'ANIMAL_RACA_OUTRO',
};

/** Alinha valor salvo / legado ao código usado no catálogo support */
function normalizeSpeciesCode(species: string) {
  const s = (species || '').trim().toUpperCase();
  if (s === 'CÃO' || s === 'CAO' || s === 'CACHORRO') return 'CANINO';
  if (s === 'GATO') return 'FELINO';
  return s;
}

function getBreedDiscriminator(species: string) {
  const code = normalizeSpeciesCode(species);
  return BREED_DISCRIMINATOR[code] ?? 'ANIMAL_RACA_OUTRO';
}

function guardianLabel(record: PatientRow, t: TFunction): string {
  if (record.tutor?.name) return record.tutor.name;
  if (record.no_tutor_reason) {
    const key = NO_TUTOR_REASON_LABEL_KEYS[record.no_tutor_reason];
    const reasonLabel = key ? t(key) : record.no_tutor_reason;
    return t('patients.noTutorLabel', { reason: reasonLabel });
  }
  return '—';
}

function PatientsContent() {
  const [breedSearchValue, setBreedSearchValue] = useState('');
  const [breedOpen, setBreedOpen] = useState(false);
  const [listPage, setListPage] = useState(1);
  const [listTutorFilter, setListTutorFilter] = useState('');
  const [rawSearch, setRawSearch] = useState('');
  const [search, setSearch] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  // "Nova Consulta / Atendimento" (Command Palette / menu "+ Novo") cai aqui via
  // ?intent=start-atendimento pedindo pra escolher o paciente — enquanto ativo,
  // cada linha ganha um botão que já cria a ficha e leva pro atendimento.
  const [startAtendimentoIntent, setStartAtendimentoIntent] = useState(false);
  const [creatingRecordFor, setCreatingRecordFor] = useState<string | null>(null);
  const { t } = useTranslation('common');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
    control,
    handleSubmit,
    watch,
    reset,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<PatientFormValues>();

  const watchedSpecies = watch('species');
  const watchedTutorChoice = watch('tutor_choice');
  const breedDiscriminator = watchedSpecies ? getBreedDiscriminator(watchedSpecies) : null;

  const {
    data: patientsPage,
    isLoading: loading,
    isError: patientsError,
    error: patientsErrorDetail,
    refetch: refetchPatients,
  } = usePatientsQuery(
    listPage,
    listTutorFilter || undefined,
    search || undefined,
  );
  const patients = patientsPage?.items ?? [];
  const listTotal = patientsPage?.total ?? 0;
  const listTotalPages = patientsPage?.totalPages ?? 1;

  // Pacientes é tela compartilhada com a recepção, que não tem
  // `medical_records.read`: o prontuário responde 403 para ela desde que o
  // RBAC granular passou a valer. (O modo "iniciar atendimento" já não a
  // alcança — o item do menu "+ Novo" é filtrado pela chave `medical-records`.)
  const podeVerProntuario = useHasPermission('medical_records.read');

  // Lista completa de tutores (todas as páginas) só alimenta selects — a tabela usa
  // `record.tutor`, incluído em cada linha. Busca quando o filtro abre, quando há
  // filtro ativo (o botão mostra o nome do tutor escolhido) ou com o dialog de
  // criar/editar aberto; não a cada visita à tela.
  const [tutorFilterOpen, setTutorFilterOpen] = useState(false);
  const { data: tutors = [] } = useTutorsListQuery(tutorFilterOpen || !!listTutorFilter || modalVisible);
  const { data: speciesOptions = [] } = useSupportOptionsQuery('ANIMAL_ESPECIE');
  const { data: sexOptions = [] } = useSupportOptionsQuery('ANIMAL_GENERO');
  const { data: breedOptions = [] } = usePagedSupportOptionsQuery(breedDiscriminator);

  const createPatient = useCreatePatientMutation();
  const updatePatient = useUpdatePatientMutation();
  const deletePatient = useDeletePatientMutation();
  const createSupportOption = useCreateSupportOptionMutation();
  const createRecord = useCreateMedicalRecordMutation();

  const handleAddBreed = async (breedName?: string) => {
    const species = getValues('species');
    const disc = getBreedDiscriminator(species);
    const newBreed = (breedName ?? breedSearchValue)?.trim();
    if (!newBreed) return;
    try {
      await createSupportOption.mutateAsync({ discriminator: disc, description: newBreed });
      toast.success(t('patients.breedCreated', { name: newBreed }));
      setValue('breed', newBreed);
      setBreedSearchValue(newBreed);
      setBreedOpen(false);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('patients.breedCreateError')));
    }
  };

  useEffect(() => {
    setListPage(1);
  }, [listTutorFilter, search]);

  // Debounce leve (mesmo padrão do Command Palette) — evita 1 request por
  // tecla no backend, que já filtra por nome/chip_number via ILIKE.
  useEffect(() => {
    const id = window.setTimeout(() => setSearch(rawSearch.trim()), 250);
    return () => window.clearTimeout(id);
  }, [rawSearch]);

  const handleAdd = () => {
    setEditingId(null);
    reset();
    setBreedSearchValue('');
    setModalVisible(true);
  };

  // Entrada vinda do "+ Novo" (Command Palette / menu global): abre o dialog de
  // criação já existente desta página, ou avisa que precisa escolher o paciente
  // primeiro para iniciar um atendimento — e limpa o parâmetro da URL logo em
  // seguida, pra um F5 mais tarde não reabrir o dialog sozinho.
  useEffect(() => {
    if (searchParams?.get('create') === '1') {
      handleAdd();
      router.replace(pathname ?? '/patients', { scroll: false });
    } else if (searchParams?.get('intent') === 'start-atendimento') {
      toast.info(t('patients.selectPatientToStart'));
      setStartAtendimentoIntent(true);
      router.replace(pathname ?? '/patients', { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleStartAtendimento = async (record: PatientRow) => {
    setCreatingRecordFor(record.id);
    try {
      const created = await createRecord.mutateAsync({ patient_id: record.id });
      // `?patient=` deixa a ficha disparar as abas do paciente junto com a própria
      // ficha, sem esperar ela chegar pra descobrir o patient_id.
      router.push(`/medical-records/${created.id}?patient=${record.id}`);
    } catch (error) {
      logarErroDeApi('Error starting atendimento:', error);
      toast.error(t('patients.startAppointmentError'));
      setCreatingRecordFor(null);
    }
  };

  // Linha/card inteiro vira o alvo do clique nesse modo — os botões de ação
  // (timeline/editar/excluir) têm stopPropagation pra não disparar os dois ao
  // mesmo tempo. Ignora clique duplo enquanto já está criando uma ficha.
  const handleRowClick = (record: PatientRow) => {
    if (!startAtendimentoIntent || creatingRecordFor) return;
    handleStartAtendimento(record);
  };

  const editingPatient = patients.find((p) => p.id === editingId);

  const handleEdit = (record: PatientRow) => {
    setEditingId(record.id);
    const hasTutor = !!record.tutor_id;
    reset({
      name: record.name,
      species: record.species,
      breed: record.breed,
      age: record.age,
      weight: record.weight,
      sex: record.sex,
      chip_number: record.chip_number,
      deceased_at: record.deceased_at ? record.deceased_at.slice(0, 10) : undefined,
      tutor_id: record.tutor_id ?? undefined,
      tutor_choice: hasTutor ? 'yes' : 'no',
      no_tutor_reason: record.no_tutor_reason ?? undefined,
    });
    setBreedSearchValue(record.breed ?? '');
    setModalVisible(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await deletePatient.mutateAsync(id);
    } catch (error) {
      logarErroDeApi('Error deleting patient:', error);
      toast.error(t('patients.deleteError'));
    }
  };

  const onSubmit = async (values: PatientFormValues) => {
    const { tutor_choice, deceased_at, ...rest } = values;
    // Meia-noite local do dia escolhido: nunca cai no futuro quando o dia é hoje.
    const [ano, mes, dia] = (deceased_at ?? '').split('-').map(Number);
    const obito = deceased_at ? new Date(ano, mes - 1, dia).toISOString() : editingId ? null : undefined;
    const payload: PatientPayload =
      tutor_choice === 'yes'
        ? { ...rest, tutor_id: rest.tutor_id || null, no_tutor_reason: null }
        : {
            ...rest,
            tutor_id: null,
            no_tutor_reason: rest.no_tutor_reason || null,
          };
    if (obito !== undefined) payload.deceased_at = obito;
    try {
      if (editingId) {
        await updatePatient.mutateAsync({ id: editingId, payload });
        setModalVisible(false);
      } else {
        const created = await createPatient.mutateAsync(payload);
        setModalVisible(false);
        // Fluxo de criação rápida: paciente novo já nasce com um destino —
        // vai direto para o prontuário em vez de ficar na lista. Menos para
        // quem não tem `medical_records.read` (recepção): cadastrar paciente é
        // rotina dela, e o destino responderia 403 em cada busca da tela.
        if (podeVerProntuario) {
          router.push(`/medical-records/prontuario/${created.id}`);
        }
      }
    } catch (error) {
      logarErroDeApi('Error saving patient:', error);
      toast.error(t('patients.saveError'));
    }
  };

  const MIN_BREED_SEARCH = 3;
  const breedQuery = breedSearchValue.trim();
  const canSearchBreed = breedQuery.length >= MIN_BREED_SEARCH;
  // Autocomplete: só filtra/sugere a partir de 3 caracteres digitados.
  const filteredBreeds = canSearchBreed
    ? breedOptions.filter((o) => o.description.toLowerCase().includes(breedQuery.toLowerCase()))
    : [];
  const showAddBreed =
    canSearchBreed &&
    !breedOptions.some((o) => o.description.toLowerCase() === breedQuery.toLowerCase());

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center mb-8">
        <h1 className="text-2xl font-bold flex items-center gap-2">{t('patients.title')}</h1>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={rawSearch}
              onChange={(e) => setRawSearch(e.target.value)}
              placeholder={t('patients.searchPlaceholder')}
              className="h-9 w-full pl-8"
            />
          </div>
          <div className="flex items-center gap-2 sm:min-w-50">
            <Label className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
              {t('patients.dropdownLabel')}
            </Label>
            <Select
              value={listTutorFilter || '_all'}
              onValueChange={(v) => setListTutorFilter(v === '_all' ? '' : v)}
              onOpenChange={setTutorFilterOpen}
            >
              <SelectTrigger className="h-9 w-full sm:w-60">
                <SelectValue placeholder={t('patients.dropdownStandardOption')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">{t('patients.dropdownStandardOption')}</SelectItem>
                {tutors.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleAdd} className="w-full bg-primary hover:bg-primary/80 sm:w-auto">
            <Plus className="w-4 h-4 mr-2" /> {t('patients.createButton')}
          </Button>
        </div>
      </div>

      {startAtendimentoIntent && (
        <div className="mb-4 flex flex-col gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm text-foreground">
            <Stethoscope className="h-4 w-4 shrink-0 text-primary" />
            {t('patients.startAtendimentoBanner')}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="self-end sm:self-auto"
            onClick={() => setStartAtendimentoIntent(false)}
          >
            {t('patients.cancel')}
          </Button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-muted-foreground">{t('patients.loading')}</div>
      ) : patientsError ? (
        // Falha de carga não pode cair em "nenhum paciente cadastrado" — numa
        // clínica isso lê como dado sumido (e convida a recadastrar).
        <EstadoErro
          error={patientsErrorDetail}
          onRetry={() => void refetchPatients()}
          mensagem={t('errors.loadPatients')}
        />
      ) : (
        <div>
          {patients.length === 0 ? (
            <div className="rounded-lg border border-border-strong bg-white py-8 text-center text-sm text-muted-foreground">
              {search ? t('patients.emptySearchResult', { search }) : t('patients.emptyState')}
            </div>
          ) : (
            <>
              {/* Desktop / tablet: tabela */}
              <div className="hidden overflow-x-auto rounded-lg border border-border-strong md:block">
                <Table className="min-w-full border-collapse bg-white text-sm">
                  <TableHeader>
                    {/* Borda ou fundo customizado para o cabeçalho se desejar */}
                    <TableRow className="border-b border-border-strong h-15">
                      <TableHead>{t('patients.table.name')}</TableHead>
                      <TableHead>{t('patients.table.species')}</TableHead>
                      <TableHead>{t('patients.table.breed')}</TableHead>
                      <TableHead>{t('patients.table.guardian')}</TableHead>
                      <TableHead>{t('patients.table.actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {patients.map((record) => (
                      /* Aplica a cor gray-300 na borda inferior da linha */
                      <TableRow
                        className={cn(
                          'border-b border-border-strong h-15',
                          startAtendimentoIntent && 'cursor-pointer hover:bg-primary/5',
                        )}
                        key={record.id}
                        onClick={() => handleRowClick(record)}
                      >
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <ProfilePhoto url={record.photo_url} name={record.name} className="size-8" />
                            <span className="inline-flex items-center gap-2">
                              {record.name}
                              {creatingRecordFor === record.id && (
                                <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-primary" />
                              )}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>{record.species}</TableCell>
                        <TableCell>{record.breed}</TableCell>
                        <TableCell>{guardianLabel(record, t)}</TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1">
                            <Button asChild variant="ghost" size="icon" className="p-0" title={t('patients.viewTimeline')}>
                              <Link href={`/patients/${record.id}`}>
                                <History className="w-4 h-4" />
                              </Link>
                            </Button>
                            <Button variant="ghost" size="icon" aria-label={t('a11y.edit')} className="p-0" onClick={() => handleEdit(record)}>
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label={t('a11y.delete')} className="p-0">
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>{t('patients.deleteConfirmTitle')}</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    {t('patients.deleteConfirmDescription')}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>{t('patients.cancel')}</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDelete(record.id)}>{t('patients.confirm')}</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile: cards */}
              <div className="space-y-3 md:hidden">
                {patients.map((record) => (
                  <div
                    key={record.id}
                    className={cn(
                      'rounded-lg border border-border-strong bg-white p-4',
                      startAtendimentoIntent && 'cursor-pointer active:bg-primary/5',
                    )}
                    onClick={() => handleRowClick(record)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <ProfilePhoto url={record.photo_url} name={record.name} className="size-9 shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate font-medium flex items-center gap-2">
                            {record.name}
                            {creatingRecordFor === record.id && (
                              <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-primary" />
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {record.species}
                            {record.breed ? ` · ${record.breed}` : ''}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 text-sm">
                      <p className="text-xs text-muted-foreground">{t('patients.table.guardian')}</p>
                      <p className="truncate">{guardianLabel(record, t)}</p>
                    </div>

                    <div
                      className="mt-3 flex items-center justify-end gap-1 border-t border-border pt-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button asChild variant="ghost" size="icon" className="p-0" title={t('patients.viewTimeline')}>
                        <Link href={`/patients/${record.id}`}>
                          <History className="w-4 h-4" />
                        </Link>
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={t('a11y.edit')} className="p-0" onClick={() => handleEdit(record)}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={t('a11y.delete')} className="p-0">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>{t('patients.deleteConfirmTitle')}</AlertDialogTitle>
                            <AlertDialogDescription>
                              {t('patients.deleteConfirmDescription')}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>{t('patients.cancel')}</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(record.id)}>{t('patients.confirm')}</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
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

      <DashboardCreateFormDialog
        open={modalVisible}
        onOpenChange={setModalVisible}
        title={editingId ? t('patients.dialog.editTitle') : t('patients.dialog.createTitle')}
        bodyClassName="select-none"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="border border-border-strong"
              onClick={() => setModalVisible(false)}
            >
              {t('patients.cancel')}
            </Button>
            <Button type="submit" form="patient-create-form">
              {editingId ? t('patients.save') : t('patients.create')}
            </Button>
          </div>
        }
      >
        <form id="patient-create-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4 md:space-y-6">
          {editingId ? (
            <ProfilePhotoUploader
              target={`/patients/${editingId}`}
              invalidate={[patientKeys.all]}
              label={t('photo.labels.default')}
              url={editingPatient?.photo_url}
              name={editingPatient?.name}
            />
          ) : null}

          {/* Nome */}
          <div className="space-y-2">
            <Label htmlFor="name">{t('patients.form.nameLabel')}</Label>
            <Controller
              name="name"
              control={control}
              rules={{ required: t('patients.form.required') }}
              render={({ field }) => (
                <Input
                  className="ring-none border-border-strong shadow-none"
                  id="name"
                  {...field}
                  value={field.value ?? ''}
                />
              )}
            />
            {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
          </div>

          {/* Tutor choice */}
          <div className="space-y-2">
            <Label>{t('patients.form.tutorLabel')}</Label>
            {editingId && (
              <p className="text-xs text-muted-foreground">
                {t('patients.form.tutorEditHint')}
              </p>
            )}
            <Controller
              name="tutor_choice"
              control={control}
              rules={{
                required: t('patients.form.tutorChoiceRequired'),
              }}
              render={({ field }) => (
                <RadioGroup
                  value={field.value}
                  onValueChange={field.onChange}
                  className="flex min-h-11 items-stretch gap-0 border border-border-strong rounded-lg overflow-hidden"
                >
                  {/* LADO ESQUERDO: Transforma a div em Label clicável */}
                  <label
                    htmlFor="tutor-yes"
                    className="w-1/2 flex items-center gap-2 p-3 cursor-pointer hover:bg-muted active:bg-muted transition-colors"
                  >
                    <RadioGroupItem
                      value="yes"
                      id="tutor-yes"
                      className="size-4 shrink-0 bg-slate-300 data-[state=checked]:bg-transparent flex items-center justify-center [&_span]:flex [&_span]:items-center [&_span]:justify-center [&_span]:size-full [&_svg]:!size-[85%] [&_svg]:fill-current"
                    />
                    <span className="text-sm font-normal text-foreground">{t('patients.form.tutorChoiceYes')}</span>
                  </label>

                  {/* Linha Divisória Central */}
                  <div className="w-px self-stretch bg-slate-300 shrink-0"></div>

                  {/* LADO DIREITO: Transforma a div em Label clicável */}
                  <label
                    htmlFor="tutor-no"
                    className="w-1/2 flex items-center gap-2 p-3 cursor-pointer hover:bg-muted active:bg-muted transition-colors"
                  >
                    <RadioGroupItem
                      value="no"
                      id="tutor-no"
                      className="size-4 shrink-0 bg-slate-300 data-[state=checked]:bg-transparent flex items-center justify-center [&_span]:flex [&_span]:items-center [&_span]:justify-center [&_span]:size-full [&_svg]:!size-[85%] [&_svg]:fill-current"
                    />
                    <span className="text-sm font-normal text-foreground">{t('patients.form.tutorChoiceNo')}</span>
                  </label>
                </RadioGroup>
              )}
            />
            {errors.tutor_choice && <p className="text-sm text-destructive">{errors.tutor_choice.message}</p>}
          </div>

          {/* Container Unificado - A gaveta expande suave se houver qualquer escolha */}
          <div
            className={`transition-all duration-300 ease-in-out overflow-hidden ${
              watchedTutorChoice ? 'max-h-32 opacity-100 mt-2' : 'max-h-0 opacity-0 mt-0 pointer-events-none'
            }`}
          >
            {/* Conteúdo Dinâmico com Fade-in Interno */}
            <div key={watchedTutorChoice} className="animate-in fade-in duration-200 space-y-1">
              {/* CASO: Informar responsável agora */}
              {watchedTutorChoice === 'yes' && (
                <>
                  <Label>{t('patients.form.selectTutorLabel')}</Label>
                  <Controller
                    name="tutor_id"
                    control={control}
                    rules={{
                      required: watchedTutorChoice === 'yes' ? t('patients.form.selectTutorRequired') : false,
                    }}
                    render={({ field }) => (
                      <Select value={field.value ?? ''} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder={t('patients.form.selectTutorPlaceholder')} />
                        </SelectTrigger>
                        <SelectContent>
                          {tutors.map((tutor) => (
                            <SelectItem key={tutor.id} value={tutor.id}>
                              {tutor.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {errors.tutor_id && <p className="text-sm text-destructive">{errors.tutor_id.message}</p>}
                </>
              )}

              {/* CASO: Não informar responsável */}
              {watchedTutorChoice === 'no' && (
                <>
                  <Label>{t('patients.form.reasonLabel')}</Label>
                  <Controller
                    name="no_tutor_reason"
                    control={control}
                    rules={{
                      required: watchedTutorChoice === 'no' ? t('patients.form.reasonRequired') : false,
                    }}
                    render={({ field }) => (
                      <Select value={field.value ?? ''} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder={t('patients.form.selectReasonPlaceholder')} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="EMERGENCIA">{t('patients.noTutorReason.emergencia')}</SelectItem>
                          <SelectItem value="ABANDONO">{t('patients.noTutorReason.abandono')}</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {errors.no_tutor_reason && (
                    <p className="text-sm text-destructive">{errors.no_tutor_reason.message}</p>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Espécie + Raça */}
          <div className="grid grid-cols-2 md:grid-cols-2 gap-4 md:gap-4 max-md:grid-cols-2">
            <div className="space-y-1">
              <Label>{t('patients.form.speciesLabel')}</Label>
              <Controller
                name="species"
                control={control}
                rules={{ required: t('patients.form.required') }}
                render={({ field }) => (
                  <Select
                    value={field.value ?? ''}
                    onValueChange={(value) => {
                      field.onChange(value);
                      setValue('breed', '');
                      setBreedSearchValue('');
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t('patients.form.selectPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {speciesOptions.map((o) => (
                        <SelectItem key={o.id} value={o.description}>
                          {o.description}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.species && <p className="text-sm text-destructive">{errors.species.message}</p>}
            </div>

            {/* Raça — autocomplete (Input + sugestões), 3+ letras */}
            <div className="space-y-1">
              <Label>{t('patients.form.breedLabel')}</Label>
              <Controller
                name="breed"
                control={control}
                rules={{ required: t('patients.form.required') }}
                render={({ field }) => (
                  <div className="relative">
                    <Input
                      value={breedSearchValue}
                      disabled={!watchedSpecies}
                      autoComplete="off"
                      placeholder={watchedSpecies ? t('patients.form.breedPlaceholder') : t('patients.form.selectSpeciesFirstPlaceholder')}
                      onFocus={() => setBreedOpen(true)}
                      onBlur={() => window.setTimeout(() => setBreedOpen(false), 150)}
                      onChange={(e) => {
                        const v = e.target.value;
                        setBreedSearchValue(v);
                        field.onChange(v);
                        setBreedOpen(true);
                      }}
                    />
                    {breedOpen && watchedSpecies && (
                      <div className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover p-1 shadow-md">
                        {!canSearchBreed ? (
                          <div className="px-2 py-3 text-center text-sm text-muted-foreground">
                            {t('patients.form.breedMinChars')}
                          </div>
                        ) : filteredBreeds.length === 0 && !showAddBreed ? (
                          <div className="px-2 py-3 text-center text-sm text-muted-foreground">
                            {t('patients.form.breedNotFound')}
                          </div>
                        ) : (
                          <>
                            {filteredBreeds.map((o) => (
                              <button
                                type="button"
                                key={o.id}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  field.onChange(o.description);
                                  setBreedSearchValue(o.description);
                                  setBreedOpen(false);
                                }}
                                className="flex w-full items-center rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent"
                              >
                                {o.description}
                              </button>
                            ))}
                            {showAddBreed && (
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleAddBreed(breedSearchValue.trim())}
                                className="flex w-full items-center rounded-sm px-2 py-1.5 text-left text-sm text-primary hover:bg-accent"
                              >
                                <Plus className="mr-2 h-4 w-4" /> {t('patients.form.registerBreed', { name: breedSearchValue.trim() })}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              />
              {errors.breed && <p className="text-sm text-destructive">{errors.breed.message}</p>}
            </div>
          </div>

          {/* Idade, Peso, Sexo, Microchip */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="age">{t('patients.form.ageLabel')}</Label>
              <Controller
                name="age"
                control={control}
                rules={{ required: t('patients.form.required') }}
                render={({ field }) => (
                  <Input
                    id="age"
                    type="number"
                    min={0}
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(Number(e.target.value))}
                  />
                )}
              />
              {errors.age && <p className="text-sm text-destructive">{errors.age.message}</p>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="weight">{t('patients.form.weightLabel')}</Label>
              <Controller
                name="weight"
                control={control}
                rules={{ required: t('patients.form.required') }}
                render={({ field }) => (
                  <Input
                    id="weight"
                    type="number"
                    min={0}
                    step={0.1}
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(Number(e.target.value))}
                  />
                )}
              />
              {errors.weight && <p className="text-sm text-destructive">{errors.weight.message}</p>}
            </div>
            <div className="space-y-1">
              <Label>{t('patients.form.sexLabel')}</Label>
              <Controller
                name="sex"
                control={control}
                rules={{ required: t('patients.form.required') }}
                render={({ field }) => (
                  <Select value={field.value ?? ''} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder={t('patients.form.selectPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {sexOptions.map((o) => (
                        <SelectItem key={o.id} value={o.description}>
                          {o.description}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.sex && <p className="text-sm text-destructive">{errors.sex.message}</p>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="chip_number">{t('patients.form.chipLabel')}</Label>
              <Controller
                name="chip_number"
                control={control}
                rules={{
                  validate: (v) => !v || microchipValido(v) || t('patients.form.chipInvalid'),
                }}
                render={({ field }) => (
                  <Input
                    id="chip_number"
                    inputMode="numeric"
                    placeholder={t('patients.form.chipPlaceholder')}
                    {...field}
                    value={field.value ?? ''}
                    onChange={(e) => field.onChange(formatarMicrochip(e.target.value))}
                  />
                )}
              />
              {errors.chip_number && <p className="text-sm text-destructive">{errors.chip_number.message}</p>}
            </div>
          </div>
          {editingId && (
            <div className="space-y-1 md:max-w-xs">
              <Label htmlFor="deceased_at">{t('patients.form.deceasedLabel')}</Label>
              <Controller
                name="deceased_at"
                control={control}
                rules={{
                  validate: (v) =>
                    !v || v <= new Date().toLocaleDateString('en-CA') || t('patients.form.deceasedFuture'),
                }}
                render={({ field }) => (
                  <Input
                    id="deceased_at"
                    type="date"
                    max={new Date().toLocaleDateString('en-CA')}
                    {...field}
                    value={field.value ?? ''}
                  />
                )}
              />
              <p className="text-xs text-muted-foreground">{t('patients.form.deceasedHint')}</p>
              {errors.deceased_at && <p className="text-sm text-destructive">{errors.deceased_at.message}</p>}
            </div>
          )}
        </form>
      </DashboardCreateFormDialog>
    </div>
  );
}

export default function PatientsPage() {
  const { t } = useTranslation('common');
  return (
    <Suspense fallback={<div className="p-6">{t('patients.loading')}</div>}>
      <PatientsContent />
    </Suspense>
  );
}
