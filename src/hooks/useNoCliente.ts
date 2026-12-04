'use client';

import { useSyncExternalStore } from 'react';

const semAssinatura = () => () => undefined;

/**
 * `false` no servidor e durante a hidratação; `true` logo depois, já no cliente.
 *
 * Para decidir o que renderizar a partir de dado que só existe no cliente ou que
 * chega por requisição (permissões, resposta de query). Se a resposta chegar antes
 * de a hidratação terminar (comum no `next dev`, e em aparelho lento), o HTML do
 * servidor (que mostra o "carregando") diverge do primeiro render do cliente e o
 * React descarta a árvore com erro de hidratação. Com este gate os dois primeiros
 * renders são iguais. Sem `useState` + `useEffect`: o lint de efeitos acusa e o
 * resultado é o mesmo.
 */
export function useNoCliente(): boolean {
  return useSyncExternalStore(
    semAssinatura,
    () => true,
    () => false,
  );
}
