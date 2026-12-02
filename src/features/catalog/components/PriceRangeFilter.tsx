import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import type { CatalogFacets } from '@/contracts'
import {
  boundsToSteps,
  decimalToSteps,
  formatPriceRangeLabel,
  stepsToPriceFilter,
} from '../price-range'
import type { CatalogSearch } from '../search'

interface PriceRangeFilterProps {
  range: CatalogFacets['priceRange']
  applied: Pick<CatalogSearch, 'priceMin' | 'priceMax'>
  onApply: (filter: { priceMin: string | undefined; priceMax: string | undefined }) => void
}

/**
 * Faixa de preço: o slider guarda um rascunho em passos de 0,01 ETH e só "Aplicar" escreve na URL
 * (cada passo do slider seria uma requisição e uma entrada no histórico). O pai usa `key` com os
 * valores aplicados, então uma mudança vinda de fora (voltar, "Limpar filtros") recomeça o rascunho.
 */
export function PriceRangeFilter({ range, applied, onApply }: PriceRangeFilterProps) {
  const bounds = boundsToSteps(range)
  const appliedLow = decimalToSteps(applied.priceMin, bounds, 'min')
  const appliedHigh = decimalToSteps(applied.priceMax, bounds, 'max')
  const [[low, high], setDraft] = useState<[number, number]>([appliedLow, appliedHigh])
  const isUnchanged = low === appliedLow && high === appliedHigh

  return (
    <div className="flex flex-col gap-2.5">
      <Slider
        className="ml-3 h-[21px] w-auto py-0"
        min={bounds.minStep}
        max={bounds.maxStep}
        step={1}
        value={[low, high]}
        onValueChange={(next) => {
          const [nextLow, nextHigh] = next
          if (nextLow !== undefined && nextHigh !== undefined) setDraft([nextLow, nextHigh])
        }}
        thumbLabels={['Preço mínimo', 'Preço máximo']}
      />
      <p className="px-3 pt-px text-[15px] text-text-secondary">
        {formatPriceRangeLabel(low, high)}
      </p>
      <Button
        type="button"
        size="sm"
        className="ml-3 h-auto w-fit border-0 px-3 py-2 text-base/5 font-bold"
        disabled={isUnchanged}
        onClick={() => {
          onApply(stepsToPriceFilter(low, high, bounds))
        }}
      >
        Aplicar
      </Button>
    </div>
  )
}
