'use client';

import React, { Suspense, useEffect, useState, useMemo, useRef } from 'react';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import Link from 'next/link';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DashboardCreateFormDialog } from '@/components/dashboard-create-form-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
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
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { CurrencyInput } from '@/components/ui/currency-input';
import { TelefoneInput } from '@/components/telefone-input';
import { telefoneValido } from '@/lib/telefone';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as Loader2,
  AlertTriangle,
  Clock,
  User2,
  Stethoscope,
  DollarSign,
  FileText,
  CheckCircle2,
  CreditCard,
  CalendarRange,
  CalendarClock,
  PawPrint,
  UserX,
  Ban,
} from 'lucide-react';
import { formatTimeBr, formatConsultationWeekdayDate, formatTimeRangeBr } from '@/lib/datetime-br';
import { useTranslation } from 'react-i18next';
import { useCurrencyFormatter, resolveAppLanguage, CURRENCY_BY_LANGUAGE } from '@/lib/i18n/currency';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import type { AvailabilitySlot, Consultation } from '@/app/types/consultation';
import type { GoogleEvent } from '@/app/types/google-integration';
import {
  useAvailableSlotsQuery,
  useCancelConsultationMutation,
  useConsultationQuery,
  useConsultationsDayCountsQuery,
  useConsultationsRangeQuery,
  useCreateConsultationMutation,
  useMarkNoShowConsultationMutation,
  useRescheduleConsultationMutation,
  useUpdateConsultationMutation,
} from '@/hooks/apiHooks/useConsultations';
import { useCreateMedicalRecordMutation } from '@/hooks/apiHooks/useMedicalRecords';
import { useCreatePatientMutation } from '@/hooks/apiHooks/usePatients';
import { PacienteBusca } from '@/components/paciente-busca';
import { useTutorsListQuery, useCreateTutorMutation } from '@/hooks/apiHooks/useTutors';
import { useVeterinariansQuery } from '@/hooks/apiHooks/useUsers';
import { useResourcesListQuery } from '@/hooks/apiHooks/useResources';
import { useAppointmentTypesQuery } from '@/hooks/apiHooks/useAppointmentTypes';
import { useGoogleStatusQuery, useGoogleEventsQuery } from '@/hooks/apiHooks/useGoogleIntegration';
import { useAwaitingFollowupsQuery } from '@/hooks/apiHooks/useExamFollowups';
import { useHasPermission } from '@/hooks/useHasPermission';
import { EstadoErro } from '@/components/estado-erro';
import { useSummarizeMutation, useStructureObservationsMutation } from '@/hooks/apiHooks/useAi';

type ViewMode = 'day' | 'week' | 'month' | 'year';

function buildCalendarDays(month: Dayjs): Dayjs[] {
  const start = month.startOf('month');
  const end = month.endOf('month');
  const days: Dayjs[] = [];
  for (let i = start.day() - 1; i >= 0; i--) days.push(start.subtract(i + 1, 'day'));
  for (let i = 0; i < end.date(); i++) days.push(start.add(i, 'day'));
  const rem = 42 - days.length;
  for (let i = 1; i <= rem; i++) days.push(end.add(i, 'day'));
  return days;
}

