/** @type {import('next').NextConfig} */
const nextConfig = {
  // "/" redireciona com cabeçalho Location de verdade. Como página estática, o Next respondia 307 sem destino:
  // o navegador se virava pelo script, mas o robô do WhatsApp não seguia e a prévia do link não aparecia.
  async redirects() {
    return [{ source: '/', destination: '/painel', permanent: false }]
  },
  experimental: {
    // Páginas dinâmicas sempre buscam a versão atual ao navegar. No Next 14 o padrão guarda
    // por 30 s (e reaproveita ao voltar), e a lista de participantes aparecia sem pessoas recém-cadastradas.
    staleTimes: { dynamic: 0 },
  },
}

export default nextConfig
