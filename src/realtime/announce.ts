import { toast } from 'sonner'
import { notifyError } from '@/lib/notify'

/**
 * Aviso acessível de uma mudança em tempo real. O destino padrão é o Toaster do app, que renderiza
 * uma região `aria-live="polite"`: o aviso é lido sem roubar o foco. `id` identifica o fato (por
 * recurso e versão): repetir o mesmo `id` atualiza o aviso existente em vez de empilhar outro.
 */

export type AnnouncementTone = 'info' | 'success' | 'error'

export interface Announcement {
  id: string
  message: string
  tone: AnnouncementTone
}

export type Announcer = (announcement: Announcement) => void

export const toastAnnouncer: Announcer = ({ id, message, tone }) => {
  if (tone === 'error') notifyError(message, { id })
  else if (tone === 'success') toast.success(message, { id })
  else toast.info(message, { id })
}
