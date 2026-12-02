import { ACCOUNT_CONTROL, ACCOUNT_ERROR, focusById } from '@/components/forms/account-styles'
import { useEffect, useState, type SyntheticEvent } from 'react'
import { toast } from 'sonner'
import type { Profile } from '@/contracts'
import { AccountField, AccountPasswordInput, EnsInput } from '@/components/forms/account-fields'
import { Button } from '@/components/ui/button'
import {
  changedFields,
  emptyPasswordValues,
  PASSWORD_FIELD_ORDER,
  profileToValues,
  validateAvatarFile,
  validatePasswordChange,
  validateProfile,
  type PasswordField,
  type ProfileErrorField,
  type ProfileErrors,
  type ProfileField,
  type ProfileFormValues,
} from '../form'
import type { ProfileActions } from '../use-profile-actions'
import { AvatarControl } from './AvatarControl'

const fieldId = (field: ProfileErrorField): string => `profile-${field}`

interface ProfileFormProps {
  profile: Profile
  actions: ProfileActions
}

/** `URL.createObjectURL` não existe em todo ambiente (jsdom): sem ela não há prévia, só o resultado. */
function previewUrlOf(file: File): string | null {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null
}

/**
 * Perfil do colecionador (Figma 9:1238): dados, avatar e troca de senha opcional num único
 * "Salvar". Valida com os schemas do contrato, envia só o que mudou e mostra os erros do servidor
 * no campo (`aria-describedby`). Com erro, o foco vai para o primeiro campo inválido.
 */
