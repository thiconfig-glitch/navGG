import { Suspense, useRef, useState } from 'react';
import { ArrowLeft, Maximize2, Minimize2, Keyboard, Wifi, Box } from 'lucide-react';
import type { GameEntry } from '../types/game';

interface GamePlayerViewProps {
  game: GameEntry;
  onBack: () => void;
}

export function GamePlayerView({ game, onBack }: GamePlayerViewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      await stageRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const NativeComponent = game.component;

  return (
    <div className="player-view">
      <div className="player-topbar">
        <div className="player-topbar-left">
          <button className="btn-secondary" onClick={onBack}>
            <ArrowLeft size={16} />
            Voltar ao Portal
          </button>
          <div className="player-title-wrap">
            <h1>{game.title}</h1>
            <span className="player-subtitle">{game.subtitle}</span>
          </div>
        </div>

        <div className="player-topbar-right">
          {game.is3D && (
            <span className="badge badge-3d">
              <Box size={13} /> 3D WebGL
            </span>
          )}
          {game.isOnline && (
            <span className="badge badge-online">
              <Wifi size={13} /> Online P2P
            </span>
          )}
          <button className="btn-secondary" onClick={toggleFullscreen}>
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            {isFullscreen ? 'Sair Tela Cheia' : 'Tela Cheia'}
          </button>
        </div>
      </div>

      <div className="player-stage" ref={stageRef}>
        {game.kind === 'native' && NativeComponent ? (
          <Suspense
            fallback={
              <div className="stage-loading">
                <div className="spinner" />
                <p>Carregando motor 3D de {game.title}...</p>
              </div>
            }
          >
            <NativeComponent onExit={onBack} />
          </Suspense>
        ) : (
          <iframe
            src={game.iframeUrl}
            title={game.title}
            className="game-iframe"
            allow="fullscreen; pointer-lock; autoplay; gamepad"
            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups"
          />
        )}
      </div>

      <div className="player-controls-bar">
        <div className="controls-header">
          <Keyboard size={16} color="#ff5a1f" />
          <span>Controles — {game.title}</span>
        </div>
        <div className="controls-list">
          {game.controls.map((c) => (
            <div key={c.key} className="control-pill">
              <kbd>{c.key}</kbd>
              <span>{c.action}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
