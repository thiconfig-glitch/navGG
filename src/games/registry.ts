import { lazy } from 'react';
import type { GameEntry } from '../types/game';

const BugGGame = lazy(() => import('./bugg/BugGGame'));

export const BUILTIN_GAMES: GameEntry[] = [
  {
    id: 'bugg',
    title: 'BugG',
    subtitle: 'Tactical FPS 3D • Estilo CS / Point Blank',
    description:
      'Combate tático em primeira pessoa com gráficos WebGL2, iluminação dinâmica, sombras em tempo real, 3 armas (AK-47, AWP Sniper com mira e Desert Eagle), bots com IA e modo Online P2P por sala para jogar com amigos.',
    category: 'FPS / Tiro',
    tags: ['3D WebGL', 'Multiplayer Online', 'Bots IA', '60 FPS'],
    accentColor: '#ff5a1f',
    thumbnailGradient: 'linear-gradient(135deg, #1b1f2a 0%, #3b1c12 55%, #ff5a1f 100%)',
    featured: true,
    isOnline: true,
    is3D: true,
    kind: 'native',
    component: BugGGame,
    controls: [
      { key: 'W A S D', action: 'Movimentar' },
      { key: 'Mouse', action: 'Mirar (Pointer Lock)' },
      { key: 'Click Esq', action: 'Atirar' },
      { key: 'Click Dir', action: 'Mira / Zoom AWP' },
      { key: '1 / 2 / 3', action: 'AK-47 / AWP / Deagle' },
      { key: '4 / G', action: 'Granada HE' },
      { key: 'R', action: 'Recarregar' },
      { key: 'Espaço', action: 'Pular' },
      { key: 'Shift', action: 'Andar devagar (precisão)' },
      { key: 'Tab', action: 'Placar (Scoreboard)' },
    ],
  },
];

const CUSTOM_GAMES_KEY = 'navgame_custom_games_v1';

export function loadCustomGames(): GameEntry[] {
  try {
    const raw = localStorage.getItem(CUSTOM_GAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<{
      id: string;
      title: string;
      subtitle: string;
      iframeUrl: string;
      category?: GameEntry['category'];
    }>;
    return parsed.map((item) => ({
      id: item.id,
      title: item.title,
      subtitle: item.subtitle || 'Jogo Externo / Embed',
      description: `Jogo adicionado manualmente ao seu catálogo (${item.iframeUrl}).`,
      category: item.category ?? 'Externos',
      tags: ['Externo', 'Iframe'],
      accentColor: '#38bdf8',
      thumbnailGradient: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 60%, #38bdf8 100%)',
      kind: 'iframe',
      iframeUrl: item.iframeUrl,
      controls: [{ key: 'Mouse / Teclado', action: 'Controles do jogo carregado' }],
    }));
  } catch {
    return [];
  }
}

export function saveCustomGame(input: {
  title: string;
  subtitle: string;
  iframeUrl: string;
}): GameEntry[] {
  const existing = loadCustomGames();
  const id = `custom-${Date.now()}`;
  const next = [
    ...existing,
    {
      id,
      title: input.title.trim(),
      subtitle: input.subtitle.trim() || 'Jogo HTML5 / WebGL',
      iframeUrl: input.iframeUrl.trim(),
      category: 'Externos' as const,
    },
  ];
  localStorage.setItem(
    CUSTOM_GAMES_KEY,
    JSON.stringify(
      next.map((g) => ({
        id: g.id,
        title: g.title,
        subtitle: g.subtitle,
        iframeUrl: g.iframeUrl,
        category: g.category,
      }))
    )
  );
  return loadCustomGames();
}

export function removeCustomGame(id: string): GameEntry[] {
  const next = loadCustomGames().filter((g) => g.id !== id);
  localStorage.setItem(
    CUSTOM_GAMES_KEY,
    JSON.stringify(
      next.map((g) => ({
        id: g.id,
        title: g.title,
        subtitle: g.subtitle,
        iframeUrl: g.iframeUrl,
        category: g.category,
      }))
    )
  );
  return next;
}
