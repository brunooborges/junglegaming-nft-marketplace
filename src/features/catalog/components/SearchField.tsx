import { useEffect, useRef, type ReactNode } from 'react'
import { useRouterState } from '@tanstack/react-router'
import searchIconSrc from '@/assets/figma/mobile-icon-search.svg'
import { MaskIcon } from '@/components/layout/MaskIcon'
import { Input } from '@/components/ui/input'
import { SEARCH_ANCHOR_ID } from '../anchors'
import { useSearchDraft } from '../use-search-draft'

interface SearchFieldProps {
  /** Texto da URL (`q`): a fonte da verdade do campo. */
  urlQuery: string | undefined
  /** Recebe o texto aparado, depois do debounce ou no Enter. */
  onCommit: (text: string) => void
  /** Botão de filtros (abaixo de lg), ao lado do campo. */
  action?: ReactNode
}

const MAX_QUERY_LENGTH = 100

/**
 * Campo de busca (`id="busca"`, a âncora do cabeçalho e da tab bar, S3-3). Enquanto a URL tem o hash
 * `#busca` o campo recebe o foco, então "Buscar" leva direto a digitar.
 */
export function SearchField({ urlQuery, onCommit, action }: SearchFieldProps) {
  const { draft, setDraft, commitNow } = useSearchDraft(urlQuery, onCommit)
  const inputRef = useRef<HTMLInputElement>(null)
  const hash = useRouterState({ select: (state) => state.location.hash })

  useEffect(() => {
    if (hash === SEARCH_ANCHOR_ID) inputRef.current?.focus()
  }, [hash])

  return (
    <div className="flex items-center gap-2 md:gap-4">
      <form
        role="search"
        className="relative flex-1 md:max-w-xl"
        onSubmit={(event) => {
          event.preventDefault()
          commitNow()
        }}
      >
        <label htmlFor={SEARCH_ANCHOR_ID} className="sr-only">
          Buscar NFTs, criadores e coleções
        </label>
        <MaskIcon
          src={searchIconSrc}
          className="pointer-events-none absolute top-1/2 left-3 size-[22px] -translate-y-1/2 text-secondary"
        />
        <Input
          ref={inputRef}
          id={SEARCH_ANCHOR_ID}
          type="search"
          value={draft}
          maxLength={MAX_QUERY_LENGTH}
          placeholder="Explorar coleções"
          autoComplete="off"
          onChange={(event) => {
            setDraft(event.target.value)
          }}
          className="h-[45px] rounded-[10px] border-transparent bg-surface-card pl-11 font-bold lg:h-12"
        />
      </form>
      {action}
    </div>
  )
}
