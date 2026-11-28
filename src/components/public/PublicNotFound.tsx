export function PublicNotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6"
         style={{ background: '#F7F8FA' }}>
      <div className="text-center max-w-sm">
        <div className="text-5xl mb-4">🎪</div>
        <h1 className="text-xl font-extrabold mb-2" style={{ color: '#0F1117' }}>
          Empresa não encontrada
        </h1>
        <p className="text-sm" style={{ color: '#667085' }}>
          O link que você acessou pode estar incorreto ou expirado.
          Entre em contato com o espaço de festas diretamente.
        </p>
      </div>
    </div>
  );
}
