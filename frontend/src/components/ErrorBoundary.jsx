import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Error inesperado al renderizar la vista.',
    };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Error capturado:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container" style={{ padding: '3.5rem 1.5rem', textAlign: 'center' }}>
          <div className="card-elegant" style={{ maxWidth: '560px', margin: '0 auto', padding: '2.2rem' }}>
            <h2 style={{ color: '#C46A86', marginBottom: '0.75rem' }}>No se pudo mostrar esta vista</h2>
            <p style={{ color: '#6C525F', fontSize: '0.92rem', marginBottom: '1.25rem' }}>
              Ocurrió un inconveniente temporal al cargar los datos de la pantalla.
            </p>
            {this.state.message && (
              <div
                className="badge badge-danger"
                style={{ display: 'block', padding: '0.75rem 1rem', borderRadius: '12px', marginBottom: '1.25rem', wordBreak: 'break-word' }}
              >
                {this.state.message}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => window.location.reload()}
              >
                Recargar página
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => this.setState({ hasError: false, message: '' })}
              >
                Reintentar
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
