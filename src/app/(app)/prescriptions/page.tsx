'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import nextDynamic from 'next/dynamic';
import { useTranslation } from 'react-i18next';
import type { StoredUser } from '@/app/types/exam-request';
import { Button } from '@/components/ui/button';
import { DashboardCreateFormDialog } from '@/components/dashboard-create-form-dialog';
import { EstadoErro } from '@/components/estado-erro';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { useForm, Controller, useFieldArray } from 'react-hook-form';
import {
  Plus,
  Loader2,
  X,
  Info,
  Search,
  FileText,
  Mail,
  FlaskConical,
  Eye,
  ShieldCheck,
  ShieldX,
  Copy,
  Download,
} from 'lucide-react';
// Só aparece dentro do diálogo de assinatura, que a maioria das sessões nunca
// abre — não precisa viajar no bundle da listagem.
const QRCode = nextDynamic(() => import('react-qr-code'), { ssr: false });
import { API_PAGE_SIZE } from '@/lib/pagination';
import { ListPagination } from '@/components/list-pagination';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import type {
  CreatePrescriptionPayload,
  PrescriptionLegalModel,
  Prescription,
  SignPrescriptionPayload,
} from '@/app/types/prescription';
import type { BularioItem } from '@/app/types/bulario';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import {
  fetchPrescriptionPdf,
  fetchPrescriptionSignatureStatus,
  fetchSignedPrescriptionPdf,
  useCreatePrescriptionMutation,
  usePatientConsultationsQuery,
  usePrescriptionsQuery,
  useRevokeSignatureMutation,
  useSendPrescriptionEmailMutation,
  useAutorizarIcpMutation,
  useEncerrarSessaoIcpMutation,
  useIcpStatusQuery,
  useSignPrescriptionMutation,
  useSignatureStatusQuery,
} from '@/hooks/apiHooks/usePrescriptions';
import { ErroIcpBox } from '@/components/prescriptions/erro-icp';
import { MetodoAssinaturaSelector, type MetodoAssinatura } from '@/components/prescriptions/metodo-assinatura';
import { erroIcpDe, guardarPendente, type ErroIcp } from '@/lib/assinatura-icp';
import { useProfileQuery } from '@/hooks/apiHooks/useUsers';
import { useBularioItemQuery, useBularioSearchMutation } from '@/hooks/apiHooks/useBulario';
import { useSurgicalProceduresListQuery } from '@/hooks/apiHooks/useSurgicalProcedures';
import { PacienteBusca } from '@/components/paciente-busca';
import { fetchPublicBranding } from '@/lib/branding';
import type { PatientRow } from '@/app/types/patient';

const LEGAL_MODEL_OPTIONS: {
  value: PrescriptionLegalModel;
}[] = [
  { value: 'SIMPLE' },
  { value: 'SPECIAL_CONTROL' },
  { value: 'VET_NOTIFICATION' },
];

/**
 * A resposta de sign/status não devolve `prescription_type` — só `is_controlled` + `serial_number`.
 * Como só VET_NOTIFICATION gera numeração, infere-se o modelo a partir desses dois campos.
 */
function inferLegalModel(sig: { is_controlled?: boolean; serial_number?: string | null } | undefined | null): PrescriptionLegalModel | null {
  if (!sig) return null;
  if (!sig.is_controlled) return 'SIMPLE';
  return sig.serial_number ? 'VET_NOTIFICATION' : 'SPECIAL_CONTROL';
}

const FORM_ADMIN_OPTIONS = [
  { value: 'oral' },
  { value: 'topica' },
  { value: 'colirio' },
  { value: 'spray' },
  { value: 'injetavel' },
  { value: 'outro' },
];
const USE_TYPE_OPTIONS = [{ value: 'veterinario' }, { value: 'humano' }];
const FREQUENCY_UNIT_OPTIONS = [{ value: 'minutos' }, { value: 'horas' }, { value: 'dias' }];
const DURATION_UNIT_OPTIONS = [{ value: 'dias' }, { value: 'semanas' }, { value: 'meses' }];

const COMMON_VACCINES = [
  {
    group: 'Caninos',
    groupKey: 'canine',
    items: ['V8', 'V10', 'Antirrábica', 'Gripe Canina (Bordetella)', 'Giardíase', 'Leishmaniose (Leishmania)'],
  },
  {
    group: 'Felinos',
    groupKey: 'feline',
    items: ['Tríplice Felina (HVC, HCC, Panleucopenia)', 'Quádrupla Felina', 'Antirrábica (felino)', 'FIV/FeLV'],
  },
  {
    group: 'Equinos',
    groupKey: 'equine',
    items: ['Tétano', 'Influenza Equina', 'Herpesvírus Equino'],
  },
  { group: 'Outros', groupKey: 'other', items: ['Raiva (Outros)', 'Leptospirose'] },
];

type MedicationField = {
  name: string;
  bulario_item_id?: string;
  via?: string;
  concentration?: string;
  use_type?: string;
  form_of_administration?: string;
  dosage?: string;
  frequency_value?: string;
  frequency_unit?: string;
  duration_value?: string;
  duration_unit?: string;
  continuous_use?: boolean;
  usage_description?: string;
  observations?: string;
};

type Translate = (key: string, options?: Record<string, unknown>) => string;

type PdfAction = 'view' | 'download';

/**
 * Monta a parte "a cada X horas, por Y dias" da posologia a partir dos campos
 * do medicamento. Extraído pra função pura porque é usado em dois lugares:
 * na linha de conferência dentro de cada card de medicamento, e no preview
 * de documento inteiro — sem isso, os dois lugares divergiam com o tempo.
 */
function buildDosageParts(
  med: Pick<
    MedicationField,
    'dosage' | 'frequency_value' | 'frequency_unit' | 'duration_value' | 'duration_unit' | 'continuous_use' | 'form_of_administration'
  >,
  t: Translate,
): { dose: string; rest: string } | null {
  const { dosage, frequency_value, frequency_unit, duration_value, duration_unit, continuous_use, form_of_administration } = med;
  if (!dosage && !frequency_value) return null;
  const parts: string[] = [];
  if (form_of_administration) {
    parts.push(
      t('prescriptions.form.summaryRoutePrefix', {
        route: t(`prescriptions.form.administrationOptions.${form_of_administration}`).toLowerCase(),
      }),
    );
  }
  if (frequency_value && frequency_unit) {
    parts.push(`${t('prescriptions.form.everyConnectorWord')} ${frequency_value} ${t(`prescriptions.form.frequencyUnits.${frequency_unit}`)}`);
  }
  if (continuous_use) {
    parts.push(t('prescriptions.form.summaryContinuousUse'));
  } else if (duration_value && duration_unit) {
    parts.push(`${t('prescriptions.form.forConnectorWord')} ${duration_value} ${t(`prescriptions.form.durationUnits.${duration_unit}`)}`);
  }
  return { dose: dosage ?? '', rest: parts.join(', ') };
}

type FormValues = {
  patient_id: string;
  consultation_id?: string;
  prescription_date?: string;
  prescription_type: string;
  medications: MedicationField[];
  observations?: string;
};

interface PrescriptionPreviewProps {
  clinicName: string;
  vetName?: string;
  vetCrmv?: string;
  prescriptionType: 'receita' | 'solicitacao_cirurgia' | 'vacinas';
  prescriptionDate?: string;
  patient?: PatientRow;
  medications: MedicationField[];
  vaccines: string[];
  procedureNames: string[];
  recommendations?: string;
}

/**
 * Fac-símile do documento (não o PDF real — aquele nasce no backend, com
 * numeração/QR/assinatura que só existem depois de assinado). Serve pra
 * conferir o CONTEÚDO antes de salvar: cabeçalho, paciente/tutor e a lista
 * de medicamentos/vacinas/procedimentos com a mesma frase de posologia do
 * formulário. Atualiza a cada tecla via os `watch()` do form pai.
 */
