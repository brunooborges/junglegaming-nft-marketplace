import {
  ProfileSchema,
  type ChangePasswordRequest,
  type Profile,
  type UpdateProfileRequest,
} from '@/contracts'
import { request, requestNoContent } from '@/lib/http/client'

export function fetchProfile(signal?: AbortSignal): Promise<Profile> {
  return request(ProfileSchema, { url: '/me/profile', signal })
}

export function updateProfile(body: UpdateProfileRequest): Promise<Profile> {
  return request(ProfileSchema, { method: 'PATCH', url: '/me/profile', data: body })
}

export function uploadAvatar(file: File): Promise<Profile> {
  const data = new FormData()
  data.append('file', file)
  return request(ProfileSchema, { method: 'PUT', url: '/me/profile/avatar', data })
}

export function removeAvatar(): Promise<Profile> {
  return request(ProfileSchema, { method: 'DELETE', url: '/me/profile/avatar' })
}

export function changePassword(body: ChangePasswordRequest): Promise<void> {
  return requestNoContent({ method: 'POST', url: '/me/password', data: body })
}
