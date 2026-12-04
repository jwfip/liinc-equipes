import { LayoutDashboard, NotebookPen, MessagesSquare, Settings, CalendarDays, Users, FileText, Radar, Gauge, type LucideIcon } from 'lucide-react'

export type NavItem = { href: string; label: string; short: string; Icon: LucideIcon }

export const ACOMPANHAMENTO_NAV: NavItem = { href: '/acompanhamento', label: 'Acompanhamento', short: 'Acompanhar', Icon: Radar }

export function mainNav(eventRole: string | null, isAdmin = false): NavItem[] {
  const painel: NavItem = { href: '/painel', label: 'Painel Geral', short: 'Painel', Icon: LayoutDashboard }
  if (eventRole === 'facilitator') return [painel, ACOMPANHAMENTO_NAV]
  return [
    painel,
    eventRole === 'specialist'
      ? { href: '/mentoria', label: 'Novo Atendimento', short: 'Atendimento', Icon: MessagesSquare }
      : { href: '/mentoria', label: 'Nova Mentoria', short: 'Mentoria', Icon: NotebookPen },
    ...(isAdmin ? [ACOMPANHAMENTO_NAV] : []),
  ]
}

export const ACCOUNT_NAV: NavItem = { href: '/conta', label: 'Configurações', short: 'Configurações', Icon: Settings }

export const ADMIN_NAV: NavItem[] = [
  { href: '/admin/eventos',   label: 'Eventos',         short: 'Eventos',   Icon: CalendarDays },
  { href: '/admin/mentores',  label: 'Mentores',        short: 'Mentores',  Icon: Users },
  { href: '/admin/relatorio', label: 'Relatório final', short: 'Relatório', Icon: FileText },
  { href: '/admin/ia',        label: 'Uso de IA',       short: 'IA',        Icon: Gauge },
]

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/')
