'use client';

import { useTranslation } from '@/hooks/useTranslation';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSpecialtiesQuery } from '@/hooks/apiHooks/useSpecialties';

const NENHUMA = '__none__';

/**
 * Campo de especialidade do usuário. Sem catálogo na clínica (ou sem permissão
 * para lê-lo) continua sendo texto livre, como sempre foi; com catálogo vira
 * lista, porque a API só aceita valores dele.
 */
export function SpecialtyField({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string | undefined;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const { data: catalogo = [] } = useSpecialtiesQuery();
  const atual = value ?? '';

  if (catalogo.length === 0) {
    return <Input id={id} value={atual} onChange={(e) => onChange(e.target.value)} />;
  }

  const noCatalogo = catalogo.some((s) => s.name.toLowerCase() === atual.toLowerCase());
  return (
    <div className="space-y-1">
      <Select
        value={noCatalogo ? (catalogo.find((s) => s.name.toLowerCase() === atual.toLowerCase())?.name ?? '') : ''}
        onValueChange={(v) => onChange(v === NENHUMA ? '' : v)}
      >
        <SelectTrigger id={id}>
          <SelectValue placeholder={t('specialties.field.placeholder')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NENHUMA}>{t('specialties.field.none')}</SelectItem>
          {catalogo.map((s) => (
            <SelectItem key={s.id} value={s.name}>
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {atual && !noCatalogo && (
        <p className="text-xs text-amber-700 dark:text-state-warning-fg">{t('specialties.field.notInList', { value: atual })}</p>
      )}
    </div>
  );
}
