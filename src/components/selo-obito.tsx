'use client';

import { useTranslation } from '@/hooks/useTranslation';
import { formatDateBr } from '@/lib/datetime-br';

/** Selo ao lado do nome do paciente falecido, com a data na dica. Não mostra nada para paciente vivo. */
export function SeloObito({ data }: { data?: string | null }) {
  const { t } = useTranslation();
  if (!data) return null;
  return (
    <span
      title={t('patients.deceasedSince', { date: formatDateBr(data) })}
      className="shrink-0 rounded-full border border-border-strong bg-muted px-2 py-0.5 text-xs font-medium text-foreground"
    >
      {t('patients.deceasedBadge')}
    </span>
  );
}
