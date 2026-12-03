const SUFFIX = /\.eth$/i

export function ensLabelOf(ensName: string): string {
  return ensName.replace(SUFFIX, '')
}

export function ensFromLabel(label: string): string {
  const base = label.trim().replace(SUFFIX, '').trim().toLowerCase()
  return base === '' ? '' : `${base}.eth`
}
