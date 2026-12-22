import { describe, expect, it } from 'vitest';
import { podeAcessarSettings } from './settings-access';

// Chaves como o backend entrega em /access-control/me (core/rbac/permissions.ts).
const veterinario = new Set(['dashboard', 'patients', 'products', 'help']);
const recepcao = new Set(['dashboard', 'patients', 'products', 'balcao', 'help']);
const admin = new Set(['dashboard', 'settings', 'products', 'team']);
const semProdutos = new Set(['dashboard', 'settings']);

describe('podeAcessarSettings (PV-190)', () => {
  it('veterinário e recepção abrem Produtos sem ter a chave settings', () => {
    expect(podeAcessarSettings('/settings/produtos', veterinario)).toBe(true);
    expect(podeAcessarSettings('/settings/produtos', recepcao)).toBe(true);
    expect(podeAcessarSettings('/settings/produtos/123', recepcao)).toBe(true);
  });

  it('sem settings, o resto de Configurações continua fechado', () => {
    expect(podeAcessarSettings('/settings', veterinario)).toBe(false);
    expect(podeAcessarSettings('/settings/billing', recepcao)).toBe(false);
    expect(podeAcessarSettings('/settings/team', veterinario)).toBe(false);
    expect(podeAcessarSettings('/settings/specialties', recepcao)).toBe(false);
  });

  it('ter settings não basta para Produtos nem Equipe', () => {
    expect(podeAcessarSettings('/settings/produtos', semProdutos)).toBe(false);
    expect(podeAcessarSettings('/settings/team', semProdutos)).toBe(false);
  });

  it('admin abre tudo', () => {
    for (const p of ['/settings', '/settings/hours', '/settings/produtos', '/settings/team', '/settings/specialties']) {
      expect(podeAcessarSettings(p, admin)).toBe(true);
    }
  });
});
