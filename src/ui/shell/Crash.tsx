/** Se algo quebrar, o save continua guardado e o jogador tem saída. */
import { Component, type ReactNode } from 'react';

export class Crash extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main className="crash">
        <section className="placa">
          <h1 className="display">O jogo parou</h1>
          <p>Sua carreira está salva neste navegador. Recarregue para voltar ao menu.</p>
          <p className="muted">{error.message}</p>
          <button
            type="button"
            className="btn btn--main"
            onClick={() => {
              history.replaceState(null, '', '#/menu');
              location.reload();
            }}
          >
            Recarregar
          </button>
        </section>
      </main>
    );
  }
}
