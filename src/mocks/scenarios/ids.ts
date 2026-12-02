/**
 * Ids de cenário. Reexporta o contrato por caminho relativo: o `e2e/` (tsconfig sem o alias `@`)
 * importa este arquivo como fonte única, sem copiar dados.
 */
export { SCENARIO_IDS, ScenarioIdSchema, type ScenarioId } from '../../contracts/mock-control'
