'use client';

import { useRef, useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCreateConsultationMutation } from '@/hooks/apiHooks/useConsultations';
import { useCreateHospitalizationMutation } from '@/hooks/apiHooks/useHospitalizations';
import { useConvertBudgetMutation } from '@/hooks/apiHooks/useBudgets';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import type { Budget, BudgetType } from '@/app/types/budget';

const DURACAO_CONSULTA_MIN = 30;
const DESTINO = { procedure: 'consultation', hospitalization: 'hospitalization' } as const;
type Destino = (typeof DESTINO)[BudgetType];

interface Props {
  budget: Budget;
  veterinarians: { id: string; name: string }[];
  onClose: () => void;
}

export function ConverterOrcamentoDialog({ budget, veterinarians, onClose }: Props) {
  const { t } = useTranslation();
  const createConsultation = useCreateConsultationMutation();
  const createHospitalization = useCreateHospitalizationMutation();
  const convert = useConvertBudgetMutation();
  const [destino, setDestino] = useState<Destino>(DESTINO[budget.type as BudgetType] ?? 'consultation');
  const [quando, setQuando] = useState('');
  const [veterinarianId, setVeterinarianId] = useState(budget.veterinarian?.id ?? '');
  const [motivo, setMotivo] = useState(budget.items.map((i) => i.description).join(', '));
  const [saving, setSaving] = useState(false);
  // Se a criação passar e a conversão falhar, a nova tentativa não duplica o atendimento.
  const criado = useRef<{ id: string; destino: Destino } | null>(null);

  const handleConvert = async () => {
    if (!quando || !veterinarianId || (destino === 'hospitalization' && !motivo.trim())) {
      toast.error(t('financeiroOrcamentos.convertFillError'));
      return;
    }
    setSaving(true);
    try {
      if (!criado.current) {
        const inicio = new Date(quando);
        const atendimento =
          destino === 'consultation'
            ? await createConsultation.mutateAsync({
                patient_id: budget.patient.id,
                veterinarian_id: veterinarianId,
                consultation_date: inicio.toISOString(),
                start_time: inicio.toISOString(),
                end_time: new Date(inicio.getTime() + DURACAO_CONSULTA_MIN * 60_000).toISOString(),
                price: budget.summary?.total ?? 0,
                observations: motivo,
              })
            : await createHospitalization.mutateAsync({
                patient_id: budget.patient.id,
                veterinarian_id: veterinarianId,
                reason: motivo.trim(),
                admission_date: inicio.toISOString(),
                payment_source: budget.summary?.plan_coverage ? 'health_plan' : 'particular',
                daily_rate: 0,
              });
        criado.current = { id: (atendimento as { id: string }).id, destino };
      }
      await convert.mutateAsync({
        id: budget.id,
        converted_to_id: criado.current.id,
        converted_to_type: criado.current.destino,
      });
      toast.success(t('financeiroOrcamentos.convertSuccess'));
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('financeiroOrcamentos.convertError')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('financeiroOrcamentos.convertTitle')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>{t('financeiroOrcamentos.convertTarget')}</Label>
            <Select value={destino} onValueChange={(v: Destino) => setDestino(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="consultation">{t('financeiroOrcamentos.targetConsultation')}</SelectItem>
                <SelectItem value="hospitalization">{t('financeiroOrcamentos.typeHospitalization')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="convert-when">{t('financeiroOrcamentos.convertWhen')}</Label>
            <Input id="convert-when" type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>{t('financeiroOrcamentos.veterinarian')}</Label>
            <Select value={veterinarianId} onValueChange={setVeterinarianId}>
              <SelectTrigger>
                <SelectValue placeholder={t('financeiroOrcamentos.selectPlaceholder')} />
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
          <div className="space-y-1">
            <Label htmlFor="convert-reason">{t('financeiroOrcamentos.convertReason')}</Label>
            <Input id="convert-reason" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={onClose}>
              {t('financeiroOrcamentos.back')}
            </Button>
            <Button onClick={handleConvert} disabled={saving}>
              {t('financeiroOrcamentos.convertButton')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
