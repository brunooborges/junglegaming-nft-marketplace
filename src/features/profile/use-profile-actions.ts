import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { ChangePasswordRequest, Profile, UpdateProfileRequest } from '@/contracts'
import { useSessionManager } from '@/features/auth'
import { qk } from '@/lib/query-keys'
import { changePassword, removeAvatar, updateProfile, uploadAvatar } from './api'
import { errorsFromProfileApi, type ProfileApiErrors } from './form'

/**
 * Mutations do perfil (ARCHITECTURE.md §7): pessimistas, a resposta do servidor vira o cache
 * `qk.profile(U)` e a sessão (`qk.session()`) é invalidada para o nome e o avatar do cabeçalho
 * acompanharem. S7-o: depois de um logout ou troca de usuário a resposta tardia não grava no cache
 * nem avisa.
 */

export type ActionResult = { ok: true } | { ok: false; errors: ProfileApiErrors }

export interface ProfileActions {
  save: (changes: UpdateProfileRequest) => Promise<ActionResult>
  uploadAvatar: (file: File) => Promise<ActionResult>
  removeAvatar: () => Promise<ActionResult>
  changePassword: (body: ChangePasswordRequest) => Promise<ActionResult>
  isPending: boolean
}

const OK: ActionResult = { ok: true }

export function useProfileActions(userId: string): ProfileActions {
  const queryClient = useQueryClient()
  const session = useSessionManager()
  const isCurrentUser = (): boolean => session.getState().identity?.userId === userId

  function applyProfile(profile: Profile, message: string): void {
    if (!isCurrentUser()) return
    queryClient.setQueryData(qk.profile(userId), profile)
    void queryClient.invalidateQueries({ queryKey: qk.session() })
    toast.success(message)
  }

  async function run(action: () => Promise<void>): Promise<ActionResult> {
    try {
      await action()
      return OK
    } catch (error: unknown) {
      return { ok: false, errors: errorsFromProfileApi(error) }
    }
  }

  const update = useMutation({ mutationFn: updateProfile })
  const upload = useMutation({ mutationFn: uploadAvatar })
  const remove = useMutation({ mutationFn: removeAvatar })
  const password = useMutation({ mutationFn: changePassword })

  return {
    save: (changes) =>
      run(async () => {
        applyProfile(await update.mutateAsync(changes), 'Perfil atualizado.')
      }),
    uploadAvatar: (file) =>
      run(async () => {
        applyProfile(await upload.mutateAsync(file), 'Avatar atualizado.')
      }),
    removeAvatar: () =>
      run(async () => {
        applyProfile(await remove.mutateAsync(), 'Avatar removido.')
      }),
    changePassword: (body) =>
      run(async () => {
        await password.mutateAsync(body)
        if (isCurrentUser()) toast.success('Senha alterada.')
      }),
    isPending: update.isPending || upload.isPending || remove.isPending || password.isPending,
  }
}
