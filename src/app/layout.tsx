import type { Metadata } from 'next'
import './globals.css'

const DESCRIPTION = 'Acompanhamento das equipes e das mentorias em tempo real — Plataforma Liinc'

export const metadata: Metadata = {
  // Endereço público: as prévias de link (WhatsApp etc.) precisam da URL absoluta da imagem.
  metadataBase: new URL(process.env.AUTH_URL || 'https://mentoria.liinc.site'),
  title: 'Liinc Mentorias',
  description: DESCRIPTION,
  // A imagem vem de src/app/opengraph-image.png (1200×630), que o Next liga sozinho.
  openGraph: { title: 'Liinc Mentorias', description: DESCRIPTION, siteName: 'Liinc', locale: 'pt_BR', type: 'website' },
  twitter: { card: 'summary_large_image', title: 'Liinc Mentorias', description: DESCRIPTION },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700&family=Work+Sans:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-navy text-white antialiased font-sans min-h-screen">
        {children}
      </body>
    </html>
  )
}
