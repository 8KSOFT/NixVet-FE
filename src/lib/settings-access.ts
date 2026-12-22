/**
 * Que chave de menu cada rota de `/settings` exige.
 *
 * Produtos e Equipe moram dentro de Configurações, mas têm chave própria:
 * recepção, estagiário e veterinário têm `products` sem ter `settings`
 * (backend `core/rbac/permissions.ts`). Por isso a chave da rota específica
 * vale sozinha, e `settings` só é exigida no resto.
 */
export function chaveExigidaEmSettings(caminho: string): string {
  if (caminho.startsWith('/settings/produtos')) return 'products';
  if (caminho.startsWith('/settings/team') || caminho.startsWith('/settings/specialties')) return 'team';
  return 'settings';
}

export function podeAcessarSettings(caminho: string, menu: ReadonlySet<string>): boolean {
  return menu.has(chaveExigidaEmSettings(caminho));
}
