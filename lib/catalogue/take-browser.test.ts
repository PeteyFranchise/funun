import {
  filterBySource,
  groupTakesByDay,
  partitionTakes,
  recentTakes,
  searchByLabel,
  starredTakes,
  type TakeBrowserItem,
} from './take-browser'

function take(overrides: Partial<TakeBrowserItem> & { id: string }): TakeBrowserItem {
  return {
    createdAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  }
}

function assertDescendingByCreatedAt(items: TakeBrowserItem[]): void {
  for (let i = 0; i < items.length - 1; i++) {
    const current = new Date(items[i].createdAt).getTime()
    const next = new Date(items[i + 1].createdAt).getTime()
    expect(current).toBeGreaterThanOrEqual(next)
  }
}

describe('take-browser partitionTakes (D-12)', () => {
  it('holds the working take outside the list, not as its first row', () => {
    const takes = [
      take({ id: 'v1', createdAt: '2026-11-01T00:00:00.000Z' }),
      take({ id: 'v2', createdAt: '2026-11-02T00:00:00.000Z' }),
      take({ id: 'v3', createdAt: '2026-11-03T00:00:00.000Z' }),
      take({ id: 'v4', createdAt: '2026-11-04T00:00:00.000Z' }),
      take({ id: 'v5', createdAt: '2026-11-05T00:00:00.000Z' }),
    ]
    const { working, list } = partitionTakes(takes, 'v3')
    expect(working?.id).toBe('v3')
    expect(list).toHaveLength(4)
    // Direct assertion: the working take's id is absent from the list,
    // not merely not-first.
    expect(list.some(t => t.id === 'v3')).toBe(false)
    expect(list.map(t => t.id).sort()).toEqual(['v1', 'v2', 'v4', 'v5'])
  })

  it('returns a null working slot and the full list when there is no working take', () => {
    const takes = [take({ id: 'v1' }), take({ id: 'v2' })]
    const { working, list } = partitionTakes(takes, null)
    expect(working).toBeNull()
    expect(list).toHaveLength(2)
  })

  it('returns a null working slot when the saved working take is archived', () => {
    const takes = [
      take({ id: 'v1', archivedAt: '2026-11-10T00:00:00.000Z' }),
      take({ id: 'v2' }),
    ]
    const { working, list } = partitionTakes(takes, 'v1')
    expect(working).toBeNull()
    // v1 is archived, so it is excluded entirely, not just demoted from working.
    expect(list.map(t => t.id)).toEqual(['v2'])
  })
})

describe('take-browser recentTakes', () => {
  it('sorts the non-working takes by creation time descending, pairwise verified', () => {
    const takes = [
      take({ id: 'v1', createdAt: '2026-11-01T00:00:00.000Z' }),
      take({ id: 'v2', createdAt: '2026-11-03T00:00:00.000Z' }),
      take({ id: 'v3', createdAt: '2026-11-02T00:00:00.000Z' }),
    ]
    const result = recentTakes(takes, null)
    expect(result.map(t => t.id)).toEqual(['v2', 'v3', 'v1'])
    assertDescendingByCreatedAt(result)
  })

  it('excludes archived takes explicitly', () => {
    const takes = [
      take({ id: 'v1', createdAt: '2026-11-02T00:00:00.000Z' }),
      take({ id: 'v2', createdAt: '2026-11-03T00:00:00.000Z', archivedAt: '2026-11-04T00:00:00.000Z' }),
    ]
    const result = recentTakes(takes, null)
    expect(result.some(t => t.id === 'v2')).toBe(false)
    expect(result.map(t => t.id)).toEqual(['v1'])
  })
})

describe('take-browser starredTakes (D-10)', () => {
  it('returns only keeper takes, sorted the same way as Recent, pairwise verified', () => {
    const takes = [
      take({ id: 'v1', createdAt: '2026-11-01T00:00:00.000Z', isKeeper: true }),
      take({ id: 'v2', createdAt: '2026-11-04T00:00:00.000Z', isKeeper: false }),
      take({ id: 'v3', createdAt: '2026-11-03T00:00:00.000Z', isKeeper: true }),
    ]
    const result = starredTakes(takes, null)
    expect(result.map(t => t.id)).toEqual(['v3', 'v1'])
    assertDescendingByCreatedAt(result)
  })

  it('excludes archived keeper takes explicitly', () => {
    const takes = [
      take({ id: 'v1', isKeeper: true, archivedAt: '2026-11-05T00:00:00.000Z' }),
      take({ id: 'v2', isKeeper: true }),
    ]
    const result = starredTakes(takes, null)
    expect(result.map(t => t.id)).toEqual(['v2'])
  })
})

describe('take-browser filterBySource', () => {
  it('returns only takes whose stored source matches, for each of the three values', () => {
    const takes = [
      take({ id: 'v1', source: 'hum' }),
      take({ id: 'v2', source: 'upload' }),
      take({ id: 'v3', source: 'recording' }),
    ]
    expect(filterBySource(takes, 'hum').map(t => t.id)).toEqual(['v1'])
    expect(filterBySource(takes, 'upload').map(t => t.id)).toEqual(['v2'])
    expect(filterBySource(takes, 'recording').map(t => t.id)).toEqual(['v3'])
  })

  it('excludes archived takes explicitly', () => {
    const takes = [take({ id: 'v1', source: 'hum', archivedAt: '2026-11-05T00:00:00.000Z' })]
    expect(filterBySource(takes, 'hum')).toEqual([])
  })

  it('rejects a fourth source value rather than silently matching nothing', () => {
    const takes = [take({ id: 'v1', source: 'hum' })]
    expect(() => filterBySource(takes, 'synth' as never)).toThrow('Unknown take source')
  })
})

describe('take-browser searchByLabel', () => {
  it('matches a substring case-insensitively', () => {
    const takes = [take({ id: 'v1', label: 'Drums Up Mix' }), take({ id: 'v2', label: 'Vocal only' })]
    expect(searchByLabel(takes, 'drums').map(t => t.id)).toEqual(['v1'])
    expect(searchByLabel(takes, 'UP').map(t => t.id)).toEqual(['v1'])
  })

  it('excludes a null-label take from a non-empty search rather than throwing', () => {
    const takes = [take({ id: 'v1', label: null }), take({ id: 'v2', label: 'Hook idea' })]
    expect(() => searchByLabel(takes, 'hook')).not.toThrow()
    expect(searchByLabel(takes, 'hook').map(t => t.id)).toEqual(['v2'])
  })

  it('excludes archived takes explicitly', () => {
    const takes = [take({ id: 'v1', label: 'Hook idea', archivedAt: '2026-11-05T00:00:00.000Z' })]
    expect(searchByLabel(takes, 'hook')).toEqual([])
  })
})

describe('take-browser groupTakesByDay', () => {
  it('buckets by calendar day in a locale-independent form and preserves within-group sort', () => {
    const takes = [
      take({ id: 'v1', createdAt: '2026-11-02T23:59:00.000Z' }),
      take({ id: 'v2', createdAt: '2026-11-02T01:00:00.000Z' }),
      take({ id: 'v3', createdAt: '2026-11-01T12:00:00.000Z' }),
    ]
    const groups = groupTakesByDay(takes)
    expect(groups).toEqual([
      { day: '2026-11-02', takes: [takes[0], takes[1]] },
      { day: '2026-11-01', takes: [takes[2]] },
    ])
  })

  it('excludes archived takes explicitly', () => {
    const takes = [take({ id: 'v1', archivedAt: '2026-11-05T00:00:00.000Z' })]
    expect(groupTakesByDay(takes)).toEqual([])
  })
})
