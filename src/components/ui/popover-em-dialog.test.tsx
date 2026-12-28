import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

/**
 * O Dialog põe `pointer-events: none` no body e o Popover se declara clicável
 * por cima, mas só se os dois usarem a MESMA cópia de
 * `@radix-ui/react-dismissable-layer` (o registro de camadas é um Context do
 * módulo). De 23/09 a 28/12/2026 o lockfile tinha 10 cópias e o clique na lista
 * do `PacienteBusca` dentro de um modal caía no campo de trás. Quem segura isso
 * é o override de `@radix-ui/react-dialog` no package.json: ao subir o
 * `radix-ui`, atualize o override para a versão que ele pedir.
 */
describe('Popover dentro de Dialog', () => {
  it('a lista recebe o clique', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Agendar</DialogTitle>
          <DialogDescription>Consulta</DialogDescription>
          <Popover open>
            <PopoverTrigger>Paciente</PopoverTrigger>
            <PopoverContent data-testid="lista">Rex</PopoverContent>
          </Popover>
        </DialogContent>
      </Dialog>,
    );
    expect(document.body.style.pointerEvents).toBe('none');
    expect(screen.getByTestId('lista').style.pointerEvents).toBe('auto');
  });
});
