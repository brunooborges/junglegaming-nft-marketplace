import {
  ProfileSchema,
  type ChangePasswordRequest,
  type Profile,
  type UpdateProfileRequest,
} from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'

/** PRF-1..PRF-5 (docs/contracts.md §4.8). */

export function fetchProfile(signal?: AbortSignal): Promise<Profile> {
  return request(ProfileSchema, { url: '/me/profile', signal })
}

export function updateProfile(body: UpdateProfileRequest): Promise<Profile> {
  return request(ProfileSchema, { method: 'PATCH', url: '/me/profile', data: body })
}

/** `multipart/form-data`, campo `file`; o Axios define o `Content-Type` com a fronteira. */
export function uploadAvatar(file: File): Promise<Profile> {
  const data = new FormData()
  data.append('file', file)
  return request(ProfileSchema, { method: 'PUT', url: '/me/profile/avatar', data })
}

export function removeAvatar(): Promise<Profile> {
  return request(ProfileSchema, { method: 'DELETE', url: '/me/profile/avatar' })
}

/** 204. Erros chegam como `fieldErrors` (`currentPassword`, `newPassword`), nunca como 401. */
export function changePassword(body: ChangePasswordRequest): Promise<void> {
  return requestNoContent({ method: 'POST', url: '/me/password', data: body })
}
