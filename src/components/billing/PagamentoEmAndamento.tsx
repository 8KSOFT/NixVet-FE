'use client';

import React from 'react';
import { CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import { useTranslation } from '@/hooks/useTranslation';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';

interface Props {
  url: string;
  /** A aba abriu sozinha; `false` quando o navegador bloqueou. */
  abriu: boolean;
  confirmado: boolean;
  aoFechar: () => void;
}

/** O que fica na janela enquanto o checkout do Asaas está em outra aba. */
export function PagamentoEmAndamento({ url, abriu, confirmado, aoFechar }: Props) {
  const { t } = useTranslation('common');
  const titulo = confirmado ? 'confirmedTitle' : abriu ? 'title' : 'blocked';

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {confirmado ? (
        <CheckCircle2 className="size-10 text-green-500 dark:text-state-success-fg" aria-hidden />
      ) : (
        <Loader2 className="size-10 animate-spin text-primary" aria-hidden />
      )}
      <DialogTitle role="status">{t(`billingUpgrade.waiting.${titulo}`)}</DialogTitle>
      <DialogDescription>{t(`billingUpgrade.waiting.${confirmado ? 'confirmedHint' : 'hint'}`)}</DialogDescription>
      <div className="flex w-full flex-col gap-2">
        {!confirmado && (
          <Button asChild variant={abriu ? 'outline' : 'default'}>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-2 size-4" aria-hidden />
              {t('billingUpgrade.waiting.open')}
            </a>
          </Button>
        )}
        <Button type="button" variant={confirmado ? 'default' : 'ghost'} onClick={aoFechar}>
          {t(`billingUpgrade.waiting.${confirmado ? 'done' : 'close'}`)}
        </Button>
      </div>
    </div>
  );
}
