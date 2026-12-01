import { Component } from 'react';

/* Se algo quebrar, em vez de tela em branco mostra o que houve e dá um botão para recarregar. */
export default class ErroTela extends Component {
  state = { erro: null };
  static getDerivedStateFromError(erro) { return { erro }; }
  componentDidCatch(erro, info) { console.error('[fenix] erro na tela', erro, info?.componentStack); }
  render() {
    const { erro } = this.state;
    if (!erro) return this.props.children;
    const texto = `${erro?.message || erro}\n${(erro?.stack || '').split('\n').slice(0, 4).join('\n')}`;
    return (
      <div role="alert" style={{ maxWidth: 560, margin: '12vh auto', padding: 24, borderRadius: 20, background: '#f4f1ec', fontFamily: 'system-ui, sans-serif', color: '#1b1b1b' }}>
        <h1 style={{ fontSize: 22, marginBottom: 8 }}>Algo travou nesta tela</h1>
        <p style={{ marginBottom: 14 }}>Seus dados salvos não foram perdidos. Recarregue a página. Se voltar a acontecer, copie o texto abaixo e envie para a equipe.</p>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, background: '#00000010', padding: 12, borderRadius: 10, maxHeight: 160, overflow: 'auto' }}>{texto}</pre>
        <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          <button onClick={() => location.reload()} style={{ padding: '10px 18px', borderRadius: 999, border: 0, background: '#ff6a00', fontWeight: 700, cursor: 'pointer' }}>Recarregar</button>
          <button onClick={() => navigator.clipboard?.writeText(texto)} style={{ padding: '10px 18px', borderRadius: 999, border: '1px solid #00000030', background: 'transparent', cursor: 'pointer' }}>Copiar o erro</button>
        </div>
      </div>
    );
  }
}
