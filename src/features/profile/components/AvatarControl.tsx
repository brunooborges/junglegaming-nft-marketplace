import { ACCOUNT_ERROR } from '@/components/forms/account-styles'
import { ImageIcon } from 'lucide-react'
import { useId, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from 'cn'

interface AvatarControlProps {
  displayName: string
  /** Avatar salvo ou a prévia do arquivo que está subindo. */
  src: string | null
  error: string | undefined
  busy: boolean
  onSelect: (file: File) => void
  onRemove: () => void
}

/** Avatar (Figma 9:1238): círculo de 50 px, "Alterar" abre o seletor de arquivo e "Remover" apaga. */
export function AvatarControl({
  displayName,
  src,
  error,
  busy,
  onSelect,
  onRemove,
}: AvatarControlProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const labelId = useId()
  const errorId = useId()
  const describedBy = error === undefined ? undefined : errorId

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-1.5 md:-mt-1.5">
      <span id={labelId} className="h-[22px] text-[15px] leading-[22px]">
        Avatar
      </span>
      <div className="flex items-center gap-[17px]">
        <span
          className={cn(
            'inline-flex size-[50px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface-raised',
            busy && 'opacity-60',
          )}
        >
          {src === null ? (
            <ImageIcon aria-hidden="true" className="size-6 text-primary" strokeWidth={1.5} />
          ) : (
            <img
              src={src}
              alt={`Avatar de ${displayName}`}
              width={50}
              height={50}
              className="size-full object-cover"
            />
          )}
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="Arquivo do avatar"
          tabIndex={-1}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file !== undefined) onSelect(file)
          }}
        />
        <Button
          type="button"
          aria-label="Alterar avatar"
          aria-describedby={describedBy}
          disabled={busy}
          className="h-10 w-[98px] rounded-[3px] px-0 text-[14px] font-bold"
          onClick={() => inputRef.current?.click()}
        >
          Alterar
        </Button>
        <button
          type="button"
          aria-label="Remover avatar"
          disabled={busy || src === null}
          className="rounded-sm text-[15px] text-foreground hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60"
          onClick={onRemove}
        >
          Remover
        </button>
      </div>
      {error === undefined ? null : (
        <p id={errorId} role="alert" className={ACCOUNT_ERROR}>
          {error}
        </p>
      )}
    </div>
  )
}