function buildWeekDays(date: Dayjs): Dayjs[] {
  const start = date.startOf('week');
  return Array.from({ length: 7 }, (_, i) => start.add(i, 'day'));
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

// Valores enviados como `species` ao backend permanecem em português (dado
// gravado no cadastro do paciente) — só o rótulo exibido é traduzido via `key`.
const SPECIES_OPTIONS = [
  { value: 'Canino', key: 'canine' },
  { value: 'Felino', key: 'feline' },
  { value: 'Ave', key: 'bird' },
  { value: 'Coelho', key: 'rabbit' },
  { value: 'Réptil', key: 'reptile' },
  { value: 'Outro', key: 'other' },
] as const;

function SlotSelect({
  veterinarianId,
  availability,
  availabilityLoading,
  value,
  onChange,
}: {
  veterinarianId: string;
  availability: AvailabilitySlot[];
  availabilityLoading: boolean;
  value: string;
  onChange: (v: string) => void;
}) {
  const { t } = useTranslation('common');
  const opts = (veterinarianId ? (availability.find((a) => a.vetId === veterinarianId)?.slots ?? []) : []).map((s) => ({
    value: s,
    label: formatTimeBr(s),
  }));
  return (
    <div className="w-full space-y-2">
      <Label>{t('calendar.appointmentDialog.availableSlotLabel')}</Label>
      {availabilityLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
          <Loader2 className="h-4 w-4 animate-spin" /> {t('calendar.loading')}
        </div>
      ) : (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder={t('calendar.selectPlaceholder')} />
          </SelectTrigger>
          <SelectContent>
            {opts.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

function CalendarContent() {
  const { t, i18n } = useTranslation('common');
  const fmt = useCurrencyFormatter();
  const currencySymbol = CURRENCY_BY_LANGUAGE[resolveAppLanguage(i18n.language)].symbol;
  const WEEKDAYS = [
    t('calendar.weekdaysShort.sun'),
    t('calendar.weekdaysShort.mon'),
    t('calendar.weekdaysShort.tue'),
    t('calendar.weekdaysShort.wed'),
    t('calendar.weekdaysShort.thu'),
    t('calendar.weekdaysShort.fri'),
    t('calendar.weekdaysShort.sat'),
  ];
  const MONTHS = [
    t('calendar.months.jan'),
    t('calendar.months.feb'),
    t('calendar.months.mar'),
    t('calendar.months.apr'),
    t('calendar.months.may'),
    t('calendar.months.jun'),
    t('calendar.months.jul'),
    t('calendar.months.aug'),
    t('calendar.months.sep'),
    t('calendar.months.oct'),
    t('calendar.months.nov'),
    t('calendar.months.dec'),
  ];
  const MONTHS_SHORT = [
    t('calendar.monthsShort.jan'),
    t('calendar.monthsShort.feb'),
    t('calendar.monthsShort.mar'),
    t('calendar.monthsShort.apr'),
    t('calendar.monthsShort.may'),
    t('calendar.monthsShort.jun'),
    t('calendar.monthsShort.jul'),
    t('calendar.monthsShort.aug'),
    t('calendar.monthsShort.sep'),
    t('calendar.monthsShort.oct'),
    t('calendar.monthsShort.nov'),
    t('calendar.monthsShort.dec'),
  ];
  const formatDuration = (m: number) => {
    if (m < 60) return t('calendar.durationMin', { value: m });
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? t('calendar.durationHoursMin', { hours: h, minutes: r }) : t('calendar.durationHours', { hours: h });
  };
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Dayjs>(dayjs());
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [selectedConsultation, setSelectedConsultation] = useState<Consultation | null>(null);
  const [selectedConsultationId, setSelectedConsultationId] = useState<string | null>(null);
  const [rescheduleVisible, setRescheduleVisible] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [currentMonth, setCurrentMonth] = useState<Dayjs>(dayjs());
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  // No mobile a agenda deve sempre abrir na visão de Dia (o dropdown some as
  // outras visões atrás de um menu, então "Dia" é o que faz sentido na tela
  // pequena). Roda só uma vez, após montar no cliente, pra não quebrar o SSR.
  useEffect(() => {
    if (window.matchMedia('(max-width: 639px)').matches) {
      setViewMode('day');
    }
  }, []);

  // Só o período que a grade mostra (até 01/10/2026 vinham todas as consultas
  // da clínica, todas as páginas, a cada abertura da agenda). Os limites
  // seguem as mesmas funções que montam a grade: 42 dias no mês, a semana, o
  // dia ou o ano.
  const intervaloVisivel = useMemo(() => {
    let inicio: Dayjs;
    let fim: Dayjs;
    if (viewMode === 'day') {
      inicio = currentMonth;
      fim = currentMonth;
    } else if (viewMode === 'week') {
      const dias = buildWeekDays(currentMonth);
      inicio = dias[0];
      fim = dias[dias.length - 1];
    } else if (viewMode === 'year') {
      inicio = currentMonth.startOf('year');
      fim = currentMonth.endOf('year');
    } else {
      const dias = buildCalendarDays(currentMonth);
      inicio = dias[0];
      fim = dias[dias.length - 1];
    }
    return { from: inicio.format('YYYY-MM-DD'), to: fim.format('YYYY-MM-DD') };
  }, [viewMode, currentMonth]);
  // A visão Ano só mostra quais dias têm consulta e o total do mês, então pede
  // a contagem por dia em vez das consultas do ano inteiro (PV-226).
  const visaoAno = viewMode === 'year';
  const consultasDoPeriodo = useConsultationsRangeQuery(intervaloVisivel.from, intervaloVisivel.to, !visaoAno);
  const totaisPorDia = useConsultationsDayCountsQuery(intervaloVisivel.from, intervaloVisivel.to, visaoAno);
  const {
    isLoading: consultationsLoading,
    isError: consultationsError,
    error: consultationsErrorObj,
    refetch: refetchConsultations,
  } = visaoAno ? totaisPorDia : consultasDoPeriodo;
  const consultations = useMemo(() => consultasDoPeriodo.data ?? [], [consultasDoPeriodo.data]);
  const consultasPorDia = useMemo(() => {
    const porDia = new Map<string, Consultation[]>();
    for (const c of consultations) {
      const dia = dayjs(c.consultation_date).format('YYYY-MM-DD');
      const doDia = porDia.get(dia);
      if (doDia) doDia.push(c);
      else porDia.set(dia, [c]);
    }
    return porDia;
  }, [consultations]);
  const totalPorDia = useMemo(
    () => new Map((totaisPorDia.data ?? []).map((d) => [d.day, d.count])),
    [totaisPorDia.data],
  );
  const { data: veterinarians = [] } = useVeterinariansQuery();
  const { data: resources = [] } = useResourcesListQuery();
  const { data: appointmentTypes = [] } = useAppointmentTypesQuery();
  // A agenda é uma das poucas telas que a recepção compartilha com a equipe
  // clínica, e o aviso de exames aguardando retorno é dado clínico: a recepção
  // não tem "Acompanhamentos" no menu nem `exam_requests.read` no backend, que
  // agora responde 403. Sem este gate ela levava um 403 por abertura da agenda.
  const podeVerAcompanhamentos = useHasPermission('exam_requests.read');
  const podeVerProntuarios = useHasPermission('medical_records.read');
  const podeIniciarAtendimento = useHasPermission('medical_records.write');
  const { data: awaitingFollowups } = useAwaitingFollowupsQuery(1, podeVerAcompanhamentos);
  const awaitingFollowupsCount = awaitingFollowups?.total ?? 0;

  const { data: googleStatus } = useGoogleStatusQuery();
  const googleConnected = !!googleStatus?.connected;
  const googleDiag = googleStatus ?? null;
  const monthFrom = useMemo(() => currentMonth.startOf('month').toISOString(), [currentMonth]);
  const monthTo = useMemo(() => currentMonth.endOf('month').toISOString(), [currentMonth]);
  const { data: googleEvents = [] } = useGoogleEventsQuery(monthFrom, monthTo, googleConnected);

  const { data: consultationDetail, isFetching: detailsLoading } = useConsultationQuery(
    detailsVisible ? selectedConsultationId : null,
  );
  useEffect(() => {
    if (consultationDetail) setSelectedConsultation(consultationDetail);
  }, [consultationDetail]);

  const createConsultation = useCreateConsultationMutation();
  const updateConsultation = useUpdateConsultationMutation();
  const rescheduleConsultation = useRescheduleConsultationMutation();
  const cancelConsultation = useCancelConsultationMutation();
  const markNoShowConsultation = useMarkNoShowConsultationMutation();
  const createRecordFromConsultation = useCreateMedicalRecordMutation();
  const updating = updateConsultation.isPending;
  const rescheduleLoading = rescheduleConsultation.isPending;
  const cancelling = cancelConsultation.isPending;
  const markingNoShow = markNoShowConsultation.isPending;
  const startingAtendimento = createRecordFromConsultation.isPending;

  const createTutor = useCreateTutorMutation();
  const createPatient = useCreatePatientMutation();
  const summarizeMutation = useSummarizeMutation();
  const structureMutation = useStructureObservationsMutation();
  const summarizeLoading = summarizeMutation.isPending;
  const structureLoading = structureMutation.isPending;

  // Custom overlay scrollbar for week view (visual only; native scrollbar hidden)
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const [thumbHeight, setThumbHeight] = useState(0);
  const [thumbTop, setThumbTop] = useState(0);
  const [showThumb, setShowThumb] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const update = () => {
      const { scrollHeight, clientHeight, scrollTop } = el;
      if (scrollHeight > clientHeight) {
        const h = Math.max((clientHeight / scrollHeight) * clientHeight, 24);
        setThumbHeight(h);
        const top = (scrollTop / (scrollHeight - clientHeight)) * (clientHeight - h);
        setThumbTop(Number.isFinite(top) ? top : 0);
        setShowThumb(true);
      } else {
        setShowThumb(false);
      }
    };

    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const ro = new ResizeObserver(update);
    ro.observe(el);

    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      ro.disconnect();
    };
  }, []);

  // Faz as visões dia/semana/ano ocuparem a altura disponível até o fim da
  // página (com uma margem no bottom), sem depender de vh fixo — o que está
  // acima (banner de trial, status do Google, toolbar) pode variar de altura.
  const viewsWrapperRef = useRef<HTMLDivElement | null>(null);
  const [availableViewHeight, setAvailableViewHeight] = useState<number | null>(null);

  useEffect(() => {
    const el = viewsWrapperRef.current;
    if (!el) return;

    const BOTTOM_MARGIN = 24;
    const MIN_HEIGHT = 240;

    const update = () => {
      const top = el.getBoundingClientRect().top;
      // `<main>` (layout do app) tem padding-bottom próprio (p-5/lg:p-8) que
      // vem DEPOIS do nosso wrapper no fluxo — sem descontar isso, a página
      // fica alguns px mais alta que a viewport e sobra um scroll Y à toa.
      const mainEl = el.closest('main');
      const mainPaddingBottom = mainEl ? parseFloat(getComputedStyle(mainEl).paddingBottom) || 0 : 0;
      const available = window.innerHeight - top - mainPaddingBottom - BOTTOM_MARGIN;
      setAvailableViewHeight(Math.max(available, MIN_HEIGHT));
    };

    update();
    window.addEventListener('resize', update);
    const ro = new ResizeObserver(update);
    ro.observe(document.body);

    return () => {
      window.removeEventListener('resize', update);
      ro.disconnect();
    };
  }, [viewMode, googleConnected]);

  /**
   * Filtro opcional por tutor: vai como `tutorId` pro `PacienteBusca`, que busca no
   * servidor (`GET /patients?tutor_id=&search=`) em vez de baixar a lista completa.
   * `useTutorsListQuery` ainda busca todas as páginas — só usada dentro do modal
   * "Agendar", então fica gated em `modalVisible`.
   */
  const [patientFilterTutorId, setPatientFilterTutorId] = useState('');

  // ── Quick-register new patient/tutor inline ──
  const { data: tutors = [] } = useTutorsListQuery(modalVisible);
  const [newPatientMode, setNewPatientMode] = useState(false);
  const [newTutorMode, setNewTutorMode] = useState(false); // false = select existing, true = create new
  const [creatingPatient, setCreatingPatient] = useState(false);
  const [newPet, setNewPet] = useState({
    name: '',
    species: '',
    breed: '',
    sex: '',
    age: '',
    weight: '',
  });
  const [newTutorId, setNewTutorId] = useState(''); // existing tutor id
  const [newTutor, setNewTutor] = useState({
    name: '',
    phone: '',
    email: '',
    cpf: '',
    cep: '',
  });

  const openDetails = (c: Consultation) => {
    setSelectedConsultation(c);
    setSelectedConsultationId(c.id);
    setDetailsVisible(true);
  };

  const [formData, setFormData] = useState({
    patient_id: '',
    consultation_date: '',
    veterinarian_id: '',
    slot_datetime: '',
    price: '',
    appointment_type_id: '',
    required_resources: [] as string[],
    observations: '',
  });

  const getListData = (day: Dayjs) => consultasPorDia.get(day.format('YYYY-MM-DD')) ?? [];
  const getGoogleByDay = (day: Dayjs) => googleEvents.filter((e) => e.start && dayjs(e.start).isSame(day, 'day'));

  const formatStatus = (s?: string) =>
    s === 'completed'
      ? t('calendar.status.completed')
      : s === 'cancelled'
        ? t('calendar.status.cancelled')
        : s === 'no_show'
          ? t('calendar.status.noShow')
          : t('calendar.status.scheduled');
  const statusColor = (s?: string) =>
    s === 'completed'
      ? 'bg-green-500'
      : s === 'cancelled'
        ? 'bg-red-500'
        : s === 'no_show'
          ? 'bg-slate-500'
          : 'bg-primary/100';

  const availabilityDate = useMemo(() => {
    const d = dayjs(formData.consultation_date);
    return d.isValid() ? d.format('YYYY-MM-DD') : '';
  }, [formData.consultation_date]);
  const {
    data: availability = [],
    isFetching: availabilityLoading,
    error: availabilityError,
  } = useAvailableSlotsQuery(
    availabilityDate,
    formData.veterinarian_id,
    formData.appointment_type_id,
    modalVisible && !!availabilityDate,
  );
  useEffect(() => {
    if (availabilityError)
      toast.error(getApiErrorMessage(availabilityError, t('calendar.appointmentDialog.loadSlotsError')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availabilityError]);

  const handleAdd = () => {
    const maxD = dayjs().add(30, 'day');
    let day = selectedDate;
    if (day.isAfter(maxD, 'day')) day = maxD;
    if (day.isBefore(dayjs(), 'day')) day = dayjs();
    setFormData({
      patient_id: '',
      consultation_date: day.format('YYYY-MM-DD'),
      veterinarian_id: '',
      slot_datetime: '',
      price: '',
      appointment_type_id: '',
      required_resources: [],
      observations: '',
    });
    setNewPatientMode(false);
    setNewTutorMode(false);
    setNewPet({
      name: '',
      species: '',
      breed: '',
      sex: '',
      age: '',
      weight: '',
    });
    setNewTutor({ name: '', phone: '', email: '', cpf: '', cep: '' });
    setNewTutorId('');
    setModalVisible(true);
  };

  // Entrada vinda do "+ Novo" (Command Palette / menu global) — abre o dialog de
  // criação já existente e limpa o parâmetro da URL logo em seguida.
  useEffect(() => {
    if (searchParams?.get('create') === '1') {
      handleAdd();
      router.replace(pathname ?? '/calendar', { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleCreatePatientAndSubmit = async () => {
    if (!newPet.name || !newPet.species || !newPet.breed || !newPet.sex || !newPet.age || !newPet.weight) {
      toast.error(t('calendar.appointmentDialog.fillPetFields'));
      return;
    }
    setCreatingPatient(true);
    try {
      let tutorId: string | null = null;
      if (newTutorMode) {
        if (!newTutor.name || !newTutor.phone || !newTutor.email || !newTutor.cpf || !newTutor.cep) {
          toast.error(t('calendar.appointmentDialog.fillTutorFields'));
          setCreatingPatient(false);
          return;
        }
        if (!telefoneValido(newTutor.phone)) {
          toast.error(t('telefone.invalido'));
          setCreatingPatient(false);
          return;
        }
        const createdTutor = await createTutor.mutateAsync({
          name: newTutor.name,
          phone: newTutor.phone,
          email: newTutor.email,
          cpf: newTutor.cpf,
          cep: newTutor.cep,
          address: '-',
        });
        tutorId = createdTutor.id;
      } else if (newTutorId) {
        tutorId = newTutorId;
      }
      const createdPatient = await createPatient.mutateAsync({
        name: newPet.name,
        species: newPet.species,
        breed: newPet.breed,
        sex: newPet.sex,
        age: Number(newPet.age),
        weight: Number(newPet.weight),
        tutor_id: tutorId,
        no_tutor_reason: !tutorId ? 'EMERGENCIA' : null,
      });
      const patientId = createdPatient.id;
      setNewPatientMode(false);
      setFormData((prev) => ({ ...prev, patient_id: patientId }));
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('calendar.appointmentDialog.createPetTutorError')));
    } finally {
      setCreatingPatient(false);
    }
  };

  const handleSubmit = async () => {
    if (!formData.patient_id || !formData.veterinarian_id || !formData.price) {
      toast.error(t('calendar.appointmentDialog.fillRequiredFields'));
      return;
    }
    const tp = appointmentTypes.find((t) => t.id === formData.appointment_type_id);
    const durationMinutes = tp?.duration_minutes ?? 30;
    // O dia escolhido no campo "Data" é sempre a fonte da verdade — o slot que
    // vem do backend (/consultations/available-slots) só empresta a hora:minuto.
    // Isso blinda contra qualquer diferença de fuso na resposta do backend que
    // fizesse o slot cair num dia diferente do selecionado na UI. Mantido de
    // propósito mesmo depois de corrigido no backend: como só lê hora:minuto
    // do slot (o dia do slot nunca é usado), não há conflito possível.
    const selectedDay = dayjs(formData.consultation_date).startOf('day');
    const startIso = formData.slot_datetime
      ? selectedDay
          .hour(dayjs(formData.slot_datetime).hour())
          .minute(dayjs(formData.slot_datetime).minute())
          .toISOString()
      : selectedDay.toISOString();
    if (dayjs(startIso).isAfter(dayjs().add(30, 'day').endOf('day'))) {
      toast.error(t('calendar.appointmentDialog.onlineBookingLimit'));
      return;
    }
    const endIso = dayjs(startIso).add(durationMinutes, 'minute').toISOString();
    try {
      await createConsultation.mutateAsync({
        patient_id: formData.patient_id,
        veterinarian_id: formData.veterinarian_id,
        consultation_date: startIso,
        start_time: startIso,
        end_time: endIso,
        price: parseFloat(formData.price),
        observations: formData.observations,
        required_resources: formData.required_resources.length ? formData.required_resources : undefined,
        appointment_type_id: formData.appointment_type_id || undefined,
        duration_minutes: tp?.duration_minutes,
        channel_origin: 'WEB',
      });
      setModalVisible(false);
    } catch (e: unknown) {
      toast.error(getApiErrorMessage(e, t('calendar.appointmentDialog.scheduleError')));
    }
  };

  const handleMarkCompleted = async () => {
    if (!selectedConsultation) return;
    try {
      await updateConsultation.mutateAsync({ id: selectedConsultation.id, payload: { status: 'completed' } });
      setDetailsVisible(false);
    } catch {
      toast.error(t('calendar.genericError'));
    }
  };
  const handleConfirmPayment = async () => {
    if (!selectedConsultation) return;
    try {
      await updateConsultation.mutateAsync({ id: selectedConsultation.id, payload: { paid: true } });
      setDetailsVisible(false);
    } catch {
      toast.error(t('calendar.genericError'));
    }
  };

  // Caminho A da unificação Agenda ↔ Prontuário: cria a ficha já linkada a
  // este agendamento (consultation_id) em vez de começar do zero.
  const handleStartAtendimento = async () => {
    if (!selectedConsultation?.patient?.id) return;
    try {
      const record = await createRecordFromConsultation.mutateAsync({
        patient_id: selectedConsultation.patient.id,
        consultation_id: selectedConsultation.id,
      });
      // `?patient=`: a ficha dispara as consultas do paciente junto com a dela,
      // sem esperar o `patient_id` voltar (medical-records/[id]).
      router.push(`/medical-records/${record.id}?patient=${record.patient_id}`);
    } catch (e: unknown) {
      toast.error(getApiErrorMessage(e, t('calendar.details.startAttendanceError')));
    }
  };

  const handleMarkNoShow = async () => {
    if (!selectedConsultation) return;
    try {
      await markNoShowConsultation.mutateAsync(selectedConsultation.id);
      toast.success(t('calendar.details.noShowSuccess'));
      setDetailsVisible(false);
    } catch (e: unknown) {
      toast.error(getApiErrorMessage(e, t('calendar.details.noShowError')));
    }
  };

  const handleCancelConsultation = async () => {
    if (!selectedConsultation) return;
    try {
      await cancelConsultation.mutateAsync(selectedConsultation.id);
      toast.success(t('calendar.details.cancelSuccess'));
      setDetailsVisible(false);
    } catch (e: unknown) {
      toast.error(getApiErrorMessage(e, t('calendar.details.cancelError')));
    }
  };

  const handleRescheduleSubmit = async () => {
    if (!selectedConsultation || !rescheduleDate) return;
    try {
      const s = new Date(rescheduleDate);
      const e = new Date(s.getTime() + 30 * 60_000);
      await rescheduleConsultation.mutateAsync({
        id: selectedConsultation.id,
        startTime: s.toISOString(),
        endTime: e.toISOString(),
      });
      setRescheduleVisible(false);
      setDetailsVisible(false);
    } catch {
      toast.error(t('calendar.reschedule.error'));
    }
  };

  const handleSummarize = async () => {
    if (!formData.observations?.trim()) return;
    try {
      const r = await summarizeMutation.mutateAsync(formData.observations);
      if (r?.summary) setFormData((p) => ({ ...p, observations: r.summary! }));
    } catch {
      /* silencioso, igual ao comportamento anterior */
    }
  };
  const handleStructure = async () => {
    if (!formData.observations?.trim()) return;
    try {
      const r = await structureMutation.mutateAsync(formData.observations);
      const s = [
        ...(r?.symptoms ?? []).map((x) => `${t('calendar.appointmentDialog.symptomPrefix')} ${x}`),
        ...(r?.possible_diagnosis ?? []).map((x) => `${t('calendar.appointmentDialog.diagnosisPrefix')} ${x}`),
      ].join('\n');
      if (s)
        setFormData((p) => ({
          ...p,
          observations: (p.observations + '\n' + s).trim(),
        }));
    } catch {
      /* silencioso, igual ao comportamento anterior */
    }
  };

  const navigate = (dir: -1 | 1) => {
    const unit = viewMode === 'day' ? 'day' : viewMode === 'week' ? 'week' : viewMode === 'year' ? 'year' : 'month';
    const next = dir === 1 ? currentMonth.add(1, unit) : currentMonth.subtract(1, unit);
    setCurrentMonth(next);
  };

  const headerLabel = useMemo(() => {
    if (viewMode === 'day') return currentMonth.format('DD [de] MMMM [de] YYYY');
    if (viewMode === 'week') {
      const s = currentMonth.startOf('week');
      const e = s.add(6, 'day');
      return `${s.format('DD/MM')} - ${e.format('DD/MM/YYYY')}`;
    }
    if (viewMode === 'year') return String(currentMonth.year());
    return `${MONTHS[currentMonth.month()]} ${currentMonth.year()}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, currentMonth, t]);

  const toggleResource = (id: string) =>
    setFormData((p) => ({
      ...p,
      required_resources: p.required_resources.includes(id)
        ? p.required_resources.filter((r) => r !== id)
        : [...p.required_resources, id],
    }));

  // ── Render helpers ──

  const renderDot = (c: Consultation) => (
    <li
      key={c.id}
      className="cursor-pointer"
      onClick={(e) => {
        e.stopPropagation();
        openDetails(c);
      }}
    >
      <div className="flex items-center gap-1">
        <span className={cn('inline-block w-2 h-2 rounded-full shrink-0', statusColor(c.status))} />
        <span className="text-xs truncate">
          {dayjs(c.consultation_date).format('HH:mm')} {c.patient?.name}
        </span>
      </div>
    </li>
  );

  const renderGoogleDot = (e: GoogleEvent) => (
    <li key={`g-${e.id}`}>
      <div className="flex items-center gap-1">
        <span
          className={cn('inline-block w-2 h-2 rounded-full shrink-0', e.isFromNixVet ? 'bg-blue-300' : 'bg-purple-500')}
        />
        <span className="text-xs truncate text-purple-700">
          {e.start ? dayjs(e.start).format('HH:mm') : ''} {e.title}
        </span>
      </div>
    </li>
  );

  // ── View: Day ──
  const renderDayView = () => {
    const day = currentMonth;
    const items = getListData(day);
    const gEvents = getGoogleByDay(day);
    return (
      <div className="h-full bg-white rounded-sm overflow-hidden">
        <div className="h-full divide-y overflow-y-auto border-border-strong">
          {HOURS.map((h) => {
            const hourItems = items.filter((c) => dayjs(c.consultation_date).hour() === h);
            const hourGoogle = gEvents.filter((e) => dayjs(e.start).hour() === h);
            return (
              <div key={h} className="flex min-h-13.5 border-border-strong">
                <div className="flex flex-col items-center justify-center py-0.5">
                  <div className="w-12 h-1/2 text-xs flex items-center justify-end pr-1 text-muted-foreground/60 shrink-0">
                    {String(h).padStart(2, '0')}:00
                  </div>
                  <div className="w-12 h-1/2 text-xs flex items-center justify-end pr-1 text-muted-foreground/60 shrink-0">
                    {String(h).padStart(2, '0')}:30
                  </div>
                </div>
                <div className="flex-1 border-l border-border-strong px-0.5 py-0.5 space-y-0.5">
                  {hourItems.map((c) => (
                    <div
                      key={c.id}
                      className={cn('text-xs px-2 py-1 rounded cursor-pointer', statusColor(c.status), 'text-white')}
                      onClick={() => openDetails(c)}
                    >
                      {t('calendar.dayView.appointmentTimeRange', {
                        patient: c.patient?.name,
                        vet: c.veterinarian?.name,
                        start: dayjs(c.consultation_date).format('HH:mm'),
                        end: dayjs(c.consultation_date).add(30, 'minute').format('HH:mm'),
                      })}
                    </div>
                  ))}
                  {hourGoogle.map((e) => (
                    <div key={`g-${e.id}`} className="text-xs px-2 py-1 rounded bg-purple-100 text-purple-800">
                      {dayjs(e.start).format('HH:mm')} - {e.title}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ── View: Week ──
  const renderWeekView = () => {
    const weekDays = buildWeekDays(currentMonth);
    return (
      <div className="h-full bg-white rounded-lg overflow-hidden">
        <div className="relative h-full">
          {/* Header e horas são itens de UM único grid (não grids separados por linha),
              assim as colunas ficam garantidamente alinhadas — inclusive no mobile. */}
          <div ref={scrollRef} className="h-full overflow-y-auto hide-scrollbar">
            <div className="grid grid-cols-[56px_repeat(7,1fr)]">
              <div className="sticky top-0 z-20 border-b border-border-strong bg-white" />
              {weekDays.map((d, i) => (
                <div
                  key={`hd-${i}`}
                  className={cn(
                    'sticky top-0 z-20 border-b border-l border-border-strong bg-white text-center px-1 py-2 text-sm font-medium cursor-pointer hover:bg-muted/50 transition',
                    d.isSame(dayjs(), 'day') && 'bg-primary/10',
                  )}
                  onClick={() => {
                    setSelectedDate(d);
                    setCurrentMonth(d);
                    setViewMode('day');
                  }}
                >
                  <div className="text-muted-foreground">{WEEKDAYS[d.day()]}</div>
                  <div
                    className={cn(
                      'w-7 h-7 rounded-full mx-auto flex items-center justify-center',
                      d.isSame(dayjs(), 'day') && 'bg-primary text-white',
                    )}
                  >
                    {d.date()}
                  </div>
                </div>
              ))}

              {HOURS.map((h) => (
                <React.Fragment key={h}>
                  <div className="min-h-10 w-14 flex flex-col border-b border-border-strong">
                    <div className="w-full flex items-center justify-end text-xs text-muted-foreground/60 text-right pr-1">
                      {String(h).padStart(2, '0')}:00
                    </div>
                    <div className="w-full flex items-center justify-end text-xs text-muted-foreground/60 text-right pr-1">
                      {String(h).padStart(2, '0')}:30
                    </div>
                  </div>
                  {weekDays.map((d, di) => {
                    const items = getListData(d).filter((c) => dayjs(c.consultation_date).hour() === h);
                    const gEv = getGoogleByDay(d).filter((e) => dayjs(e.start).hour() === h);
                    return (
                      <div
                        key={di}
                        className="min-h-10 min-w-0 border-b border-l px-1 py-0.5 space-y-0.5 border-border-strong"
                      >
                        {items.map((c) => (
                          <div
                            key={c.id}
                            className={cn(
                              'text-xs px-1 rounded cursor-pointer truncate',
                              statusColor(c.status),
                              'text-white',
                            )}
                            onClick={() => openDetails(c)}
                          >
                            {dayjs(c.consultation_date).format('HH:mm')} {c.patient?.name}
                          </div>
                        ))}
                        {gEv.map((e) => (
                          <div
                            key={`g-${e.id}`}
                            className="text-xs px-1 rounded bg-purple-100 text-purple-700 truncate"
                          >
                            {e.title}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>

          <div
            className={`absolute top-0 right-2 h-full z-30 transition-opacity duration-150 ${
              showThumb ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div
              ref={thumbRef}
              className="custom-scrollbar-thumb"
              style={{
                width: 8,
                right: 0,
                position: 'absolute',
                height: thumbHeight,
                top: thumbTop,
              }}
            />
          </div>
        </div>
      </div>
    );
  };

  // ── View: Month ──
  const calendarDays = buildCalendarDays(currentMonth);
  const renderMonthView = () => (
    <div className="h-full flex flex-col bg-white">
      <div className="shrink-0 grid grid-cols-7 mb-1">
        {WEEKDAYS.map((d) => (
          <div key={d} className="text-center text-xs font-medium text-muted-foreground py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-7 auto-rows-[minmax(5rem,1fr)] border-l border-t border-border-strong">
        {calendarDays.map((day, idx) => {
          const isCur = day.isSame(currentMonth, 'month');
          const isToday = day.isSame(dayjs(), 'day');
          const isSel = day.isSame(selectedDate, 'day');
          const items = isCur ? getListData(day) : [];
          const gEv = isCur ? getGoogleByDay(day) : [];
          return (
            <div
              key={idx}
              className={cn(
                'border-r border-b border-border-strong min-h-20 p-1 hover:bg-muted/50',
                !isCur && 'bg-muted/50',
                isSel && 'bg-primary/10',
              )}
              onClick={() => {
                setSelectedDate(day);
                if (!day.isSame(currentMonth, 'month')) setCurrentMonth(day);
              }}
            >
              <div
                title={t('calendar.monthView.viewDayTooltip')}
                className={cn(
                  'text-sm font-medium w-6 h-6 flex items-center justify-center rounded-full mb-1 cursor-pointer hover:ring-2 ring-primary/50 transition',
                  isToday && 'bg-primary text-white',
                  !isToday && !isCur && 'text-muted-foreground',
                  !isToday && isCur && 'text-foreground hover:bg-primary/10',
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isCur) return;
                  setSelectedDate(day);
                  setCurrentMonth(day);
                  setViewMode('day');
                }}
              >
                {day.date()}
              </div>
              <ul className="list-none p-0 m-0 space-y-0.5">
                {items.slice(0, 3).map(renderDot)}
                {items.length > 3 && (
                  <li
                    className="text-xs text-muted-foreground/60 cursor-pointer hover:text-primary"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedDate(day);
                      setCurrentMonth(day);
                      setViewMode('day');
                    }}
                  >
                    {t('calendar.monthView.moreCount', { count: items.length - 3 })}
                  </li>
                )}
                {gEv.slice(0, 2).map(renderGoogleDot)}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );

  // ── View: Year ──
  const renderYearView = () => (
    <div className="h-full overflow-y-auto">
      <div className="grid grid-cols-3 md:grid-cols-4 gap-4">
        {Array.from({ length: 12 }, (_, m) => {
          const month = currentMonth.startOf('year').add(m, 'month');
          const days = buildCalendarDays(month);
          const totalDoMes = days.reduce(
            (soma, day) => (day.isSame(month, 'month') ? soma + (totalPorDia.get(day.format('YYYY-MM-DD')) ?? 0) : soma),
            0,
          );
          return (
            <div
              key={m}
              className="bg-white rounded-lg shadow p-3 cursor-pointer hover:ring-2 ring-blue-300 transition"
              onClick={() => {
                setCurrentMonth(month);
                setViewMode('month');
              }}
            >
              <h3 className="text-sm font-semibold mb-2">{MONTHS_SHORT[m]}</h3>
              <div className="grid grid-cols-7 gap-0.5">
                {WEEKDAYS.map((d) => (
                  <div key={d} className="text-[8px] text-muted-foreground/60 text-center">
                    {d[0]}
                  </div>
                ))}
                {days.map((day, i) => {
                  const isCur = day.isSame(month, 'month');
                  const hasEvent = isCur && totalPorDia.has(day.format('YYYY-MM-DD'));
                  return (
                    <div
                      key={i}
                      className={cn(
                        'text-xs text-center rounded',
                        !isCur && 'text-slate-200',
                        hasEvent && 'bg-primary text-white font-bold',
                        day.isSame(dayjs(), 'day') && !hasEvent && 'ring-1 ring-blue-400',
                      )}
                    >
                      {day.date()}
                    </div>
                  );
                })}
              </div>
              {totalDoMes > 0 && (
                <div className="text-xs text-primary mt-1">
                  {t('calendar.yearView.consultationsCount', { count: totalDoMes })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          {t('calendar.title')}
          {googleConnected && (
            <span className="text-sm font-normal text-primary bg-primary/10 px-2 py-0.5 rounded-full">
              Google Calendar
            </span>
          )}
        </h1>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          {/* Mobile: dropdown de visualização (80%) + Hoje (20%) */}
          <div className="flex w-full items-center gap-2 sm:hidden">
            <div className="min-w-0 flex-[4]">
              <Select value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="day">{t('calendar.viewModes.day')}</SelectItem>
                  <SelectItem value="week">{t('calendar.viewModes.week')}</SelectItem>
                  <SelectItem value="month">{t('calendar.viewModes.month')}</SelectItem>
                  <SelectItem value="year">{t('calendar.viewModes.year')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={() => {
                setCurrentMonth(dayjs());
                setSelectedDate(dayjs());
              }}
              variant="outline"
              size="sm"
              className="flex-1"
            >
              {t('calendar.today')}
            </Button>
          </div>

          {/* Desktop: tabs em pílula + Hoje */}
          <div className="hidden items-center gap-2 sm:flex">
            <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
              <TabsList>
                <TabsTrigger value="day">{t('calendar.viewModes.day')}</TabsTrigger>
                <TabsTrigger value="week">{t('calendar.viewModes.week')}</TabsTrigger>
                <TabsTrigger value="month">{t('calendar.viewModes.month')}</TabsTrigger>
                <TabsTrigger value="year">{t('calendar.viewModes.year')}</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button
              onClick={() => {
                setCurrentMonth(dayjs());
                setSelectedDate(dayjs());
              }}
              variant="outline"
              size="sm"
            >
              {t('calendar.today')}
            </Button>
          </div>

          <Button onClick={handleAdd} className="w-full bg-primary hover:bg-primary/80 sm:w-auto">
            + {t('calendar.scheduleConsultation')}
          </Button>
        </div>
      </div>

      {awaitingFollowupsCount > 0 && (
        <Link
          href="/followups"
          className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 transition-colors hover:bg-amber-100"
        >
          <span className="flex items-center gap-2">
            <CalendarClock className="size-4 shrink-0" />
            {t('calendar.followupsAwaiting', { count: awaitingFollowupsCount })}
          </span>
          <ChevronRight className="size-4 shrink-0" />
        </Link>
      )}

      {googleConnected && (
        <div className="space-y-2 mb-3">
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-green-500" /> NixVet
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-purple-500" /> Google Calendar
            </span>
          </div>
          {googleDiag?.tokenStatus === 'expired' && (
            <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> {t('calendar.google.tokenExpired')}
            </div>
          )}
          {googleEvents.length === 0 && googleDiag?.tokenStatus === 'valid' && (
            <div className="text-xs text-primary bg-primary/10 border border-primary/20 rounded px-3 py-2">
              {t('calendar.google.noEventsThisMonth')} {t('calendar.google.calendarLabel')}:{' '}
              {String(googleDiag?.calendarId || 'primary')}
            </div>
          )}
        </div>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-center gap-4 mb-4">
        <Button variant="ghost" size="icon" aria-label={t('a11y.previous')} onClick={() => navigate(-1)}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="min-w-[200px] rounded-md px-2 py-1 text-center text-lg font-semibold transition-colors hover:bg-muted/50 hover:text-primary"
            >
              {headerLabel}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="center">
            <Calendar
              mode="single"
              selected={currentMonth.toDate()}
              onSelect={(date) => {
                if (!date) return;
                const d = dayjs(date);
                setSelectedDate(d);
                setCurrentMonth(d);
                setDatePickerOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
        <Button variant="ghost" size="icon" aria-label={t('a11y.next')} onClick={() => navigate(1)}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {/* A grade vazia por falha parecia "dia sem agendamento" — na recepção,
          isso é marcar horário em cima de outro. */}
      {consultationsError && (
        <EstadoErro
          className="mb-3 py-4"
          error={consultationsErrorObj}
          mensagem={t('errors.loadAgenda')}
          onRetry={() => void refetchConsultations()}
        />
      )}
      {consultationsLoading && (
        <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground" aria-live="polite">
          <Loader2 className="size-3 animate-spin" aria-hidden />
          {t('calendar.loading')}
        </div>
      )}

      {/* Calendar views */}
      <div
        ref={viewsWrapperRef}
        className="overflow-hidden"
        style={availableViewHeight != null ? { height: availableViewHeight } : undefined}
      >
        {viewMode === 'day' && renderDayView()}
        {viewMode === 'week' && renderWeekView()}
        {viewMode === 'month' && renderMonthView()}
        {viewMode === 'year' && renderYearView()}
      </div>

      {/* Modal: Agendar */}
      <DashboardCreateFormDialog
        open={modalVisible}
        onOpenChange={setModalVisible}
        title={t('calendar.scheduleConsultation')}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setModalVisible(false)}>
              {t('calendar.cancel')}
            </Button>
            <Button onClick={handleSubmit} className="bg-primary" disabled={newPatientMode}>
              {t('calendar.appointmentDialog.submitButton')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 md:space-y-6">
          {/* ── Paciente ── */}
          <div className="w-full">
            {!newPatientMode ? (
              <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2 min-w-0 w-full">
                  <Label>{t('calendar.appointmentDialog.tutorLabel')}</Label>
                  <Select
                    value={patientFilterTutorId || '_all'}
                    onValueChange={(v) => {
                      const id = v === '_all' ? '' : v;
                      setPatientFilterTutorId(id);
                      setFormData((p) => ({ ...p, patient_id: '' }));
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder={t('calendar.appointmentDialog.allTutorsPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_all">{t('calendar.appointmentDialog.allOption')}</SelectItem>
                      {tutors.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 min-w-0 w-full">
                  <Label>{t('calendar.appointmentDialog.patientLabel')}</Label>
                  {/* Paciente criado em "cadastrar novo pet" volta só com o id (pode ser de outro
                     tutor que não o do filtro); o `PacienteBusca` busca o rótulo pelo id. */}
                  <PacienteBusca
                    value={formData.patient_id}
                    onChange={(v) => setFormData((p) => ({ ...p, patient_id: v }))}
                    placeholder={t('calendar.selectPlaceholder')}
                    tutorId={patientFilterTutorId || undefined}
                  />
                  <button
                    type="button"
                    className="text-xs text-primary underline flex items-center gap-1 mt-1"
                    onClick={() => setNewPatientMode(true)}
                  >
                    <PawPrint className="w-3 h-3" /> {t('calendar.appointmentDialog.registerNewPet')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 md:space-y-6">
                <div className="space-y-2">
                  <Label>{t('calendar.appointmentDialog.tutorLabel')}</Label>
                  <Select
                    value={patientFilterTutorId || '_all'}
                    onValueChange={(v) => {
                      const id = v === '_all' ? '' : v;
                      setPatientFilterTutorId(id);
                      setFormData((p) => ({ ...p, patient_id: '' }));
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t('calendar.appointmentDialog.allTutorsPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_all">{t('calendar.appointmentDialog.allOption')}</SelectItem>
                      {tutors.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="border border-primary/30 rounded-lg p-3 bg-primary/5 space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-primary flex items-center gap-1.5">
                      <PawPrint className="w-4 h-4" /> {t('calendar.appointmentDialog.newPetSection')}
                    </p>
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => setNewPatientMode(false)}
                    >
                      {t('calendar.cancel')}
                    </button>
                  </div>

                  {/* Pet fields */}
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-[3fr_1.25fr_1.25fr]">
                      <div className="space-y-1 min-w-0">
                        <Label className="text-xs">{t('calendar.appointmentDialog.nameLabel')}</Label>
                        <Input
                          className="h-8 text-sm"
                          value={newPet.name}
                          onChange={(e) => setNewPet((p) => ({ ...p, name: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <Label className="text-xs">{t('calendar.appointmentDialog.speciesLabel')}</Label>
                        <Select value={newPet.species} onValueChange={(v) => setNewPet((p) => ({ ...p, species: v }))}>
                          <SelectTrigger className="h-8 w-full text-sm">
                            <SelectValue placeholder={t('calendar.selectPlaceholder')} />
                          </SelectTrigger>
                          <SelectContent>
                            {SPECIES_OPTIONS.map((s) => (
                              <SelectItem key={s.value} value={s.value}>
                                {t(`calendar.appointmentDialog.species.${s.key}`)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1 min-w-0">
                        <Label className="text-xs">{t('calendar.appointmentDialog.sexLabel')}</Label>
                        <Select value={newPet.sex} onValueChange={(v) => setNewPet((p) => ({ ...p, sex: v }))}>
                          <SelectTrigger className="h-8 w-full text-sm">
                            <SelectValue placeholder={t('calendar.selectPlaceholder')} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Macho">{t('calendar.appointmentDialog.sex.male')}</SelectItem>
                            <SelectItem value="Fêmea">{t('calendar.appointmentDialog.sex.female')}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-[3fr_1.25fr_1.25fr]">
                      <div className="space-y-1 min-w-0">
                        <Label className="text-xs">{t('calendar.appointmentDialog.breedLabel')}</Label>
                        <Input
                          className="h-8 text-sm"
                          value={newPet.breed}
                          onChange={(e) => setNewPet((p) => ({ ...p, breed: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <Label className="text-xs">{t('calendar.appointmentDialog.weightLabel')}</Label>
                        <Input
                          className="h-8 text-sm"
                          type="number"
                          step="0.1"
                          min={0}
                          value={newPet.weight}
                          onChange={(e) => setNewPet((p) => ({ ...p, weight: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <Label className="text-xs">{t('calendar.appointmentDialog.ageLabel')}</Label>
                        <Input
                          className="h-8 text-sm"
                          type="number"
                          min={0}
                          value={newPet.age}
                          onChange={(e) => setNewPet((p) => ({ ...p, age: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Tutor section */}
                  <div className="border-t pt-4 space-y-4">
                    <p className="text-xs font-medium text-muted-foreground">{t('calendar.appointmentDialog.tutorLabel')}</p>
                    <div className="flex gap-3 text-xs">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={!newTutorMode}
                          onChange={() => setNewTutorMode(false)}
                          className="accent-primary"
                        />
                        {t('calendar.appointmentDialog.linkExistingTutor')}
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={newTutorMode}
                          onChange={() => setNewTutorMode(true)}
                          className="accent-primary"
                        />
                        {t('calendar.appointmentDialog.registerNewTutor')}
                      </label>
                    </div>

                    {!newTutorMode ? (
                      <Select value={newTutorId} onValueChange={setNewTutorId}>
                        <SelectTrigger className="w-full h-8 text-sm">
                          <SelectValue placeholder={t('calendar.appointmentDialog.selectTutorOptional')} />
                        </SelectTrigger>
                        <SelectContent>
                          {tutors.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <>
                        <div className="space-y-4">
                          <div className="space-y-1">
                            <Label className="text-xs">{t('calendar.appointmentDialog.nameLabel')}</Label>
                            <Input
                              className="h-8 text-sm"
                              value={newTutor.name}
                              onChange={(e) =>
                                setNewTutor((p) => ({
                                  ...p,
                                  name: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">{t('calendar.appointmentDialog.emailLabel')}</Label>
                            <Input
                              className="h-8 text-sm"
                              type="email"
                              value={newTutor.email}
                              onChange={(e) =>
                                setNewTutor((p) => ({
                                  ...p,
                                  email: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <div className="grid grid-cols-1 gap-2 md:grid-cols-[1.7fr_1.7fr_1.3fr]">
                            <div className="space-y-1 min-w-0">
                              <Label className="text-xs">{t('calendar.appointmentDialog.phoneLabel')}</Label>
                              <TelefoneInput
                                className="h-8 text-sm"
                                value={newTutor.phone}
                                onValueChange={(phone) => setNewTutor((p) => ({ ...p, phone }))}
                              />
                            </div>
                            <div className="space-y-1 min-w-0">
                              <Label className="text-xs">{t('calendar.appointmentDialog.cpfLabel')}</Label>
                              <Input
                                className="h-8 text-sm"
                                placeholder="000.000.000-00"
                                value={newTutor.cpf}
                                onChange={(e) =>
                                  setNewTutor((p) => ({
                                    ...p,
                                    cpf: e.target.value,
                                  }))
                                }
                              />
                            </div>
                            <div className="space-y-1 min-w-0">
                              <Label className="text-xs">{t('calendar.appointmentDialog.cepLabel')}</Label>
                              <Input
                                className="h-8 text-sm"
                                placeholder="00000-000"
                                value={newTutor.cep}
                                onChange={(e) =>
                                  setNewTutor((p) => ({
                                    ...p,
                                    cep: e.target.value,
                                  }))
                                }
                              />
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    className="w-full bg-primary"
                    disabled={creatingPatient}
                    onClick={handleCreatePatientAndSubmit}
                  >
                    {creatingPatient ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" /> {t('calendar.appointmentDialog.registering')}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 mr-2" /> {t('calendar.appointmentDialog.savePetContinue')}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[1.7fr_3.3fr]">
            <div className="w-full space-y-2 min-w-0">
              <Label>{t('calendar.appointmentDialog.dateLabel')}</Label>
              <Input
                className="w-full"
                type="date"
                min={dayjs().format('YYYY-MM-DD')}
                max={dayjs().add(30, 'day').format('YYYY-MM-DD')}
                value={formData.consultation_date}
                onChange={(e) =>
                  setFormData((p) => ({
                    ...p,
                    consultation_date: e.target.value,
                    slot_datetime: '',
                  }))
                }
              />
            </div>
            <div className="w-full space-y-2 min-w-0">
              <Label>{t('calendar.appointmentDialog.vetLabel')}</Label>
              <Select
                value={formData.veterinarian_id}
                onValueChange={(v) =>
                  setFormData((p) => ({
                    ...p,
                    veterinarian_id: v,
                    slot_datetime: '',
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t('calendar.selectPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {veterinarians.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t('calendar.appointmentDialog.onlineBookingNote')}</p>
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[3.3fr_1.7fr]">
            <div className="w-full space-y-2 min-w-0">
              <Label>{t('calendar.appointmentDialog.procedureTypeLabel')}</Label>
              <Select
                value={formData.appointment_type_id || '_none'}
                onValueChange={(v) =>
                  setFormData((p) => ({
                    ...p,
                    appointment_type_id: v === '_none' ? '' : v,
                    slot_datetime: '',
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t('calendar.appointmentDialog.noneOption')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">{t('calendar.appointmentDialog.noneOption')}</SelectItem>
                  {appointmentTypes.map((tp) => (
                    <SelectItem key={tp.id} value={tp.id}>
                      {tp.name} — {formatDuration(tp.duration_minutes)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{t('calendar.appointmentDialog.procedureTypeHint')}</p>
            </div>
            <div className="w-full min-w-0">
              <SlotSelect
                veterinarianId={formData.veterinarian_id}
                availability={availability}
                availabilityLoading={availabilityLoading}
                value={formData.slot_datetime}
                onChange={(v) => setFormData((p) => ({ ...p, slot_datetime: v }))}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>{t('calendar.appointmentDialog.observationsLabel')}</Label>
            <Textarea
              rows={3}
              value={formData.observations}
              onChange={(e) => setFormData((p) => ({ ...p, observations: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label>{t('calendar.appointmentDialog.priceLabel', { symbol: currencySymbol })}</Label>
            <CurrencyInput
              value={formData.price}
              onValueChange={(v) => setFormData((p) => ({ ...p, price: v }))}
            />
          </div>
          {resources.length > 0 && (
            <div className="space-y-2">
              <Label>{t('calendar.appointmentDialog.resourcesLabel')}</Label>
              <div className="flex flex-wrap gap-2 p-2 border rounded min-h-10">
                {resources.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleResource(r.id)}
                    className={cn(
                      'text-xs px-2 py-1 rounded-full border',
                      formData.required_resources.includes(r.id)
                        ? 'bg-primary text-white border-blue-600'
                        : 'bg-white text-foreground border-border',
                    )}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0"
              onClick={handleSummarize}
              disabled={summarizeLoading}
            >
              {summarizeLoading && <Loader2 className="h-3 w-3 animate-spin" />}
              {t('calendar.appointmentDialog.summarizeButton')}
            </Button>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0"
              onClick={handleStructure}
              disabled={structureLoading}
            >
              {structureLoading && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
              {t('calendar.appointmentDialog.structureButton')}
            </Button>
          </div>
        </div>
      </DashboardCreateFormDialog>

      {/* Sheet: Detalhes estilo Google Calendar */}
      <Sheet
        open={detailsVisible}
        onOpenChange={(o) => {
          if (!o) {
            setDetailsVisible(false);
            setSelectedConsultation(null);
          }
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto p-0">
          {/* Color header bar */}
          <div className={cn('h-2 w-full shrink-0', statusColor(selectedConsultation?.status))} />
          <div className="px-6 pt-4 pb-2">
            <SheetHeader className="mb-0">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <SheetTitle className="text-xl font-heading leading-tight">
                    {selectedConsultation?.patient?.name || t('calendar.details.fallbackTitle')}
                  </SheetTitle>
                  {(selectedConsultation?.patient?.species || selectedConsultation?.patient?.breed) && (
                    <p className="text-sm text-muted-foreground mt-0.5">
                      {selectedConsultation?.patient?.species}
                      {selectedConsultation?.patient?.breed ? ` · ${selectedConsultation?.patient?.breed}` : ''}
                    </p>
                  )}
                </div>
                <div className="flex gap-1 shrink-0">
                  <Badge className={cn(statusColor(selectedConsultation?.status), 'text-white text-xs')}>
                    {formatStatus(selectedConsultation?.status)}
                  </Badge>
                  <Badge
                    className={
                      selectedConsultation?.paid
                        ? 'bg-green-500 text-white text-xs'
                        : 'bg-orange-400 text-white text-xs'
                    }
                  >
                    {selectedConsultation?.paid ? t('calendar.status.paid') : t('calendar.status.pending')}
                  </Badge>
                </div>
              </div>
            </SheetHeader>
          </div>

          {detailsLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground/60" />
            </div>
          ) : (
            selectedConsultation && (
              <div className="px-6 pb-6 space-y-4">
                {/* Date & time */}
                <div className="flex items-start gap-3 py-2 border-b">
                  <Clock className="w-4 h-4 text-muted-foreground/60 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium">
                      {formatConsultationWeekdayDate(
                        selectedConsultation.start_time || selectedConsultation.consultation_date,
                      )}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {selectedConsultation.end_time
                        ? formatTimeRangeBr(
                            selectedConsultation.start_time || selectedConsultation.consultation_date,
                            selectedConsultation.end_time,
                          )
                        : formatTimeBr(selectedConsultation.start_time || selectedConsultation.consultation_date)}
                    </p>
                  </div>
                </div>

                {/* Vet */}
                <div className="flex items-center gap-3">
                  <Stethoscope className="w-4 h-4 text-muted-foreground/60 shrink-0" />
                  <div>
                    <p className="text-xs text-muted-foreground">{t('calendar.details.vetLabel')}</p>
                    <p className="text-sm font-medium">{selectedConsultation.veterinarian?.name || '—'}</p>
                  </div>
                </div>

                {/* Patient full info */}
                <div className="flex items-center gap-3">
                  <User2 className="w-4 h-4 text-muted-foreground/60 shrink-0" />
                  <div>
                    <p className="text-xs text-muted-foreground">{t('calendar.details.patientLabel')}</p>
                    <p className="text-sm font-medium">{selectedConsultation.patient?.name}</p>
                  </div>
                </div>

                {/* Appointment type */}
                {selectedConsultation.appointment_type && (
                  <div className="flex items-center gap-3">
                    <CalendarRange className="w-4 h-4 text-muted-foreground/60 shrink-0" />
                    <div>
                      <p className="text-xs text-muted-foreground">{t('calendar.details.procedureLabel')}</p>
                      <p className="text-sm font-medium">
                        {selectedConsultation.appointment_type.name}{' '}
                        <span className="text-muted-foreground font-normal">
                          · {formatDuration(selectedConsultation.appointment_type.duration_minutes)}
                        </span>
                      </p>
                    </div>
                  </div>
                )}

                {/* Price */}
                {selectedConsultation.price != null && (
                  <div className="flex items-center gap-3">
                    <DollarSign className="w-4 h-4 text-muted-foreground/60 shrink-0" />
                    <div>
                      <p className="text-xs text-muted-foreground">{t('calendar.details.priceLabel')}</p>
                      <p className="text-sm font-medium">{fmt(selectedConsultation.price)}</p>
                    </div>
                  </div>
                )}

                {/* Observations */}
                {selectedConsultation.observations && (
                  <div className="flex items-start gap-3">
                    <FileText className="w-4 h-4 text-muted-foreground/60 mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <p className="text-xs text-muted-foreground mb-1">{t('calendar.details.observationsLabel')}</p>
                      <p className="text-sm bg-muted/50 rounded-md p-3 whitespace-pre-wrap">
                        {selectedConsultation.observations}
                      </p>
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="pt-2 border-t flex flex-wrap gap-2">
                  {selectedConsultation?.patient?.id && podeIniciarAtendimento && (
                    <Button
                      size="sm"
                      className="gap-1.5 bg-primary"
                      disabled={
                        ['cancelled', 'no_show'].includes(selectedConsultation?.status ?? '') ||
                        startingAtendimento
                      }
                      onClick={handleStartAtendimento}
                    >
                      {startingAtendimento ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Stethoscope className="w-3.5 h-3.5" />
                      )}{' '}
                      {t('calendar.details.startAttendance')}
                    </Button>
                  )}
                  {selectedConsultation?.patient?.id && podeVerProntuarios && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() =>
                        router.push(`/medical-records?patient_id=${selectedConsultation!.patient!.id}`)
                      }
                    >
                      <FileText className="w-3.5 h-3.5" /> {t('calendar.details.medicalRecord')}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    disabled={['cancelled', 'no_show'].includes(selectedConsultation?.status ?? '')}
                    onClick={() => {
                      setRescheduleDate(
                        selectedConsultation
                          ? dayjs(selectedConsultation.start_time || selectedConsultation.consultation_date).format(
                              'YYYY-MM-DDTHH:mm',
                            )
                          : '',
                      );
                      setRescheduleVisible(true);
                    }}
                  >
                    <CalendarRange className="w-3.5 h-3.5" /> {t('calendar.details.reschedule')}
                  </Button>
                  <Button
                    size="sm"
                    className="gap-1.5 bg-primary"
                    disabled={['completed', 'cancelled', 'no_show'].includes(selectedConsultation?.status ?? '') || updating}
                    onClick={handleMarkCompleted}
                  >
                    {updating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}{' '}
                    {t('calendar.status.completed')}
                  </Button>
                  <Button
                    size="sm"
                    className="gap-1.5 bg-green-600"
                    disabled={!!selectedConsultation?.paid || updating}
                    onClick={handleConfirmPayment}
                  >
                    {updating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CreditCard className="w-3.5 h-3.5" />
                    )}{' '}
                    {t('calendar.details.confirmPayment')}
                  </Button>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-amber-700 hover:text-amber-800"
                        disabled={
                          ['completed', 'cancelled', 'no_show'].includes(selectedConsultation?.status ?? '') ||
                          markingNoShow
                        }
                      >
                        {markingNoShow ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <UserX className="w-3.5 h-3.5" />
                        )}{' '}
                        {t('calendar.details.markNoShowButton')}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t('calendar.details.noShowConfirmTitle')}</AlertDialogTitle>
                        <AlertDialogDescription>{t('calendar.details.noShowConfirmDescription')}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t('calendar.back')}</AlertDialogCancel>
                        <AlertDialogAction onClick={handleMarkNoShow}>{t('calendar.confirm')}</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-destructive hover:text-destructive"
                        disabled={
                          ['cancelled', 'no_show'].includes(selectedConsultation?.status ?? '') || cancelling
                        }
                      >
                        {cancelling ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Ban className="w-3.5 h-3.5" />
                        )}{' '}
                        {t('calendar.cancel')}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t('calendar.details.cancelConfirmTitle')}</AlertDialogTitle>
                        <AlertDialogDescription>{t('calendar.details.cancelConfirmDescription')}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t('calendar.back')}</AlertDialogCancel>
                        <AlertDialogAction onClick={handleCancelConsultation}>{t('calendar.confirm')}</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            )
          )}
        </SheetContent>
      </Sheet>

      {/* Modal: Reagendar */}
      <Dialog open={rescheduleVisible} onOpenChange={setRescheduleVisible}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('calendar.details.reschedule')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-1 py-2">
            <Label>{t('calendar.reschedule.newDateTimeLabel')}</Label>
            <Input type="datetime-local" value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRescheduleVisible(false)}>
              {t('calendar.cancel')}
            </Button>
            <Button onClick={handleRescheduleSubmit} disabled={rescheduleLoading} className="bg-primary">
              {rescheduleLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {t('calendar.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function CalendarPage() {
  const { t } = useTranslation('common');
  return (
    <Suspense fallback={<div className="p-6">{t('calendar.loading')}</div>}>
      <CalendarContent />
    </Suspense>
  );
}
