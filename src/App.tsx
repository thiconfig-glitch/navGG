import { useMemo, useState } from 'react';
import {
  Gamepad2,
  Search,
  Heart,
  Play,
  Plus,
  Sparkles,
  Wifi,
  Box,
  Trash2,
  Crosshair,
} from 'lucide-react';
import {
  BUILTIN_GAMES,
  loadCustomGames,
  removeCustomGame,
  saveCustomGame,
} from './games/registry';
import type { GameCategory, GameEntry } from './types/game';
import { AddGameModal } from './components/AddGameModal';
import { GamePlayerView } from './components/GamePlayerView';
import './App.css';

const CATEGORIES: Array<'Todos' | GameCategory> = [
  'Todos',
  'FPS / Tiro',
  'Multiplayer',
  '3D',
  'Arcade',
  'Externos',
];

const FAVORITES_KEY = 'navgame_favorites_v1';

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function App() {
  const [customGames, setCustomGames] = useState<GameEntry[]>(() => loadCustomGames());
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'Todos' | GameCategory>('Todos');
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const allGames = useMemo(() => [...BUILTIN_GAMES, ...customGames], [customGames]);

  const activeGame = useMemo(
    () => allGames.find((g) => g.id === activeGameId) ?? null,
    [allGames, activeGameId]
  );

  const featuredGame = BUILTIN_GAMES[0];

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allGames.filter((game) => {
      if (onlyFavorites && !favorites.includes(game.id)) return false;
      if (category !== 'Todos') {
        if (category === 'Multiplayer' && !game.isOnline) return false;
        if (category === '3D' && !game.is3D) return false;
        if (
          category !== 'Multiplayer' &&
          category !== '3D' &&
          game.category !== category
        ) {
          return false;
        }
      }
      if (!q) return true;
      return (
        game.title.toLowerCase().includes(q) ||
        game.subtitle.toLowerCase().includes(q) ||
        game.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allGames, onlyFavorites, favorites, category, search]);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      return next;
    });
  };

  const handleAddGame = (data: { title: string; subtitle: string; iframeUrl: string }) => {
    const next = saveCustomGame(data);
    setCustomGames(next);
  };

  const handleDeleteCustom = (id: string) => {
    const next = removeCustomGame(id);
    setCustomGames(next);
    if (activeGameId === id) setActiveGameId(null);
  };

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="navbar-inner">
          <div className="brand" onClick={() => setActiveGameId(null)}>
            <div className="brand-logo">
              <Gamepad2 size={22} />
            </div>
            <div className="brand-text">
              <span className="brand-name">NavGame</span>
              <span className="brand-tag">WebGL • Multiplayer Portal</span>
            </div>
          </div>

          {!activeGame && (
            <div className="search-box">
              <Search size={16} color="#98a2b3" />
              <input
                type="text"
                placeholder="Buscar jogos, FPS, 3D, online..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}

          <div className="nav-actions">
            {!activeGame && (
              <button
                className={`btn-secondary ${onlyFavorites ? 'active' : ''}`}
                onClick={() => setOnlyFavorites((v) => !v)}
              >
                <Heart size={15} fill={onlyFavorites ? '#ef4444' : 'none'} />
                Favoritos ({favorites.length})
              </button>
            )}
            <button className="btn-primary" onClick={() => setShowAddModal(true)}>
              <Plus size={16} />
              Adicionar Jogo
            </button>
          </div>
        </div>
      </header>

      {activeGame ? (
        <GamePlayerView game={activeGame} onBack={() => setActiveGameId(null)} />
      ) : (
        <main className="main-content">
          {featuredGame && (
            <section className="hero-card">
              <div>
                <div className="hero-badges">
                  <span className="badge badge-featured">
                    <Sparkles size={13} /> Jogo de Estreia
                  </span>
                  <span className="badge badge-3d">
                    <Box size={13} /> Three.js WebGL2
                  </span>
                  <span className="badge badge-online">
                    <Wifi size={13} /> Sala Online P2P
                  </span>
                </div>
                <h1 className="hero-title">{featuredGame.title}</h1>
                <div className="hero-subtitle">{featuredGame.subtitle}</div>
                <p className="hero-desc">{featuredGame.description}</p>
                <div className="hero-cta-row">
                  <button
                    className="btn-primary btn-hero"
                    onClick={() => setActiveGameId(featuredGame.id)}
                  >
                    <Crosshair size={18} />
                    Jogar BugG Agora
                  </button>
                </div>
              </div>

              <div className="hero-visual">
                <div className="hero-stat-grid">
                  <div className="hero-stat">
                    <div className="hero-stat-label">Arsenal</div>
                    <div className="hero-stat-value">AK-47 • AWP • Deagle</div>
                  </div>
                  <div className="hero-stat">
                    <div className="hero-stat-label">Modos</div>
                    <div className="hero-stat-value">Bots IA + Online</div>
                  </div>
                  <div className="hero-stat">
                    <div className="hero-stat-label">Gráficos</div>
                    <div className="hero-stat-value">Sombras + PBR</div>
                  </div>
                  <div className="hero-stat">
                    <div className="hero-stat-label">Taxa</div>
                    <div className="hero-stat-value">60+ FPS</div>
                  </div>
                </div>
              </div>
            </section>
          )}

          <div className="category-bar">
            <div className="category-pills">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  className={`cat-pill ${category === cat ? 'active' : ''}`}
                  onClick={() => setCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filteredGames.length === 0 ? (
            <div className="empty-state">
              <p>Nenhum jogo encontrado com os filtros atuais.</p>
            </div>
          ) : (
            <section className="games-grid">
              {filteredGames.map((game) => {
                const isFav = favorites.includes(game.id);
                const isCustom = game.id.startsWith('custom-');
                return (
                  <article key={game.id} className="game-card">
                    <div
                      className="game-thumb"
                      style={{ background: game.thumbnailGradient }}
                    >
                      <div className="game-thumb-top">
                        <span className="badge badge-featured">{game.category}</span>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          {isCustom && (
                            <button
                              className="icon-btn"
                              onClick={() => handleDeleteCustom(game.id)}
                              title="Remover jogo"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                          <button
                            className="icon-btn"
                            onClick={() => toggleFavorite(game.id)}
                            title="Favoritar"
                          >
                            <Heart
                              size={15}
                              color={isFav ? '#ef4444' : '#fff'}
                              fill={isFav ? '#ef4444' : 'none'}
                            />
                          </button>
                        </div>
                      </div>
                      <div className="game-thumb-title">{game.title}</div>
                    </div>

                    <div className="game-body">
                      <div className="game-subtitle">{game.subtitle}</div>
                      <p className="game-desc">{game.description}</p>
                      <div className="game-tags">
                        {game.tags.map((tag) => (
                          <span key={tag} className="tag-chip">
                            {tag}
                          </span>
                        ))}
                      </div>
                      <div className="game-footer">
                        <button
                          className="btn-primary"
                          onClick={() => setActiveGameId(game.id)}
                        >
                          <Play size={15} />
                          Jogar
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </main>
      )}

      <footer className="footer">
        NavGame • Portal de Jogos WebGL & Multiplayer • Pronto para GitHub Pages
      </footer>

      {showAddModal && (
        <AddGameModal
          onClose={() => setShowAddModal(false)}
          onAdd={handleAddGame}
        />
      )}
    </div>
  );
}

export default App;
