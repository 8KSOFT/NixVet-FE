'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { useTutorPickerQuery, useTutorQuery } from '@/hooks/apiHooks/useTutors';
import type { Tutor } from '@/app/types/tutor';
import { cn } from '@/lib/utils';

/**
 * Seletor de responsável com busca no servidor (nome ou CPF), 20 por vez.
 *
 * Os filtros e formulários usavam um `Select` com a lista COMPLETA de
 * responsáveis, em páginas de 50. Acima de ~1.500 cadastros isso passava das 30
 * requisições em 10 s que a API aceita e a lista vinha vazia (PV-226). Mesmo
 * desenho do `PacienteBusca`.
 *
 * Quando já abre com um responsável (edição, cadastro recém-criado), o nome vem
 * de `GET /tutors/:id`.
 */
export function ResponsavelBusca({
  value,
  onChange,
  placeholder,
  opcaoVazia,
  disabled,
  className,
}: {
  value: string | null | undefined;
  /** `''` quando a pessoa escolhe a `opcaoVazia`. */
  onChange: (id: string) => void;
  placeholder?: ReactNode;
  /** Rótulo da opção que limpa a escolha ("Todos", "Sem responsável"). Sem ele, não há como limpar. */
  opcaoVazia?: string;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState('');
  const [termoDebounced, setTermoDebounced] = useState('');
  const [escolhido, setEscolhido] = useState<Pick<Tutor, 'id' | 'name'> | null>(null);

  // 250 ms: uma requisição por pausa na digitação, não por tecla.
  useEffect(() => {
    const id = setTimeout(() => setTermoDebounced(termo), 250);
    return () => clearTimeout(id);
  }, [termo]);

  const { data: resultados = [], isFetching, isError } = useTutorPickerQuery(termoDebounced, aberto);

  // Valor que chegou de fora e não é o que foi escolhido aqui.
  const { data: detalhe, isError: semDetalhe } = useTutorQuery(value && escolhido?.id !== value ? value : null);

  let rotulo: ReactNode = null;
  if (value) {
    if (escolhido?.id === value) rotulo = escolhido.name;
    else if (detalhe) rotulo = detalhe.name;
    else rotulo = semDetalhe ? t('tutorPicker.empty') : t('tutorPicker.loading');
  }

  const escolher = (tutor: Pick<Tutor, 'id' | 'name'> | null) => {
    setEscolhido(tutor);
    onChange(tutor?.id ?? '');
    setAberto(false);
    setTermo('');
  };

  return (
    <Popover
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (!o) setTermo('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={aberto}
          disabled={disabled}
          className={cn('h-10 w-full min-w-0 shrink justify-between font-normal', className)}
        >
          <span className={cn('min-w-0 truncate', !value && 'text-muted-foreground')}>
            {rotulo ?? placeholder ?? t('tutorPicker.placeholder')}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
        {/* `shouldFilter={false}`: quem filtra é o servidor. */}
        <Command shouldFilter={false}>
          <CommandInput value={termo} onValueChange={setTermo} placeholder={t('tutorPicker.searchPlaceholder')} />
          <CommandList>
            {/* Sem CommandEmpty: com a `opcaoVazia` na lista, o cmdk nunca a considera vazia. */}
            {resultados.length === 0 && (
              <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted-foreground" role="status">
                {isFetching ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    {t('tutorPicker.loading')}
                  </>
                ) : (
                  t(isError ? 'tutorPicker.error' : 'tutorPicker.empty')
                )}
              </div>
            )}
            <CommandGroup>
              {opcaoVazia && !termo.trim() && (
                <CommandItem value="_vazio" onSelect={() => escolher(null)}>
                  <Check className={cn('size-4', value ? 'opacity-0' : 'opacity-100')} />
                  {opcaoVazia}
                </CommandItem>
              )}
              {resultados.map((tutor) => (
                <CommandItem key={tutor.id} value={tutor.id} onSelect={() => escolher(tutor)}>
                  <Check className={cn('size-4', value === tutor.id ? 'opacity-100' : 'opacity-0')} />
                  <span className="truncate">{tutor.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
