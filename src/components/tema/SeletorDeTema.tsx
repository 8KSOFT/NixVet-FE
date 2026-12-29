'use client';

import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  TEMAS,
  TEMA_PADRAO,
  assinarTema,
  isTema,
  lerTema,
  podeEscolherTema,
  salvarTema,
  type Tema,
} from '@/lib/tema';

const temaNoServidor = (): Tema => TEMA_PADRAO;

/** Claro, Escuro ou Sistema, dentro do menu do usuário. */
export function SeletorDeTema({ papel }: { papel: string | null }) {
  const { t } = useTranslation('common');
  const tema = useSyncExternalStore(assinarTema, lerTema, temaNoServidor);

  if (!podeEscolherTema(papel)) return null;

  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>{t('theme.label')}</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={tema}
        onValueChange={(valor) => {
          if (isTema(valor)) salvarTema(valor);
        }}
      >
        {TEMAS.map((opcao) => (
          // preventDefault: o menu fica aberto para a pessoa comparar os temas.
          <DropdownMenuRadioItem key={opcao} value={opcao} onSelect={(e) => e.preventDefault()}>
            {t(`theme.${opcao}`)}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}
