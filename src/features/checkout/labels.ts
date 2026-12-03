import type { FormField } from './form'

export const fieldId = (field: FormField): string => `checkout-${field}`
