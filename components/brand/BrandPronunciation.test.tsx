import { renderToStaticMarkup } from 'react-dom/server'
import { BrandPronunciation, BRAND_PRONUNCIATION } from './BrandPronunciation'

describe('BrandPronunciation', () => {
  it('renders the approved pronunciation exactly', () => {
    const markup = renderToStaticMarkup(<BrandPronunciation className="brand-pronunciation" />)

    expect(BRAND_PRONUNCIATION).toBe('(fuh-NOON)')
    expect(markup).toContain('(fuh-NOON)')
    expect(markup).toContain('class="brand-pronunciation"')
  })
})