function PrescriptionPreview({
  clinicName,
  vetName,
  vetCrmv,
  prescriptionType,
  prescriptionDate,
  patient,
  medications,
  vaccines,
  procedureNames,
  recommendations,
}: PrescriptionPreviewProps) {
  const { t } = useTranslation();

  const initials = (clinicName || 'NV').trim().slice(0, 2).toUpperCase();
  const formattedDate = dayjs(prescriptionDate || undefined).format('DD/MM/YYYY');

  const documentTitle =
    prescriptionType === 'vacinas'
      ? t('prescriptions.preview.titleVacinas')
      : prescriptionType === 'solicitacao_cirurgia'
        ? t('prescriptions.preview.titleCirurgia')
        : t('prescriptions.preview.titleReceita');

  const patientDetails = patient
    ? [
        patient.species,
        patient.breed,
        patient.sex,
        patient.age != null ? `${patient.age} ${t('prescriptions.preview.yearsAbbrev')}` : null,
        patient.weight != null ? `${Number(patient.weight).toFixed(2)} kg` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const rxHeader =
    prescriptionType === 'vacinas'
      ? t('prescriptions.preview.vaccinesLabel')
      : prescriptionType === 'solicitacao_cirurgia'
        ? t('prescriptions.preview.proceduresLabel')
        : t('prescriptions.preview.rxLabel');

  const NumberBadge = ({ n }: { n: number }) => (
    <span className="flex size-6 shrink-0 items-center justify-center rounded bg-primary/15 text-xs font-bold text-primary">
      {n}
    </span>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col">
      {/* flex-1 + flex-col: o "papel" estica até o fim do painel mesmo com
          pouco conteúdo (1 medicamento), em vez de parar curto e sobrar
          cinza embaixo — fica com cara de folha de verdade, não de card
          solto. flex-col também deixa o rodapé (vias/QR/assinatura) grudado
          na base via mt-auto, em vez de flutuar logo depois do conteúdo. */}
      <div className="tema-claro flex flex-1 flex-col rounded-lg border border-border bg-white p-8 text-sm shadow-sm">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-bold text-white">
              {initials}
            </div>
            <div>
              <p className="font-bold leading-tight text-foreground">{clinicName || t('prescriptions.preview.clinicFallback')}</p>
              <p className="text-xs text-muted-foreground">{t('prescriptions.preview.clinicSubtitle')}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-bold leading-tight text-foreground">{vetName || '—'}</p>
            <p className="text-xs text-muted-foreground">{t('prescriptions.preview.crmvPrefix', { crmv: vetCrmv || 'N/A' })}</p>
          </div>
        </div>

        <div className="my-4 h-0.5 bg-primary" />

        {/* Título + emissão */}
        <div className="flex items-start justify-between gap-3">
          <p className="text-2xl font-bold leading-tight text-foreground">{documentTitle}</p>
          <div className="shrink-0 text-right text-xs">
            <p className="text-muted-foreground">
              {t('prescriptions.preview.issuedLabel')} <span className="font-semibold text-foreground">{formattedDate}</span>
            </p>
          </div>
        </div>

        {/* Selo de rascunho — o documento real vai ter "1ª via/2ª via/3ª via"
            conforme o modelo legal escolhido na assinatura, que ainda não
            existe nesta etapa. Âmbar (não verde) de propósito: sinaliza que
            essa parte é provisória, diferente do resto que já é dado real. */}
        <span className="mt-3 inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
          {t('prescriptions.preview.draftBadge')}
        </span>

        {/* Paciente / Tutor — duas caixas lado a lado, como no documento real */}
        <div className="mt-4 grid grid-cols-2 divide-x divide-border rounded-sm border border-border">
          <div className="p-3">
            <p className="text-xs font-bold text-primary">{t('prescriptions.preview.patientPrefix')}</p>
            {patient ? (
              <>
                <p className="mt-0.5 font-bold text-foreground">{patient.name}</p>
                {patientDetails && <p className="text-xs text-muted-foreground">{patientDetails}</p>}
              </>
            ) : (
              <p className="mt-0.5 text-xs italic text-muted-foreground">{t('prescriptions.preview.selectPatientHint')}</p>
            )}
          </div>
          <div className="p-3">
            <p className="text-xs font-bold text-primary">{t('prescriptions.preview.tutorPrefix')}</p>
            <p className="mt-0.5 font-bold text-foreground">{patient?.tutor?.name || t('prescriptions.preview.noTutor')}</p>
          </div>
        </div>

        {/* Corpo — varia por tipo de prescrição */}
        <div className="mt-5 space-y-3">
          <p className="font-bold text-foreground">
            {rxHeader}
            {prescriptionType === 'receita' && <span className="ml-1 font-normal text-muted-foreground">(Rp.)</span>}
          </p>

          {prescriptionType === 'receita' &&
            (medications.length ? (
              <div className="space-y-3">
                {medications.map((m, i) => {
                  const parts = buildDosageParts(m, t);
                  const line = parts ? [parts.dose, parts.rest].filter(Boolean).join(', ') : null;
                  return (
                    <div key={i} className="flex items-start gap-2.5">
                      <NumberBadge n={i + 1} />
                      <div className="min-w-0">
                        <p className="font-bold text-foreground">{m.name || t('prescriptions.preview.unnamedMedication')}</p>
                        {line && <p className="text-sm text-muted-foreground">{line}</p>}
                        {m.usage_description && (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {t('prescriptions.form.usageDescriptionLabel')}: {m.usage_description}
                          </p>
                        )}
                        {m.observations && (
                          <p className="mt-0.5 text-xs italic text-muted-foreground">
                            {t('prescriptions.form.observationsLabel')}: {m.observations}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs italic text-muted-foreground">{t('prescriptions.preview.noMedications')}</p>
            ))}

          {prescriptionType === 'vacinas' &&
            (vaccines.length ? (
              <div className="space-y-3">
                {vaccines.map((v, i) => (
                  <div key={v} className="flex items-start gap-2.5">
                    <NumberBadge n={i + 1} />
                    <p className="font-bold text-foreground">{v}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs italic text-muted-foreground">{t('prescriptions.preview.noVaccines')}</p>
            ))}

          {prescriptionType === 'solicitacao_cirurgia' &&
            (procedureNames.length ? (
              <div className="space-y-3">
                {procedureNames.map((p, i) => (
                  <div key={p} className="flex items-start gap-2.5">
                    <NumberBadge n={i + 1} />
                    <p className="font-bold text-foreground">{p}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs italic text-muted-foreground">{t('prescriptions.preview.noProcedures')}</p>
            ))}
        </div>

        {recommendations && (
          <div className="mt-4 border-t border-dashed border-border pt-3">
            <p className="text-xs font-semibold text-muted-foreground">
              {t('prescriptions.form.generalRecommendationsLabel')}
            </p>
            <p className="mt-1 text-sm text-foreground">{recommendations}</p>
          </div>
        )}

        <div className="mt-auto border-t border-dashed border-border pt-3 text-center text-xs text-muted-foreground">
          {t('prescriptions.preview.footerNote')}
        </div>
      </div>
    </div>
  );
}

function PrescriptionsContent() {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [listPage, setListPage] = useState(1);
  const [modalVisible, setModalVisible] = useState(false);
  // Prévia do documento só existe em telas de verdade largas (md: 768px+) —
  // um notebook de 13" pode reportar uma viewport bem menor que a resolução
  // física por causa do escalonamento do Windows, então o corte não pode ser
  // alto igual `lg` (1024px); md já cobre isso sem cair no território de
  // celular. Abaixo de md nem aparece — não vale a pena como aba, o espaço
  // já é curto até pro formulário sozinho. Nome/logo da clínica é público,
  // busca uma vez só (fetchPublicBranding já cacheia em sessionStorage por 5min).
  const [clinicBranding, setClinicBranding] = useState<{ name: string; logoUrl: string | null }>({
    name: '',
    logoUrl: null,
  });
  useEffect(() => {
    fetchPublicBranding().then((b) => setClinicBranding({ name: b.appName, logoUrl: b.logoUrl }));
  }, []);

  const {
    data: prescriptionsPage,
    isLoading: loading,
    isError: listError,
    error: listErrorObj,
    refetch: refetchList,
  } = usePrescriptionsQuery(listPage);
  const prescriptions = prescriptionsPage?.items ?? [];
  const listTotal = prescriptionsPage?.total ?? 0;
  const listTotalPages = prescriptionsPage?.totalPages ?? 1;

  // Linha do paciente escolhido no `PacienteBusca` — a prévia do documento lê
  // espécie/raça/idade/peso dela. Antes vinha de um `.find` na lista completa de
  // pacientes, que o formulário não baixa mais.
  const [pacienteEscolhido, setPacienteEscolhido] = useState<PatientRow | null>(null);
  const [selectedProcedureIds, setSelectedProcedureIds] = useState<number[]>([]);
  const [procedureSearch, setProcedureSearch] = useState('');

  const [bularioOptions, setBularioOptions] = useState<BularioItem[]>([]);
  const bularioSearch = useBularioSearchMutation();
  const searchingBulario = bularioSearch.isPending;
  const [activeMedIndex, setActiveMedIndex] = useState<number | null>(null);
  const [medInputValues, setMedInputValues] = useState<Record<number, string>>({});

  const [prescriptionType, setPrescriptionType] = useState<'receita' | 'solicitacao_cirurgia' | 'vacinas'>('receita');
  // Catálogo cirúrgico só é lido pelo seletor de cirurgia e pela prévia (`procedureNames`, que
  // só renderiza no tipo cirurgia) — e `selectedProcedureIds` só é preenchido por esse seletor.
  // Fora disso não há consumidor, então não vale baixar as N páginas no load da tela.
  const { data: surgicalProcedures = [] } = useSurgicalProceduresListQuery(
    modalVisible && prescriptionType === 'solicitacao_cirurgia',
  );
  const [vaccineInput, setVaccineInput] = useState('');
  const [selectedVaccines, setSelectedVaccines] = useState<string[]>([]);
  const [, setSelectedPatientId] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const createPrescription = useCreatePrescriptionMutation();
  const sendEmailMutation = useSendPrescriptionEmailMutation();

  // Ação de PDF em andamento por prescrição. Sem feedback o usuário clicava de novo e o backend
  // gerava o mesmo PDF duas vezes. O ref barra o segundo clique na hora (o state só chega no
  // próximo render); o state pinta o spinner e desabilita os botões da linha.
  const [pdfPending, setPdfPending] = useState<Record<string, PdfAction>>({});
  const pdfPendingRef = useRef(new Set<string>());
  // Qual prescrição o modal de preview está esperando — se o usuário fechar (ou abrir outra)
  // antes do PDF chegar, a resposta atrasada não vira uma object URL órfã.
  const previewRequestRef = useRef<string | null>(null);

  const runPdfAction = async (id: string, action: PdfAction, fn: () => Promise<void>) => {
    if (pdfPendingRef.current.has(id)) return;
    pdfPendingRef.current.add(id);
    setPdfPending((prev) => ({ ...prev, [id]: action }));
    try {
      await fn();
    } finally {
      pdfPendingRef.current.delete(id);
      setPdfPending((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const { control, register, handleSubmit, reset, setValue, watch } = useForm<FormValues>({
    defaultValues: {
      prescription_type: 'receita',
      medications: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'medications',
  });

  const watchPatientId = watch('patient_id');
  // Só as consultas do paciente escolhido (filtro no backend) — antes vinha a agenda inteira.
  const { data: consultationsByPatient = [] } = usePatientConsultationsQuery(modalVisible ? watchPatientId : null);

  const searchBulario = async (value: string) => {
    if (!value || value.length < 2) {
      setBularioOptions([]);
      return;
    }
    try {
      const items = await bularioSearch.mutateAsync(value);
      setBularioOptions(items);
    } catch {
      toast.error(t('prescriptions.toast.bularioSearchError'));
    }
  };

  const handleAdd = () => {
    reset({ prescription_type: 'receita', medications: [] });
    setPrescriptionType('receita');
    setSelectedPatientId(null);
    setSelectedProcedureIds([]);
    setProcedureSearch('');
    setMedInputValues({});
    setBularioOptions([]);
    setSelectedVaccines([]);
    setVaccineInput('');
    setModalVisible(true);
  };

  // Entrada vinda do "+ Novo" (Command Palette / menu global) — abre o dialog de
  // criação já existente e limpa o parâmetro da URL logo em seguida.
  useEffect(() => {
    if (searchParams?.get('create') === '1') {
      handleAdd();
      router.replace(pathname ?? '/prescriptions', { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handlePatientChange = (patientId: string) => {
    setSelectedPatientId(patientId || null);
    setValue('consultation_id', undefined);
    setValue('prescription_date', undefined);
  };

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    // O download já pegou a referência; liberar a URL evita segurar o Blob até o reload.
    // O Blob em si continua no cache do React Query (fetchPrescriptionPdf) pelo tempo dele.
    setTimeout(() => window.URL.revokeObjectURL(url), 1_000);
  };

  // Receita (não cirurgia/vacina) sem assinatura ainda não tem um PDF "de verdade" — numerado,
  // com QR e nas vias corretas (1/2/3 conforme o modelo legal). Em vez de baixar/mostrar o
  // rascunho antigo de 1 via, essas ações abrem o fluxo de assinatura, que já pede pra escolher
  // entre os 3 modelos. Cirurgia/vacina não passam pelo modelo legal, então seguem no PDF simples.
  const handleDownloadPdf = (record: Prescription) =>
    runPdfAction(record.id, 'download', async () => {
      if (canSign(record)) {
        const signature = await fetchPrescriptionSignatureStatus(queryClient, record.id);
        if (signature?.status !== 'SIGNED') {
          openSignatureModal(record.id);
          return;
        }
        try {
          downloadBlob(await fetchSignedPrescriptionPdf(queryClient, record.id), `prescricao-${record.id}.pdf`);
        } catch {
          toast.error(t('prescriptions.toast.downloadSignedPdfError'));
        }
        return;
      }
      try {
        downloadBlob(await fetchPrescriptionPdf(queryClient, record.id), `prescricao-${record.id}.pdf`);
      } catch {
        toast.error(t('prescriptions.toast.downloadPdfError'));
      }
    });

  // GRUPO 4 — preview do PDF sem download (mesma regra acima para decidir a fonte do PDF).
  const handlePreviewPdf = (record: Prescription) =>
    runPdfAction(record.id, 'view', async () => {
      if (canSign(record)) {
        const signature = await fetchPrescriptionSignatureStatus(queryClient, record.id);
        if (signature?.status !== 'SIGNED') {
          openSignatureModal(record.id);
          return;
        }
      }
      previewRequestRef.current = record.id;
      // Limpa a URL anterior pra o modal mostrar o loader, não o PDF de outra prescrição.
      setPdfPreviewUrl((prev) => {
        if (prev) window.URL.revokeObjectURL(prev);
        return null;
      });
      setPdfPreviewOpen(true);
      try {
        const blob = canSign(record)
          ? await fetchSignedPrescriptionPdf(queryClient, record.id)
          : await fetchPrescriptionPdf(queryClient, record.id);
        if (previewRequestRef.current !== record.id) return;
        const url = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        setPdfPreviewUrl((prev) => {
          if (prev && prev !== url) window.URL.revokeObjectURL(prev);
          return url;
        });
      } catch {
        if (previewRequestRef.current !== record.id) return;
        previewRequestRef.current = null;
        toast.error(t('prescriptions.toast.previewPdfError'));
        setPdfPreviewOpen(false);
      }
    });

  const closePdfPreview = () => {
    previewRequestRef.current = null;
    setPdfPreviewOpen(false);
    setPdfPreviewUrl((prev) => {
      if (prev) window.URL.revokeObjectURL(prev);
      return null;
    });
  };

  const onSubmit = async (values: FormValues) => {
    try {
      const userStr = localStorage.getItem('user');
      if (!userStr) {
        toast.error(t('prescriptions.toast.notAuthenticated'));
        return;
      }
      const user = JSON.parse(userStr) as StoredUser;

      if (!values.consultation_id && !values.prescription_date) {
        toast.error(t('prescriptions.toast.selectConsultationOrDate'));
        return;
      }

      const payload: CreatePrescriptionPayload = {
        veterinarian_id: user.id,
        prescription_type: prescriptionType,
        observations: values.observations,
      };

      if (values.consultation_id) {
        payload.consultation_id = values.consultation_id;
      } else {
        payload.patient_id = values.patient_id;
        payload.prescription_date = values.prescription_date
          ? dayjs(values.prescription_date).format('YYYY-MM-DD')
          : null;
      }

      if (prescriptionType === 'receita') {
        payload.medications = (values.medications ?? []).map((m) => ({
          name: m.name,
          ...(m.bulario_item_id ? { bulario_item_id: m.bulario_item_id } : {}),
          via: m.via || undefined,
          concentration: m.concentration || undefined,
          use_type: m.use_type || undefined,
          form_of_administration: m.form_of_administration || undefined,
          dosage: m.dosage || undefined,
          frequency_value: m.frequency_value ? Number(m.frequency_value) : undefined,
          frequency_unit: m.frequency_unit || undefined,
          duration_value: m.continuous_use ? undefined : m.duration_value ? Number(m.duration_value) : undefined,
          duration_unit: m.continuous_use ? undefined : m.duration_unit || undefined,
          continuous_use: m.continuous_use || undefined,
          usage_description: m.usage_description || undefined,
          observations: m.observations || undefined,
        }));
      } else if (prescriptionType === 'vacinas') {
        if (!selectedVaccines.length) {
          toast.error(t('prescriptions.toast.selectVaccine'));
          return;
        }
        payload.medications = selectedVaccines.map((name) => ({
          name,
          via: 'Subcutânea',
        }));
      } else {
        payload.medications = [];
        if (selectedProcedureIds.length) {
          payload.surgical_procedure_ids = selectedProcedureIds;
        }
      }

      await createPrescription.mutateAsync(payload);
      setModalVisible(false);
    } catch {
      toast.error(t('prescriptions.toast.createError'));
    }
  };

  const getPatient = (record: Prescription) => record.consultation?.patient ?? record.patient;
  const getTutorName = (record: Prescription) => getPatient(record)?.tutor?.name ?? '—';

  const [emailModalVisible, setEmailModalVisible] = useState(false);
  const [selectedPrescription, setSelectedPrescription] = useState<Prescription | null>(null);
  const [bularioDetailVisible, setBularioDetailVisible] = useState(false);
  const [bularioDetailId, setBularioDetailId] = useState<string | null>(null);
  const {
    data: bularioDetail,
    isFetching: bularioDetailLoading,
    error: bularioDetailError,
  } = useBularioItemQuery(bularioDetailVisible ? bularioDetailId : null);

  useEffect(() => {
    if (bularioDetailError) toast.error(t('prescriptions.toast.bularioDetailError'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bularioDetailError]);

  const openBularioDetail = (id: string) => {
    setBularioDetailId(id);
    setBularioDetailVisible(true);
  };

  const handleOpenEmailModal = (prescription: Prescription) => {
    setSelectedPrescription(prescription);
    setEmailModalVisible(true);
  };

  const handleSendEmail = async () => {
    if (!selectedPrescription) return;
    try {
      await sendEmailMutation.mutateAsync(selectedPrescription.id);
      setEmailModalVisible(false);
    } catch {
      toast.error(t('prescriptions.toast.sendEmailError'));
    }
  };

  const handleSolicitarExame = (record: Prescription) => {
    const patientId = record.consultation?.patient?.id ?? record.patient?.id ?? record.patient_id;
    if (patientId) router.push(`/exams?patientId=${patientId}`);
    else router.push('/exams');
  };

  const toggleProcedure = (id: number) => {
    setSelectedProcedureIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  };

  // Assinatura digital (3 modelos de receituário — Portaria 837/25, Portaria SVS/MS 344/98, IN MAPA 35/2017)
  const [signatureModalVisible, setSignatureModalVisible] = useState(false);
  const [signaturePrescriptionId, setSignaturePrescriptionId] = useState<string | null>(null);
  const [legalModel, setLegalModel] = useState<PrescriptionLegalModel>('SIMPLE');
  const [isHumanAntibacterial, setIsHumanAntibacterial] = useState(false);
  const [revokeFormOpen, setRevokeFormOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');

  const { data: myProfile } = useProfileQuery();
  const { data: signatureStatus, isLoading: signatureLoading } = useSignatureStatusQuery(
    signaturePrescriptionId,
    signatureModalVisible,
  );
  const signMutation = useSignPrescriptionMutation();
  const revokeMutation = useRevokeSignatureMutation();

  // ICP-Brasil pela Certillion (PV-272): só aparece se a API liberar para a clínica.
  const [metodo, setMetodo] = useState<MetodoAssinatura>('ADVANCED');
  const [pscEscolhido, setPscEscolhido] = useState<string | null>(null);
  const [erroIcp, setErroIcp] = useState<ErroIcp | null>(null);
  const { data: icpStatus } = useIcpStatusQuery(signatureModalVisible);
  const autorizarIcp = useAutorizarIcpMutation();
  const encerrarSessaoIcp = useEncerrarSessaoIcpMutation();
  const icp = metodo === 'QUALIFIED_ICP' && icpStatus?.disponivel ? icpStatus : null;
  const psc = pscEscolhido ?? icpStatus?.sessao?.psc ?? icpStatus?.pscs[0] ?? '';
  const precisaAutorizar = !!icp && (!icp.sessao || icp.sessao.psc !== psc);

  const openSignatureModal = (id: string) => {
    setSignaturePrescriptionId(id);
    setLegalModel('SIMPLE');
    setIsHumanAntibacterial(false);
    setRevokeFormOpen(false);
    setRevokeReason('');
    setMetodo('ADVANCED');
    setPscEscolhido(null);
    setErroIcp(null);
    setSignatureModalVisible(true);
  };

  const closeSignatureModal = (open: boolean) => {
    setSignatureModalVisible(open);
    if (!open) setSignaturePrescriptionId(null);
  };

  const sipeagroMissing = legalModel === 'VET_NOTIFICATION' && !myProfile?.sipeagro_number;

  /** Leva o vet ao PSC; a assinatura continua sozinha em /assinatura/retorno. */
  const irParaPsc = async (id: string, payload: SignPrescriptionPayload) => {
    if (!psc) return;
    try {
      guardarPendente(id, payload);
      const { url } = await autorizarIcp.mutateAsync(psc);
      window.location.assign(url);
    } catch (error) {
      setErroIcp(erroIcpDe(error, t('prescriptions.dialog.signature.icp.authorizeError')));
    }
  };

  const handleSign = async (extra: Partial<SignPrescriptionPayload> = {}) => {
    if (!signaturePrescriptionId || sipeagroMissing) return;
    const id = signaturePrescriptionId;
    const payload: SignPrescriptionPayload = {
      prescription_type: legalModel,
      ...(legalModel === 'SIMPLE' ? { is_human_antibacterial: isHumanAntibacterial } : {}),
      ...(icp ? { signing_method: 'QUALIFIED_ICP' as const } : {}),
      ...extra,
    };
    setErroIcp(null);
    if (precisaAutorizar) {
      await irParaPsc(id, payload);
      return;
    }
    try {
      await signMutation.mutateAsync({ id, payload });
      toast.success(t('prescriptions.toast.signSuccess'));
    } catch (error) {
      if (!icp) {
        toast.error(getApiErrorMessage(error, t('prescriptions.toast.signError')));
        return;
      }
      const e = erroIcpDe(error, t('prescriptions.toast.signError'));
      if (e.code === 'ICP_AUTORIZACAO_NECESSARIA') {
        await irParaPsc(id, payload);
        return;
      }
      setErroIcp(e);
    }
  };

  const descartarEAssinar = () => {
    if (window.confirm(t('prescriptions.dialog.signature.icp.discardConfirm'))) {
      void handleSign({ descartar_pendente: true });
    }
  };

  const handleRevoke = async () => {
    if (!signaturePrescriptionId || !revokeReason.trim()) return;
    try {
      await revokeMutation.mutateAsync({ id: signaturePrescriptionId, reason: revokeReason.trim() });
      toast.success(t('prescriptions.toast.revokeSuccess'));
      setRevokeFormOpen(false);
      setRevokeReason('');
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('prescriptions.toast.revokeError')));
    }
  };

  const handleDownloadSignedPdf = async () => {
    const id = signaturePrescriptionId;
    if (!id) return;
    await runPdfAction(id, 'download', async () => {
      try {
        const blob = await fetchSignedPrescriptionPdf(queryClient, id);
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener,noreferrer');
        // A aba nova precisa carregar a URL antes de ela sumir — folga generosa, depois libera.
        setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
      } catch {
        toast.error(t('prescriptions.toast.downloadSignedPdfError'));
      }
    });
  };

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('prescriptions.toast.copySuccess'));
    } catch {
      toast.error(t('prescriptions.toast.copyError'));
    }
  };

  const canSign = (record: Prescription) => record.prescription_type === 'receita' || !record.prescription_type;

  // Dados pro preview de documento (aba "Prévia" do modal de criação) — tudo
  // derivado do que já está carregado/observado no form, sem chamada nova.
  // Confere o id: depois de um `reset` (novo modal) o form zera, mas o estado guarda o anterior.
  const previewPatient = pacienteEscolhido?.id === watchPatientId ? pacienteEscolhido : undefined;
  const previewMedications = watch('medications') ?? [];
  const previewObservations = watch('observations');
  const previewPrescriptionDate = watch('prescription_date');
  const previewProcedureNames = surgicalProcedures
    .filter((s) => selectedProcedureIds.includes(s.id))
    .map((s) => s.name);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-8">
        <h1 className="text-2xl font-bold flex items-center gap-2">{t('prescriptions.title')}</h1>
        <Button onClick={handleAdd} className="w-full bg-primary hover:bg-primary/70 text-primary-foreground sm:w-auto">
          <Plus className="w-4 h-4 mr-1" /> {t('prescriptions.newButton')}
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="animate-spin w-6 h-6" />
        </div>
      ) : listError ? (
        // Falha na busca não é "lista vazia" — antes caía no estado vazio e parecia que não
        // havia prescrições.
        <EstadoErro error={listErrorObj} onRetry={() => refetchList()} mensagem={t('prescriptions.loadError')} />
      ) : prescriptions.length === 0 ? (
        <div className="rounded-lg border border-border-strong bg-card py-8 text-center text-sm text-muted-foreground">
          {t('prescriptions.empty')}
        </div>
      ) : (
        <div>
          {/* Desktop / tablet: tabela */}
          <div className="hidden overflow-x-auto rounded-lg border border-border-strong md:block">
            <Table className="min-w-full border-collapse bg-card text-sm">
              <TableHeader>
                <TableRow className="border-b border-border-strong h-15">
                  <TableHead>{t('prescriptions.table.date')}</TableHead>
                  <TableHead>{t('prescriptions.table.patient')}</TableHead>
                  <TableHead>{t('prescriptions.table.tutor')}</TableHead>
                  <TableHead>{t('prescriptions.table.veterinarian')}</TableHead>
                  <TableHead>{t('prescriptions.table.type')}</TableHead>
                  <TableHead>{t('prescriptions.table.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {prescriptions.map((record) => (
                  <TableRow className="cursor-pointer hover:bg-muted/50 border-b border-border-strong h-15" key={record.id}>
                    <TableCell>{new Date(record.createdAt).toLocaleDateString('pt-BR')}</TableCell>
                    <TableCell>{getPatient(record)?.name ?? '—'}</TableCell>
                    <TableCell>{getTutorName(record)}</TableCell>
                    <TableCell>{record.veterinarian?.name ?? '—'}</TableCell>
                    <TableCell>
                      {record.prescription_type === 'solicitacao_cirurgia'
                        ? t('prescriptions.type.surgery')
                        : t('prescriptions.type.prescription')}
                    </TableCell>
                    <TableCell className="w-32">
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="p-0"
                          title={t('prescriptions.actions.view')}
                          aria-label={t('prescriptions.actions.view')}
                          disabled={!!pdfPending[record.id]}
                          onClick={() => handlePreviewPdf(record)}
                        >
                          {pdfPending[record.id] === 'view' ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="p-0"
                          title={t('prescriptions.actions.downloadPdf')}
                          aria-label={t('prescriptions.actions.downloadPdf')}
                          disabled={!!pdfPending[record.id]}
                          onClick={() => handleDownloadPdf(record)}
                        >
                          {pdfPending[record.id] === 'download' ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="p-0"
                          title={t('prescriptions.actions.sendEmail')}
                          aria-label={t('prescriptions.actions.sendEmail')}
                          onClick={() => handleOpenEmailModal(record)}
                        >
                          <Mail className="w-4 h-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="p-0"
                          title={t('prescriptions.actions.requestExam')}
                          aria-label={t('prescriptions.actions.requestExam')}
                          onClick={() => handleSolicitarExame(record)}
                        >
                          <FlaskConical className="w-4 h-4" />
                        </Button>
                        {canSign(record) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="p-0"
                            title={t('prescriptions.actions.digitalSignature')}
                            aria-label={t('prescriptions.actions.digitalSignature')}
                            onClick={() => openSignatureModal(record.id)}
                          >
                            <ShieldCheck className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile: cards */}
          <div className="space-y-3 md:hidden">
            {prescriptions.map((record) => (
              <div key={record.id} className="rounded-lg border border-border-strong bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{getPatient(record)?.name ?? '—'}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(record.createdAt).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  <Badge variant="secondary" className="shrink-0">
                    {record.prescription_type === 'solicitacao_cirurgia'
                      ? t('prescriptions.type.surgery')
                      : t('prescriptions.type.prescription')}
                  </Badge>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">{t('prescriptions.table.tutor')}</p>
                    <p className="truncate">{getTutorName(record)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">{t('prescriptions.table.veterinarian')}</p>
                    <p className="truncate">{record.veterinarian?.name ?? '—'}</p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-end gap-1 border-t border-border pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="p-0"
                    title={t('prescriptions.actions.view')}
                    aria-label={t('prescriptions.actions.view')}
                    disabled={!!pdfPending[record.id]}
                    onClick={() => handlePreviewPdf(record)}
                  >
                    {pdfPending[record.id] === 'view' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="p-0"
                    title={t('prescriptions.actions.downloadPdf')}
                    aria-label={t('prescriptions.actions.downloadPdf')}
                    disabled={!!pdfPending[record.id]}
                    onClick={() => handleDownloadPdf(record)}
                  >
                    {pdfPending[record.id] === 'download' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="p-0"
                    title={t('prescriptions.actions.sendEmail')}
                    aria-label={t('prescriptions.actions.sendEmail')}
                    onClick={() => handleOpenEmailModal(record)}
                  >
                    <Mail className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="p-0"
                    title={t('prescriptions.actions.requestExam')}
                    aria-label={t('prescriptions.actions.requestExam')}
                    onClick={() => handleSolicitarExame(record)}
                  >
                    <FlaskConical className="w-4 h-4" />
                  </Button>
                  {canSign(record) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="p-0"
                      title={t('prescriptions.actions.digitalSignature')}
                      aria-label={t('prescriptions.actions.digitalSignature')}
                      onClick={() => openSignatureModal(record.id)}
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </Button>
                  )}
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

      <DashboardCreateFormDialog
        open={modalVisible}
        onOpenChange={setModalVisible}
        title={t('prescriptions.dialog.createTitle')}
        contentClassName="md:h-[90dvh] md:max-w-[min(calc(100%-4rem),64rem)]"
        bodyClassName="overflow-hidden p-0"
        preventOutsideClose
        preventEscapeClose
        footer={
          <div className="flex flex-row justify-end gap-3">
            <Button type="button" variant="outline" className="h-10" onClick={() => setModalVisible(false)}>
              {t('prescriptions.dialog.cancel')}
            </Button>
            <Button type="submit" form="prescription-form" className="h-10">
              {t('prescriptions.dialog.submit')}
            </Button>
          </div>
        }
      >
        {/* Form + prévia lado a lado — só em telas de verdade largas (md:
            768px+). Em mobile a prévia nem aparece: não vale como aba, não
            sobra espaço nem pro formulário sozinho. */}
        <div className="flex h-full min-h-0 flex-col md:flex-row">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 md:w-[58%] md:shrink-0 md:border-r md:border-border">
            <form id="prescription-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4 md:space-y-6">
          {/* Paciente */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">{t('prescriptions.form.patientLabel')}</Label>
            <Controller
              control={control}
              name="patient_id"
              rules={{ required: true }}
              render={({ field }) => (
                <PacienteBusca
                  value={field.value}
                  placeholder={t('prescriptions.form.patientPlaceholder')}
                  onChange={(v, paciente) => {
                    field.onChange(v);
                    setPacienteEscolhido(paciente);
                    handlePatientChange(v);
                  }}
                />
              )}
            />
          </div>

          {watchPatientId && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="space-y-2 md:col-span-8">
                <Label className="text-sm font-medium">{t('prescriptions.form.consultationLabel')}</Label>
                <Controller
                  control={control}
                  name="consultation_id"
                  render={({ field }) => (
                    <Select value={field.value ?? ''} onValueChange={(v) => field.onChange(v || undefined)}>
                      <SelectTrigger className="h-10">
                        <SelectValue placeholder={t('prescriptions.form.consultationPlaceholder')} />
                      </SelectTrigger>
                      <SelectContent>
                        {consultationsByPatient.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {new Date(c.consultation_date).toLocaleDateString('pt-BR')} —{' '}
                            {t('prescriptions.form.doctorPrefix', { name: c.veterinarian?.name ?? '' })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="space-y-2 md:col-span-4">
                <Label className="text-sm font-medium">{t('prescriptions.form.dateLabel')}</Label>
                <Controller
                  control={control}
                  name="prescription_date"
                  render={({ field }) => <Input type="date" className="h-10" {...field} />}
                />
              </div>
            </div>
          )}

          {/* Tipo */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">{t('prescriptions.form.typeLabel')}</Label>
            <div className="flex flex-wrap gap-4">
              {[
                { value: 'receita', label: t('prescriptions.form.typeOptions.prescription') },
                { value: 'vacinas', label: t('prescriptions.form.typeOptions.vaccination') },
                {
                  value: 'solicitacao_cirurgia',
                  label: t('prescriptions.form.typeOptions.surgery'),
                },
              ].map((opt) => (
                <label key={opt.value} className="flex items-center gap-2 cursor-pointer text-sm">
                  <input
                    type="radio"
                    name="prescription_type"
                    value={opt.value}
                    checked={prescriptionType === opt.value}
                    onChange={() => setPrescriptionType(opt.value as 'receita' | 'solicitacao_cirurgia' | 'vacinas')}
                    className="accent-primary w-4 h-4"
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>

          {/* Vacinação */}
          {prescriptionType === 'vacinas' && (
            <div className="space-y-4">
              <Label className="text-sm font-medium">{t('prescriptions.form.vaccination.label')}</Label>

              {/* Tags selecionadas */}
              {selectedVaccines.length > 0 && (
                <div className="border rounded-lg p-3 flex flex-wrap gap-2 bg-muted/30">
                  {selectedVaccines.map((v) => (
                    <Badge key={v} variant="secondary" className="flex items-center gap-1.5 py-1 px-2 text-sm">
                      {v}
                      <button
                        type="button"
                        onClick={() => setSelectedVaccines((prev) => prev.filter((x) => x !== v))}
                        className="hover:text-destructive"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}

              {/* Lista agrupada de vacinas comuns */}
              <div className="border rounded-lg divide-y max-h-64 overflow-y-auto bg-background">
                {COMMON_VACCINES.map((group) => (
                  <div key={group.group}>
                    <div className="px-4 py-2 bg-muted/50 text-xs font-semibold text-muted-foreground ">
                      {t(`prescriptions.form.vaccination.groups.${group.groupKey}`)}
                    </div>
                    {group.items.map((vac) => (
                      <label
                        key={vac}
                        className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-muted/50 text-sm transition-colors ${selectedVaccines.includes(vac) ? 'bg-primary/5' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedVaccines.includes(vac)}
                          onChange={() =>
                            setSelectedVaccines((prev) =>
                              prev.includes(vac) ? prev.filter((x) => x !== vac) : [...prev, vac],
                            )
                          }
                          className="accent-primary w-4 h-4 shrink-0"
                        />
                        {vac}
                      </label>
                    ))}
                  </div>
                ))}
              </div>

              {/* Vacina personalizada / texto livre */}
              <div className="flex gap-2">
                <Input
                  placeholder={t('prescriptions.form.vaccination.customPlaceholder')}
                  className="h-10 flex-1"
                  value={vaccineInput}
                  onChange={(e) => setVaccineInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const t = vaccineInput.trim();
                      if (t && !selectedVaccines.includes(t)) setSelectedVaccines((p) => [...p, t]);
                      setVaccineInput('');
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 shrink-0"
                  onClick={() => {
                    const t = vaccineInput.trim();
                    if (t && !selectedVaccines.includes(t)) setSelectedVaccines((p) => [...p, t]);
                    setVaccineInput('');
                  }}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t('prescriptions.form.vaccination.hint')}
              </p>
            </div>
          )}

          {/* Cirurgia */}
          {prescriptionType === 'solicitacao_cirurgia' && (
            <div className="space-y-2">
              <Label className="text-sm font-medium">{t('prescriptions.form.surgery.label')}</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder={t('prescriptions.form.surgery.searchPlaceholder')}
                  className="pl-9 h-10"
                  value={procedureSearch}
                  onChange={(e) => setProcedureSearch(e.target.value)}
                />
              </div>
              <div className="border rounded-lg divide-y max-h-48 overflow-y-auto bg-background">
                {surgicalProcedures
                  .filter((s) => !procedureSearch || s.name.toLowerCase().includes(procedureSearch.toLowerCase()))
                  .map((s) => (
                    <label
                      key={s.id}
                      className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-muted/50 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={selectedProcedureIds.includes(s.id)}
                        onChange={() => toggleProcedure(s.id)}
                        className="accent-primary w-4 h-4 shrink-0"
                      />
                      {s.name}
                    </label>
                  ))}
              </div>
            </div>
          )}

          {/* Medicamentos (apenas tipo receita) */}
          {prescriptionType === 'receita' && (
            <div className="space-y-4">
              <Label className="text-sm font-medium">{t('prescriptions.form.medicationsLabel')}</Label>
              {fields.map((field, index) => {
                const bularioId = watch(`medications.${index}.bulario_item_id`);
                const isContinuousUse = watch(`medications.${index}.continuous_use`);
                // Frase-resumo da posologia ("Dipirona — 1 comp. via oral, a cada
                // 12 horas, por 7 dias"): junta os mesmos campos do formulário
                // pra confirmar visualmente que a combinação faz sentido, sem
                // precisar montar isso de cabeça a partir de 3 caixas separadas.
                const dosageVal = watch(`medications.${index}.dosage`);
                const frequencyValue = watch(`medications.${index}.frequency_value`);
                const frequencyUnit = watch(`medications.${index}.frequency_unit`);
                const durationValue = watch(`medications.${index}.duration_value`);
                const durationUnit = watch(`medications.${index}.duration_unit`);
                const formOfAdministration = watch(`medications.${index}.form_of_administration`);
                const medName = medInputValues[index] ?? watch(`medications.${index}.name`);
                const dosageParts = buildDosageParts(
                  {
                    dosage: dosageVal,
                    frequency_value: frequencyValue,
                    frequency_unit: frequencyUnit,
                    duration_value: durationValue,
                    duration_unit: durationUnit,
                    continuous_use: isContinuousUse,
                    form_of_administration: formOfAdministration,
                  },
                  t,
                );
                // Quantidade primeiro, depois o ícone + nome ("1 comp. 💊
                // Dipirona") — ícone logo antes do texto ficou mais fácil de
                // ler que abrir a frase com ele.
                const dosageSummary = dosageParts
                  ? `${[dosageParts.dose, '💊', medName].filter(Boolean).join(' ')}${dosageParts.rest ? ` — ${dosageParts.rest}` : ''}`
                  : null;
                return (
                  <div key={field.id} className="border rounded-xl p-4 bg-muted/30 space-y-4">
                    <input type="hidden" {...register(`medications.${index}.bulario_item_id`)} />

                    {/* Nome + ações */}
                    <div className="flex gap-2 items-start">
                      <div className="relative flex-1">
                        <Input
                          placeholder={t('prescriptions.form.medicationNamePlaceholder')}
                          className="h-10"
                          value={medInputValues[index] ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMedInputValues((prev) => ({
                              ...prev,
                              [index]: val,
                            }));
                            setValue(`medications.${index}.name`, val);
                            setValue(`medications.${index}.bulario_item_id`, undefined);
                            setActiveMedIndex(index);
                            searchBulario(val);
                          }}
                          onFocus={() => setActiveMedIndex(index)}
                        />
                        {activeMedIndex === index && bularioOptions.length > 0 && (
                          <div className="absolute z-20 top-full left-0 right-0 bg-card border rounded-lg shadow-lg max-h-44 overflow-y-auto mt-1">
                            {searchingBulario ? (
                              <div className="px-4 py-3 text-sm text-muted-foreground flex items-center gap-2">
                                <Loader2 className="w-3 h-3 animate-spin" /> {t('prescriptions.form.searchingBulario')}
                              </div>
                            ) : (
                              bularioOptions.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-muted border-b last:border-0"
                                  onClick={() => {
                                    setValue(`medications.${index}.name`, item.title);
                                    setValue(`medications.${index}.bulario_item_id`, item.id);
                                    setMedInputValues((prev) => ({
                                      ...prev,
                                      [index]: item.title,
                                    }));
                                    setActiveMedIndex(null);
                                    setBularioOptions([]);
                                  }}
                                >
                                  <span className="font-medium">{item.title}</span>
                                  {item.subtitle && (
                                    <span className="text-muted-foreground ml-2 text-xs">{item.subtitle}</span>
                                  )}
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                      {bularioId && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-10 shrink-0"
                          onClick={() => openBularioDetail(bularioId)}
                        >
                          <Info className="w-4 h-4 mr-1" /> {t('prescriptions.form.bulaButton')}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon" aria-label={t('a11y.remove')}
                        className="h-10 w-10 text-destructive shrink-0"
                        onClick={() => remove(index)}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>

                    {/* Via / Concentração / Uso / Forma — fixo em 2x2 (não 4 numa
                        linha só, mesmo em telas largas): com 4 apertava demais
                        pra caber o texto das opções ("Injetável", "Uso
                        veterinário"). 2 colunas sempre dá espaço de sobra. */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">{t('prescriptions.form.viaLabel')}</Label>
                        <Controller
                          control={control}
                          name={`medications.${index}.via`}
                          render={({ field }) => (
                            <Input className="h-9" placeholder={t('prescriptions.form.viaPlaceholder')} {...field} />
                          )}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">{t('prescriptions.form.concentrationLabel')}</Label>
                        <Controller
                          control={control}
                          name={`medications.${index}.concentration`}
                          render={({ field }) => (
                            <Input
                              className="h-9"
                              placeholder={t('prescriptions.form.concentrationPlaceholder')}
                              {...field}
                            />
                          )}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">{t('prescriptions.form.useTypeLabel')}</Label>
                        <Controller
                          control={control}
                          name={`medications.${index}.use_type`}
                          render={({ field }) => (
                            <Select value={field.value ?? ''} onValueChange={field.onChange}>
                              <SelectTrigger className="h-9">
                                <SelectValue placeholder={t('prescriptions.form.usePlaceholder')} />
                              </SelectTrigger>
                              <SelectContent>
                                {USE_TYPE_OPTIONS.map((o) => (
                                  <SelectItem key={o.value} value={o.value}>
                                    {t(`prescriptions.form.useTypeOptions.${o.value}`)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">{t('prescriptions.form.administrationLabel')}</Label>
                        <Controller
                          control={control}
                          name={`medications.${index}.form_of_administration`}
                          render={({ field }) => (
                            <Select value={field.value ?? ''} onValueChange={field.onChange}>
                              <SelectTrigger className="h-9">
                                <SelectValue placeholder={t('prescriptions.form.formPlaceholder')} />
                              </SelectTrigger>
                              <SelectContent>
                                {FORM_ADMIN_OPTIONS.map((o) => (
                                  <SelectItem key={o.value} value={o.value}>
                                    {t(`prescriptions.form.administrationOptions.${o.value}`)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                    </div>

                    {/* Posologia — dose, frequência e duração lidas como uma frase
                        só ("1 comp. a cada 12 horas por 7 dias"), em vez de 3
                        caixas soltas com rótulos genéricos que não deixavam
                        claro como os campos se relacionam. */}
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">{t('prescriptions.form.dosageScheduleLabel')}</Label>
                      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
                        <Controller
                          control={control}
                          name={`medications.${index}.dosage`}
                          render={({ field }) => (
                            <Input className="h-9 w-32" placeholder={t('prescriptions.form.dosePlaceholder')} {...field} />
                          )}
                        />
                        <span className="text-sm text-muted-foreground">{t('prescriptions.form.everyConnectorWord')}</span>
                        <Controller
                          control={control}
                          name={`medications.${index}.frequency_value`}
                          render={({ field }) => (
                            <Input type="number" min="1" className="h-9 w-16 shrink-0" placeholder="12" {...field} />
                          )}
                        />
                        <Controller
                          control={control}
                          name={`medications.${index}.frequency_unit`}
                          render={({ field }) => (
                            <Select value={field.value ?? ''} onValueChange={field.onChange}>
                              <SelectTrigger className="h-9 w-28">
                                <SelectValue placeholder={t('prescriptions.form.unitPlaceholder')} />
                              </SelectTrigger>
                              <SelectContent>
                                {FREQUENCY_UNIT_OPTIONS.map((o) => (
                                  <SelectItem key={o.value} value={o.value}>
                                    {t(`prescriptions.form.frequencyUnits.${o.value}`)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                        {!isContinuousUse && (
                          <>
                            <span className="text-sm text-muted-foreground">{t('prescriptions.form.forConnectorWord')}</span>
                            <Controller
                              control={control}
                              name={`medications.${index}.duration_value`}
                              render={({ field }) => (
                                <Input type="number" min="1" className="h-9 w-16 shrink-0" placeholder="7" {...field} />
                              )}
                            />
                            <Controller
                              control={control}
                              name={`medications.${index}.duration_unit`}
                              render={({ field }) => (
                                <Select value={field.value ?? ''} onValueChange={field.onChange}>
                                  <SelectTrigger className="h-9 w-28">
                                    <SelectValue placeholder={t('prescriptions.form.unitPlaceholder')} />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {DURATION_UNIT_OPTIONS.map((o) => (
                                      <SelectItem key={o.value} value={o.value}>
                                        {t(`prescriptions.form.durationUnits.${o.value}`)}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              )}
                            />
                          </>
                        )}
                        <label className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                          <Controller
                            control={control}
                            name={`medications.${index}.continuous_use`}
                            render={({ field }) => (
                              <input
                                type="checkbox"
                                checked={!!field.value}
                                onChange={(e) => field.onChange(e.target.checked)}
                                className="accent-primary w-3.5 h-3.5"
                              />
                            )}
                          />
                          {t('prescriptions.form.continuousUseLabel')}
                        </label>
                      </div>

                      {/* Prévia legível — confirma de cara que a combinação faz
                          sentido, sem precisar montar a frase de cabeça a partir
                          dos campos acima. */}
                      {dosageSummary && (
                        <p className="rounded-md bg-primary/5 px-3 py-2 text-sm text-foreground">{dosageSummary}</p>
                      )}
                    </div>

                    {/* Descrição / Obs — em coluna (um embaixo do outro), não lado
                        a lado: são textareas, precisam de largura pra digitar. */}
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">{t('prescriptions.form.usageDescriptionLabel')}</Label>
                        <Controller
                          control={control}
                          name={`medications.${index}.usage_description`}
                          render={({ field }) => (
                            <Textarea
                              rows={2}
                              placeholder={t('prescriptions.form.usageDescriptionPlaceholder')}
                              className="resize-none"
                              {...field}
                            />
                          )}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">{t('prescriptions.form.observationsLabel')}</Label>
                        <Controller
                          control={control}
                          name={`medications.${index}.observations`}
                          render={({ field }) => (
                            <Textarea
                              rows={2}
                              placeholder={t('prescriptions.form.medicationObservationsPlaceholder')}
                              className="resize-none"
                              {...field}
                            />
                          )}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              <Button
                type="button"
                variant="outline"
                className="w-full h-10 border-dashed text-muted-foreground hover:text-foreground"
                onClick={() =>
                  append({
                    name: '',
                    via: '',
                    concentration: '',
                    use_type: '',
                    form_of_administration: '',
                    dosage: '',
                    frequency_value: '',
                    frequency_unit: 'horas',
                    duration_value: '',
                    duration_unit: 'dias',
                    continuous_use: false,
                    usage_description: '',
                    observations: '',
                  })
                }
              >
                <Plus className="w-4 h-4 mr-2" /> {t('prescriptions.form.addMedicationButton')}
              </Button>
            </div>
          )}

          {/* Recomendações gerais */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">{t('prescriptions.form.generalRecommendationsLabel')}</Label>
            <Controller
              control={control}
              name="observations"
              render={({ field }) => (
                <Textarea
                  rows={3}
                  placeholder={t('prescriptions.form.generalRecommendationsPlaceholder')}
                  className="resize-none"
                  {...field}
                />
              )}
            />
          </div>
            </form>
          </div>

          <div className="hidden min-h-0 flex-1 flex-col overflow-y-auto bg-muted px-6 py-4 md:flex">
            <PrescriptionPreview
              clinicName={clinicBranding.name}
              vetName={myProfile?.name}
              vetCrmv={myProfile?.crmv}
              prescriptionType={prescriptionType}
              prescriptionDate={previewPrescriptionDate}
              patient={previewPatient}
              medications={previewMedications}
              vaccines={selectedVaccines}
              procedureNames={previewProcedureNames}
              recommendations={previewObservations}
            />
          </div>
        </div>
      </DashboardCreateFormDialog>

      {/* GRUPO 4 — Preview de PDF */}
      <Dialog
        open={pdfPreviewOpen}
        onOpenChange={(o) => {
          if (!o) closePdfPreview();
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{t('prescriptions.dialog.pdfPreview.title')}</DialogTitle>
          </DialogHeader>
          {!pdfPreviewUrl ? (
            <div className="flex h-[75vh] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground/60" />
            </div>
          ) : (
            <iframe
              src={pdfPreviewUrl}
              className="w-full h-[75vh] rounded"
              title={t('prescriptions.dialog.pdfPreview.title')}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={emailModalVisible} onOpenChange={setEmailModalVisible}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('prescriptions.dialog.email.title')}</DialogTitle>
          </DialogHeader>
          <p>
            {t('prescriptions.dialog.email.confirmQuestion')}{' '}
            <strong>{selectedPrescription && getPatient(selectedPrescription)?.name}</strong>?
          </p>
          <p className="text-muted-foreground text-sm mt-2">
            {t('prescriptions.dialog.email.hint')}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEmailModalVisible(false)}>
              {t('prescriptions.dialog.cancel')}
            </Button>
            <Button onClick={handleSendEmail}>
              {t('prescriptions.dialog.email.sendButton')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bularioDetailVisible} onOpenChange={setBularioDetailVisible}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{bularioDetail?.title ?? t('prescriptions.dialog.bulario.defaultTitle')}</DialogTitle>
          </DialogHeader>
          {bularioDetailLoading && (
            <div className="flex justify-center py-8">
              <Loader2 className="animate-spin w-6 h-6 text-muted-foreground/60" />
            </div>
          )}
          {!bularioDetailLoading && bularioDetail && (
            <div className="max-h-[60vh] overflow-y-auto">
              {bularioDetail.subtitle && <p className="text-muted-foreground mb-2">{bularioDetail.subtitle}</p>}
              {/* link externo removido */}
              {bularioDetail.details?.length ? (
                bularioDetail.details.map((section, idx) => (
                  <div key={idx} className="mb-3">
                    <h4 className="font-semibold text-primary text-sm mb-1">{section.title}</h4>
                    <div className="border rounded divide-y text-sm">
                      {section.data?.map((entry, i) => (
                        <div key={i} className="grid grid-cols-3 px-3 py-2">
                          <span className="font-medium text-muted-foreground">{entry.title ?? '—'}</span>
                          <span className="col-span-2">{entry.data || '—'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground">{t('prescriptions.dialog.bulario.noDetails')}</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={signatureModalVisible} onOpenChange={closeSignatureModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('prescriptions.dialog.signature.title')}</DialogTitle>
          </DialogHeader>

          {signatureLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="animate-spin w-6 h-6 text-muted-foreground/60" />
            </div>
          ) : signatureStatus?.status === 'SIGNED' ? (
            <div className="space-y-4">
              {(() => {
                const model = inferLegalModel(signatureStatus);
                const modelInfo = LEGAL_MODEL_OPTIONS.find((o) => o.value === model);
                return (
                  <div className="rounded-lg border border-emerald-200 dark:border-state-success-fg/30 bg-emerald-50 dark:bg-state-success-bg p-4 text-emerald-800 dark:text-state-success-fg">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5" />
                      <span className="font-semibold">{t('prescriptions.dialog.signature.valid')}</span>
                    </div>
                    {modelInfo && (
                      <p className="text-sm mt-1">
                        {t(`prescriptions.dialog.signature.legalModels.${modelInfo.value}.label`)}
                        {signatureStatus.serial_number
                          ? t('prescriptions.dialog.signature.serialNumberSuffix', {
                              number: signatureStatus.serial_number,
                            })
                          : ''}
                      </p>
                    )}
                    {signatureStatus.signed_at && (
                      <p className="text-xs mt-1 text-emerald-700 dark:text-state-success-fg">
                        {t('prescriptions.dialog.signature.signedAt', {
                          date: new Date(signatureStatus.signed_at).toLocaleString('pt-BR'),
                        })}
                      </p>
                    )}
                  </div>
                );
              })()}

              {signatureStatus.verification_url && (
                <div className="flex flex-col items-center gap-2 rounded-lg border p-4">
                  {/* A câmera precisa da margem branca em volta do código. */}
                  <div className="rounded-md dark:bg-white dark:p-3">
                    <QRCode value={signatureStatus.verification_url} size={160} />
                  </div>
                  <p className="text-xs text-muted-foreground text-center break-all">
                    {signatureStatus.verification_url}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {signatureStatus.public_token && (
                  <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">{t('prescriptions.dialog.signature.pharmacyTokenLabel')}</p>
                      <p className="font-mono">{signatureStatus.public_token}</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon" aria-label={t('a11y.copy')}
                      className="p-0"
                      onClick={() => handleCopy(signatureStatus.public_token!)}
                    >
                      <Copy className="w-4 h-4" />
                    </Button>
                  </div>
                )}
                {signatureStatus.private_code && (
                  <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">{t('prescriptions.dialog.signature.guardianCodeLabel')}</p>
                      <p className="font-mono">{signatureStatus.private_code}</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon" aria-label={t('a11y.copy')}
                      className="p-0"
                      onClick={() => handleCopy(signatureStatus.private_code!)}
                    >
                      <Copy className="w-4 h-4" />
                    </Button>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={handleDownloadSignedPdf}
                  disabled={!!signaturePrescriptionId && !!pdfPending[signaturePrescriptionId]}
                >
                  {signaturePrescriptionId && pdfPending[signaturePrescriptionId] ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 mr-2" />
                  )}
                  {t('prescriptions.dialog.signature.downloadSignedPdfButton')}
                </Button>
                {!revokeFormOpen && (
                  <Button
                    type="button"
                    variant="destructive"
                    className="flex-1"
                    onClick={() => setRevokeFormOpen(true)}
                  >
                    {t('prescriptions.dialog.signature.revokeButton')}
                  </Button>
                )}
              </div>

              {revokeFormOpen && (
                <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                  <Label className="text-sm">{t('prescriptions.dialog.signature.revokeReasonLabel')}</Label>
                  <Textarea
                    rows={3}
                    maxLength={500}
                    value={revokeReason}
                    onChange={(e) => setRevokeReason(e.target.value)}
                    placeholder={t('prescriptions.dialog.signature.revokeReasonPlaceholder')}
                  />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setRevokeFormOpen(false)}>
                      {t('prescriptions.dialog.cancel')}
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={!revokeReason.trim() || revokeMutation.isPending}
                      onClick={handleRevoke}
                    >
                      {revokeMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}{' '}
                      {t('prescriptions.dialog.signature.confirmRevokeButton')}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : signatureStatus?.status === 'REVOKED' ? (
            <div className="rounded-lg border border-red-200 dark:border-state-danger-fg/30 bg-red-50 dark:bg-state-danger-bg p-4 text-red-700 dark:text-state-danger-fg">
              <div className="flex items-center gap-2">
                <ShieldX className="w-5 h-5" />
                <span className="font-semibold">{t('prescriptions.dialog.signature.revokedTitle')}</span>
              </div>
              {signatureStatus.revoked_at && (
                <p className="text-xs mt-1">
                  {t('prescriptions.dialog.signature.revokedAt', {
                    date: new Date(signatureStatus.revoked_at).toLocaleString('pt-BR'),
                  })}
                </p>
              )}
              {signatureStatus.revoke_reason && <p className="text-sm mt-2">{signatureStatus.revoke_reason}</p>}
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <Label className="text-sm font-medium">{t('prescriptions.dialog.signature.modelLabel')}</Label>
                <div className="mt-2 space-y-2">
                  {LEGAL_MODEL_OPTIONS.map((opt) => (
                    <label
                      key={opt.value}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors ${
                        legalModel === opt.value ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="legal_model"
                        className="mt-1 accent-primary w-4 h-4"
                        checked={legalModel === opt.value}
                        onChange={() => setLegalModel(opt.value)}
                      />
                      <div>
                        <p className="font-medium">
                          {t(`prescriptions.dialog.signature.legalModels.${opt.value}.label`)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t(`prescriptions.dialog.signature.legalModels.${opt.value}.legalBasis`)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t(`prescriptions.dialog.signature.legalModels.${opt.value}.vias`)}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {legalModel === 'SIMPLE' && (
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-primary w-4 h-4"
                    checked={isHumanAntibacterial}
                    onChange={(e) => setIsHumanAntibacterial(e.target.checked)}
                  />
                  {t('prescriptions.dialog.signature.humanAntibacterialLabel')}
                </label>
              )}

              <MetodoAssinaturaSelector
                icp={icpStatus}
                metodo={metodo}
                onMetodo={(m) => {
                  setMetodo(m);
                  setErroIcp(null);
                }}
                psc={psc}
                onPsc={setPscEscolhido}
                onEncerrarSessao={() => encerrarSessaoIcp.mutate()}
                encerrando={encerrarSessaoIcp.isPending}
              />

              {erroIcp && (
                <ErroIcpBox erro={erroIcp}>
                  {erroIcp.code === 'ICP_RESULTADO_INDETERMINADO' && (
                    <Button type="button" variant="destructive" size="sm" onClick={descartarEAssinar}>
                      {t('prescriptions.dialog.signature.icp.discardAndSign')}
                    </Button>
                  )}
                </ErroIcpBox>
              )}

              {sipeagroMissing && (
                <div className="rounded-lg border border-amber-300 dark:border-state-warning-fg/30 bg-amber-50 dark:bg-state-warning-bg p-3 text-sm text-amber-800 dark:text-state-warning-fg">
                  {t('prescriptions.dialog.signature.sipeagroMissingText')}{' '}
                  <Link href="/profile" className="font-medium underline">
                    {t('prescriptions.dialog.signature.goToProfileLink')}
                  </Link>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => closeSignatureModal(false)}>
                  {t('prescriptions.dialog.cancel')}
                </Button>
                <Button
                  type="button"
                  disabled={sipeagroMissing || signMutation.isPending || autorizarIcp.isPending || (!!icp && !psc)}
                  onClick={() => void handleSign()}
                >
                  {(signMutation.isPending || autorizarIcp.isPending) && (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  )}{' '}
                  {precisaAutorizar
                    ? t('prescriptions.dialog.signature.icp.authorizeAndSign')
                    : t('prescriptions.dialog.signature.signButton')}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function PrescriptionsPage() {
  const { t } = useTranslation();
  return (
    <Suspense fallback={<div className="p-6">{t('prescriptions.loading')}</div>}>
      <PrescriptionsContent />
    </Suspense>
  );
}
