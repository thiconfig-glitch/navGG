import { useState } from 'react';
import { X, PlusCircle, Globe } from 'lucide-react';

interface AddGameModalProps {
  onClose: () => void;
  onAdd: (data: { title: string; subtitle: string; iframeUrl: string }) => void;
}

export function AddGameModal({ onClose, onAdd }: AddGameModalProps) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [iframeUrl, setIframeUrl] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Digite o nome do jogo.');
      return;
    }
    if (!iframeUrl.trim()) {
      setError('Informe a URL do jogo ou caminho local (ex: ./games/meu-jogo/index.html).');
      return;
    }
    onAdd({ title, subtitle, iframeUrl });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Globe size={20} color="#38bdf8" />
            <h2>Adicionar Jogo Existente</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <p className="modal-desc">
          Adicione qualquer jogo HTML5/WebGL por URL (ex: itch.io embed, GitHub Pages) ou coloque os
          arquivos na pasta <code>public/games/nome-do-jogo/</code> e aponte para{' '}
          <code>./games/nome-do-jogo/index.html</code>.
        </p>

        <form onSubmit={handleSubmit} className="modal-form">
          <label>
            <span>Nome do Jogo *</span>
            <input
              type="text"
              placeholder="Ex: Krunker / Drift Hunters"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label>
            <span>Subtítulo / Gênero</span>
            <input
              type="text"
              placeholder="Ex: Corrida 3D • WebGL"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
            />
          </label>

          <label>
            <span>URL ou Caminho Local *</span>
            <input
              type="text"
              placeholder="https://... ou ./games/meu-jogo/index.html"
              value={iframeUrl}
              onChange={(e) => setIframeUrl(e.target.value)}
            />
          </label>

          {error && <div className="form-error">{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary">
              <PlusCircle size={16} />
              Adicionar ao Portal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
