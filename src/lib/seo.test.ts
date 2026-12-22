import { describe, expect, it } from 'vitest';
import { ROTAS_PROTEGIDAS } from './portao-sessao';
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  OG_BASE,
  PAGINAS_PUBLICAS,
  ROBOTS_ALLOW,
  ROBOTS_DISALLOW,
  SITE_URL,
  TWITTER_BASE,
} from './seo';

/** Como Google e Bing decidem (RFC 9309): vence a regra mais longa; empate, Allow. */
function rastreavel(path: string): boolean {
  const maisLonga = (regras: string[]) =>
    Math.max(-1, ...regras.filter((r) => path.startsWith(r)).map((r) => r.length));
  return maisLonga(ROBOTS_ALLOW) >= maisLonga(ROBOTS_DISALLOW);
}

describe('robots', () => {
  it('toda página pública do sitemap pode ser rastreada', () => {
    for (const { path } of PAGINAS_PUBLICAS) expect(rastreavel(path), path).toBe(true);
  });
  it('bloqueia a raiz de cada rota logada, não só o que vem depois da barra', () => {
    for (const rota of ROTAS_PROTEGIDAS) {
      expect(rastreavel(`/${rota}`), `/${rota}`).toBe(false);
      expect(rastreavel(`/${rota}/qualquer`), `/${rota}/qualquer`).toBe(false);
      expect(rastreavel(`/${rota}?aba=1`), `/${rota}?aba=1`).toBe(false);
    }
  });
  it('/termos fica bloqueado sem levar junto /termos-servicos-aplicativo', () => {
    expect(rastreavel('/termos')).toBe(false);
    expect(rastreavel('/termos-servicos-aplicativo')).toBe(true);
  });
  it('fluxos de token e recuperação de senha ficam fora', () => {
    expect(rastreavel('/convite/abc')).toBe(false);
    expect(rastreavel('/verificar/abc')).toBe(false);
    expect(rastreavel('/esqueci-senha')).toBe(false);
  });
});

describe('seo', () => {
  it('a imagem de compartilhamento é 1200x630 em PNG (WebP é irregular nos rastreadores)', () => {
    const [img] = OG_BASE.images;
    expect(img).toMatchObject({ width: 1200, height: 630 });
    expect(img.url).toMatch(/\.png$/);
    expect(TWITTER_BASE.images).toEqual([img.url]);
  });
  it('a marca é NixVet e o site é o domínio de produção', () => {
    expect(OG_BASE.siteName).toBe('NixVet');
    expect(SITE_URL).toBe('https://nixvetapp.com.br');
    expect(`${DEFAULT_TITLE} ${DEFAULT_DESCRIPTION}`).toMatch(/veterin/i);
  });
  it('título e descrição não ficam vazios nem passam do que o buscador mostra', () => {
    expect(DEFAULT_TITLE.length).toBeGreaterThan(10);
    expect(DEFAULT_TITLE.length).toBeLessThanOrEqual(70);
    expect(DEFAULT_DESCRIPTION.length).toBeLessThanOrEqual(200);
  });
});
