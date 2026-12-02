/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Páginas dinâmicas sempre buscam a versão atual ao navegar. No Next 14 o padrão guarda
    // por 30 s (e reaproveita ao voltar), e a lista de participantes aparecia sem pessoas recém-cadastradas.
    staleTimes: { dynamic: 0 },
  },
}

export default nextConfig
