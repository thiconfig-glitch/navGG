import type { ComponentType, LazyExoticComponent } from 'react';

export type GameCategory = 'FPS / Tiro' | 'Multiplayer' | '3D' | 'Arcade' | 'Externos';

export interface ControlHint {
  key: string;
  action: string;
}

export interface GameEntry {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  category: GameCategory;
  tags: string[];
  accentColor: string;
  thumbnailGradient: string;
  featured?: boolean;
  isOnline?: boolean;
  is3D?: boolean;
  kind: 'native' | 'iframe';
  component?: LazyExoticComponent<ComponentType<{ onExit?: () => void }>>;
  iframeUrl?: string;
  controls: ControlHint[];
}
