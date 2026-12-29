// Cores dos nós do editor. Vão em `style` e em prop do React Flow, por isso não
// são classes: o par do escuro fica aqui e o tema-contraste.test.ts mede o contraste.
export const NODE_COLORS: Record<string, string> = {
  trigger: '#7fa48e', // brand-green / primary
  condition: '#d4af37', // brand-gold
  action: '#0e1e2f', // brand-deep
  end: '#dc2626', // destructive
};

// No escuro o azul-marinho da ação some no fundo e o vermelho perde leitura.
export const NODE_COLORS_ESCURO: Record<string, string> = {
  ...NODE_COLORS,
  action: '#8fb8de',
  end: '#f87171',
};

export const NODE_TEXT_COLORS: Record<string, string> = {
  trigger: '#fff',
  condition: '#1a1200',
  action: '#fff',
  end: '#fff',
};

export const NODE_TEXT_COLORS_ESCURO: Record<string, string> = {
  trigger: '#06281c',
  condition: '#1a1200',
  action: '#0e1e2f',
  end: '#3d0a0a',
};
