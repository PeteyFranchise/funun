export const BRAND_PRONUNCIATION = '(fuh-NOON)'

export function BrandPronunciation({ className = '' }: { className?: string }) {
  return <span className={className}>{BRAND_PRONUNCIATION}</span>
}
