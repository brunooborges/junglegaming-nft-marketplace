import { toast } from 'sonner'
import { notifyError } from '@/lib/notify'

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
