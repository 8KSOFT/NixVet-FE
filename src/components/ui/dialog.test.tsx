import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Dialog, DialogContent, DialogTitle } from './dialog';

function classesDoModal(className?: string): string[] {
  render(
    <Dialog open>
      <DialogContent className={className}>
        <DialogTitle>Artigo</DialogTitle>
      </DialogContent>
    </Dialog>,
  );
  return screen.getByRole('dialog').className.split(/\s+/);
}

// PV-220/223: no desktop o base traz `md:max-h-none md:overflow-visible`, e um
// `max-h-*` sem `md:` passado pela tela só vale no celular. Modal alto (artigo
// da Ajuda) passava da janela sem rolar. Nem `md:max-h-*` basta: o twMerge
// mantém as duas classes e quem ganha é a ordem do CSS gerado. Por isso a tela
// usa `!` (important), como o DashboardCreateFormDialog.
describe('DialogContent: altura no desktop', () => {
  it('sem className, o desktop não limita a altura (comportamento base)', () => {
    const c = classesDoModal();
    expect(c).toContain('md:max-h-none');
    expect(c).toContain('md:overflow-visible');
  });

  it('sem `!`, a classe da tela não substitui a do base (por isso o `!`)', () => {
    const c = classesDoModal('md:max-h-[85dvh] md:overflow-y-auto');
    expect(c).toContain('md:max-h-none');
    expect(c).toContain('md:overflow-visible');
  });

  it('com `!`, a altura e a rolagem da tela chegam ao elemento', () => {
    const c = classesDoModal('md:max-h-[85dvh]! md:overflow-y-auto! md:max-w-2xl');
    expect(c).toContain('md:max-h-[85dvh]!');
    expect(c).toContain('md:overflow-y-auto!');
    expect(c).toContain('md:max-w-2xl');
  });

  it('no celular continua o bottom sheet com rolagem', () => {
    const c = classesDoModal('md:max-h-[85dvh]! md:overflow-y-auto!');
    expect(c).toContain('max-h-[85dvh]');
    expect(c).toContain('overflow-y-auto');
  });
});
