export type AuthLayout = 'dialog' | 'page'

export const FIELD_CLASS: Record<AuthLayout, string> = {
  dialog:
    'h-10 rounded-[5px] border-border bg-transparent px-4 text-body not-placeholder-shown:border-primary not-placeholder-shown:text-base focus-visible:border-primary',
  page: 'h-[50px] rounded-[10px] border-border bg-transparent px-4 text-body not-placeholder-shown:border-primary not-placeholder-shown:text-base focus-visible:border-primary',
}

export const SUBMIT_CLASS: Record<AuthLayout, string> = {
  dialog: 'h-[45px] w-full rounded-[5px] text-base font-bold',
  page: 'h-[60px] w-full rounded-[10px] text-base font-bold',
}

export const FIELD_ERROR_CLASS = 'text-caption text-destructive'