export function ProfileForm({ profile, actions }: ProfileFormProps) {
  const [values, setValues] = useState<ProfileFormValues>(() => profileToValues(profile))
  const [passwords, setPasswords] = useState(emptyPasswordValues)
  const [errors, setErrors] = useState<ProfileErrors>({})
  const [formError, setFormError] = useState<string | undefined>()
  const [focusRequest, setFocusRequest] = useState<{ field: ProfileErrorField; n: number } | null>(
    null,
  )
  const [preview, setPreview] = useState<string | null>(null)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const busy = actions.isPending

  useEffect(() => {
    if (focusRequest !== null) focusById(fieldId(focusRequest.field))
  }, [focusRequest])

  function setField(field: ProfileField, value: string): void {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function setPassword(field: PasswordField, value: string): void {
    setPasswords((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function showErrors(next: ProfileErrors, first: ProfileErrorField | undefined, form?: string) {
    setErrors(next)
    setFormError(form)
    if (first !== undefined) {
      setFocusRequest((current) => ({ field: first, n: (current?.n ?? 0) + 1 }))
    }
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setFormError(undefined)

    const profileCheck = validateProfile(values)
    const passwordCheck = validatePasswordChange(passwords)
    if (!profileCheck.ok || !passwordCheck.ok) {
      const merged = {
        ...(profileCheck.ok ? {} : profileCheck.errors),
        ...(passwordCheck.ok ? {} : passwordCheck.errors),
      }
      const first = !profileCheck.ok
        ? profileCheck.first
        : !passwordCheck.ok
          ? passwordCheck.first
          : undefined
      showErrors(merged, first)
      return
    }

    const changes = changedFields(profile, profileCheck.data)
    const password = passwordCheck.data
    const hasChanges = Object.keys(changes).length > 0
    if (!hasChanges && password === null) {
      toast.info('Nenhuma alteração para salvar.')
      return
    }
    setErrors({})

    if (hasChanges) {
      const result = await actions.save(changes)
      if (!result.ok) {
        const first = Object.keys(result.errors.fields)[0] as ProfileErrorField | undefined
        showErrors(result.errors.fields, first, result.errors.form)
        return
      }
      setValues(profileToValues({ ...profile, ...profileCheck.data }))
    }
    if (password !== null) {
      const result = await actions.changePassword(password)
      if (!result.ok) {
        const first = PASSWORD_FIELD_ORDER.find(
          (field) => result.errors.fields[field] !== undefined,
        )
        showErrors(result.errors.fields, first, result.errors.form)
        return
      }
      setPasswords(emptyPasswordValues())
    }
  }

  async function handleAvatarSelect(file: File) {
    const problem = validateAvatarFile(file)
    if (problem !== null) {
      setErrors((current) => ({ ...current, file: problem }))
      return
    }
    setErrors((current) => ({ ...current, file: undefined }))
    const url = previewUrlOf(file)
    setPreview(url)
    setAvatarBusy(true)
    const result = await actions.uploadAvatar(file)
    setAvatarBusy(false)
    setPreview(null)
    if (url !== null) URL.revokeObjectURL(url)
    if (!result.ok) {
      setErrors((current) => ({
        ...current,
        file: result.errors.fields.file ?? result.errors.form,
      }))
    }
  }

  async function handleAvatarRemove() {
    setAvatarBusy(true)
    const result = await actions.removeAvatar()
    setAvatarBusy(false)
    setErrors((current) => ({ ...current, file: result.ok ? undefined : result.errors.form }))
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        void handleSubmit(event)
      }}
      aria-busy={busy}
      className="grid gap-x-7 gap-y-7 md:grid-cols-2"
    >
      <AccountField
        id={fieldId('displayName')}
        label="Nome de exibição"
        required
        error={errors.displayName}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            value={values.displayName}
            autoComplete="name"
            onChange={(event) => {
              setField('displayName', event.target.value)
            }}
            className={ACCOUNT_CONTROL}
          />
        )}
      </AccountField>
      <AccountField
        id={fieldId('username')}
        label="Nome de usuário"
        required
        error={errors.username}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            value={values.username}
            autoComplete="username"
            autoCapitalize="none"
            onChange={(event) => {
              setField('username', event.target.value)
            }}
            className={ACCOUNT_CONTROL}
          />
        )}
      </AccountField>
      <AccountField id={fieldId('email')} label="E-mail" required error={errors.email}>
        {(control) => (
          <input
            {...control}
            type="email"
            value={values.email}
            autoComplete="email"
            onChange={(event) => {
              setField('email', event.target.value)
            }}
            className={ACCOUNT_CONTROL}
          />
        )}
      </AccountField>
      <AccountField id={fieldId('ensName')} label="Nome ENS" required error={errors.ensName}>
        {(control) => (
          <EnsInput
            {...control}
            value={values.ensName}
            onValueChange={(value) => {
              setField('ensName', value)
            }}
          />
        )}
      </AccountField>
      <AccountField
        id={fieldId('walletNickname')}
        label="Apelido da carteira"
        required
        error={errors.walletNickname}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            value={values.walletNickname}
            autoComplete="off"
            onChange={(event) => {
              setField('walletNickname', event.target.value)
            }}
            className={ACCOUNT_CONTROL}
          />
        )}
      </AccountField>
      <AvatarControl
        displayName={profile.displayName}
        src={preview ?? profile.avatarUrl}
        error={errors.file}
        busy={avatarBusy || busy}
        onSelect={(file) => {
          void handleAvatarSelect(file)
        }}
        onRemove={() => {
          void handleAvatarRemove()
        }}
      />

      <fieldset className="flex min-w-0 flex-col pt-0.5 md:col-start-1">
        <legend className="mb-[18px] h-5 text-[16px]/5 font-bold">Alterar senha</legend>
        <div className="flex flex-col gap-4">
          <AccountField
            id={fieldId('currentPassword')}
            label="Senha atual"
            error={errors.currentPassword}
          >
            {(control) => (
              <AccountPasswordInput
                {...control}
                value={passwords.currentPassword}
                toggleLabel="senha atual"
                autoComplete="current-password"
                onValueChange={(value) => {
                  setPassword('currentPassword', value)
                }}
              />
            )}
          </AccountField>
          <AccountField id={fieldId('newPassword')} label="Nova senha" error={errors.newPassword}>
            {(control) => (
              <AccountPasswordInput
                {...control}
                value={passwords.newPassword}
                toggleLabel="nova senha"
                autoComplete="new-password"
                onValueChange={(value) => {
                  setPassword('newPassword', value)
                }}
              />
            )}
          </AccountField>
          <AccountField
            id={fieldId('confirmPassword')}
            label="Confirmar nova senha"
            error={errors.confirmPassword}
          >
            {(control) => (
              <AccountPasswordInput
                {...control}
                value={passwords.confirmPassword}
                toggleLabel="confirmação da nova senha"
                autoComplete="new-password"
                onValueChange={(value) => {
                  setPassword('confirmPassword', value)
                }}
              />
            )}
          </AccountField>
        </div>
      </fieldset>

      <div className="flex flex-col items-start gap-3 md:col-start-1 md:mt-1">
        {formError === undefined ? null : (
          <p role="alert" className={ACCOUNT_ERROR}>
            {formError}
          </p>
        )}
        <Button
          type="submit"
          disabled={busy}
          className="h-10 w-[131px] rounded-[3px] px-0 text-[14px] font-bold"
        >
          Salvar
        </Button>
      </div>
    </form>
  )
}
