import { Button } from '@/components/ui/button'

interface CatalogEmptyProps {
  /** Só há o que limpar quando existe busca, coleção, rede ou preço. */
  onClear?: (() => void) | undefined
}

const PANEL = 'flex flex-col items-center gap-3 rounded-lg bg-surface-card px-6 py-16 text-center'

export function CatalogEmpty({ onClear }: CatalogEmptyProps) {
  return (
    <div className={PANEL}>
      <h3 className="text-body-lg font-bold">Nenhum NFT encontrado</h3>
      <p className="text-body text-text-secondary">
        Ajuste a busca ou os filtros para ver mais resultados.
      </p>
      {onClear ? (
        <Button type="button" onClick={onClear} className="mt-2">
          Limpar filtros
        </Button>
      ) : null}
    </div>
  )
}

interface CatalogErrorProps {
  onRetry: () => void
  isRetrying: boolean
}

export function CatalogError({ onRetry, isRetrying }: CatalogErrorProps) {
  return (
    <div role="alert" className={PANEL}>
      <h3 className="text-body-lg font-bold">Não foi possível carregar os NFTs</h3>
      <p className="text-body text-text-secondary">
        Verifique sua conexão e tente de novo. Os filtros escolhidos continuam aplicados.
      </p>
      <Button type="button" onClick={onRetry} disabled={isRetrying} className="mt-2">
        Tentar novamente
      </Button>
    </div>
  )
}
