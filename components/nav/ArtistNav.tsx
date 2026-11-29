'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useEffect, useRef, useCallback } from 'react'
import {
  VaultIcon,
  IdeasIcon,
  LockerIcon,
  AntennaIcon,
  GreenRoomIcon,
  PitchPlugIcon,
  CoachIcon,
  EarningsIcon,
  BenchmarkIcon,
  LaunchpadIcon,
  CollaboratorsIcon,
  DealsIcon,
  SyncLibraryIcon,
  SettingsIcon,
} from './icons'
import { SignOutButton } from '@/components/auth/SignOutButton'
import { AccountContextSwitch } from '@/components/auth/AccountContextSwitch'
import { ReportProblemLink } from '@/components/nav/ReportProblemLink'
import { newFeatureSeenKey, useNewFeatureSeen } from '@/components/sync-library/SyncLibraryCoachMark'
import { WorkspaceContextSwitcher } from '@/components/nav/WorkspaceContextSwitcher'
import { BrandPronunciation } from '@/components/brand/BrandPronunciation'
import type { WorkspaceSwitcherOption } from '@/lib/workspaces/navigation'

type Item = {
  href: string
  label: string
  match: string
  alsoMatches?: string[]
  Icon: (p: { gradient?: boolean; className?: string }) => React.ReactNode
  // Data-driven gate (≥1 admitted sync-library listing) — NOT a static
  // capability. Resolved server-side in app/(artist)/layout.tsx and passed
  // down as hasSyncLibraryAccess, mirroring how capabilities is already
  // resolved server-side (26-CONTEXT.md "Nav visibility is a server-side
  // check", D-08 doctrine).
  requiresSyncLibraryAccess?: true
}

const ITEMS: Item[] = [
  { href: '/ideas', label: 'Ideas', match: '/ideas', Icon: IdeasIcon },
  { href: '/vault', label: 'Sound Vault', match: '/vault', Icon: VaultIcon },
  {
    href: '/contracts',
    label: 'Contract Locker',
    match: '/contracts',
    alsoMatches: ['/split-sheets'],
    Icon: LockerIcon,
  },
  { href: '/collaborators', label: 'Collaborators', match: '/collaborators', Icon: CollaboratorsIcon },
  // Sync Library remains in the catalogue/rights portion of the rail and
  // appears ONLY once the artist has ≥1 admitted song (progressive
  // disclosure; earned, not given).
  {
    href: '/sync-library',
    label: 'Sync Library',
    match: '/sync-library',
    Icon: SyncLibraryIcon,
    requiresSyncLibraryAccess: true,
  },
  {
    href: '/green-room',
    label: 'The Green Room',
    match: '/green-room',
    alsoMatches: ['/network'],
    Icon: GreenRoomIcon,
  },
  { href: '/antenna', label: 'Antenna', match: '/antenna', Icon: AntennaIcon },
  { href: '/tools/pitchplug', label: 'PitchPlug', match: '/tools/pitchplug', Icon: PitchPlugIcon },
  { href: '/benchmarks', label: 'Benchmarks', match: '/benchmarks', Icon: BenchmarkIcon },
  { href: '/launchpad', label: 'Launchpad', match: '/launchpad', Icon: LaunchpadIcon },
  { href: '/coach', label: 'Rights Coach', match: '/coach', Icon: CoachIcon },
  { href: '/deals', label: 'Deals', match: '/deals', Icon: DealsIcon },
  { href: '/earnings', label: 'Earnings', match: '/earnings', Icon: EarningsIcon },
  { href: '/settings', label: 'Settings', match: '/settings', Icon: SettingsIcon },
]

const COLLAPSED_WIDTH = 68
const DEFAULT_WIDTH = 252
const MIN_WIDTH = 180
const MAX_WIDTH = 400
const STORAGE_KEY_WIDTH = 'funun-nav-width'
const STORAGE_KEY_COLLAPSED = 'funun-nav-collapsed'

type NavUser = { name?: string; plan?: string; initials?: string }

export function ArtistNav({
  user,
  hasSyncLibraryAccess = false,
  clientPartner,
  userId,
  workspaceOptions = [],
}: {
  user?: NavUser
  // ≥1 admitted sync-library listing, resolved server-side in
  // app/(artist)/layout.tsx (hasAdmittedSyncListing) — never client-fetched.
  // Gates the Sync Library nav item independently of `capabilities` (26-09).
  hasSyncLibraryAccess?: boolean
  clientPartner?: { organizationName: string }
  // The signed-in user's id — used only to scope the Sync Library "New"
  // dot's per-user localStorage seen-flag (T-26-33, cosmetic only, no
  // access-control meaning). Optional so this component still renders
  // sensibly if a future caller doesn't have it yet.
  userId?: string
  workspaceOptions?: readonly WorkspaceSwitcherOption[]
}) {
  const pathname = usePathname() ?? ''
  const name = user?.name ?? 'Your Profile'
  const plan = user?.plan ?? 'Free plan'
  // Same treatment as ProfileView's initials(): strip a leading @ and split
  // on separator characters, so "@peterzora" renders "P", not "@".
  const initials =
    user?.initials ??
    name
      .replace(/^@/, '')
      .split(/[\s\-_.]+/)
      .filter(Boolean)
      .map(w => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase()

  // Member tools are universal. Professional roles personalize the person;
  // they never grant or hide the core workspace. Sync Library remains a
  // separate data-driven gate because admission is tied to catalogue records.
  const visibleItems = ITEMS.filter(item => {
    if (item.requiresSyncLibraryAccess && !hasSyncLibraryAccess) return false
    return true
  })

  // "New" dot on the Sync Library nav item (26-UI-SPEC.md "New-feature
  // highlight") — clears the moment the artist first arrives at the hub
  // (components/sync-library/SyncLibraryCoachMark.tsx marks the shared
  // seen-flag on mount and broadcasts it here). Cosmetic only (T-26-33) —
  // hasSyncLibraryAccess remains the sole access-control gate above.
  const syncLibrarySeenKey = userId ? newFeatureSeenKey('synclib', userId) : null
  const syncLibrarySeen = useNewFeatureSeen(syncLibrarySeenKey)
  const showSyncLibraryDot = hasSyncLibraryAccess && !syncLibrarySeen

  const [width, setWidth] = useState(DEFAULT_WIDTH)
  const [collapsed, setCollapsed] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dragStartX = useRef(0)
  const dragStartWidth = useRef(DEFAULT_WIDTH)

  useEffect(() => {
    const storedCollapsed = localStorage.getItem(STORAGE_KEY_COLLAPSED)
    const storedWidth = localStorage.getItem(STORAGE_KEY_WIDTH)
    if (storedCollapsed === 'true') setCollapsed(true)
    if (storedWidth) {
      const w = Number(storedWidth)
      if (w >= MIN_WIDTH && w <= MAX_WIDTH) setWidth(w)
    }
  }, [])

  function toggle() {
    setCollapsed(prev => {
      const next = !prev
      localStorage.setItem(STORAGE_KEY_COLLAPSED, String(next))
      return next
    })
  }

  const onDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    dragStartX.current = e.clientX
    dragStartWidth.current = width
    setDragging(true)
  }, [width])

  useEffect(() => {
    if (!dragging) return

    function onMouseMove(e: MouseEvent) {
      const delta = e.clientX - dragStartX.current
      const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, dragStartWidth.current + delta))
      setWidth(next)
      // Snap to collapsed if dragged below threshold
      if (next <= MIN_WIDTH - 20) {
        setCollapsed(true)
        localStorage.setItem(STORAGE_KEY_COLLAPSED, 'true')
      } else {
        setCollapsed(false)
        localStorage.setItem(STORAGE_KEY_COLLAPSED, 'false')
      }
    }

    function onMouseUp(e: MouseEvent) {
      setDragging(false)
      const delta = e.clientX - dragStartX.current
      const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, dragStartWidth.current + delta))
      localStorage.setItem(STORAGE_KEY_WIDTH, String(next))
    }

    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
    return () => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
    }
  }, [dragging])

  const navWidth = collapsed ? COLLAPSED_WIDTH : width

  return (
    <nav
      style={{ width: navWidth, minWidth: navWidth }}
      className={[
        'relative flex min-h-screen flex-none flex-col border-r border-hair bg-nav-rail pb-6 pt-[30px]',
        collapsed ? 'px-[10px]' : 'px-[18px]',
        dragging ? '' : 'transition-[width] duration-150',
      ].join(' ')}
    >
      {/* Shared gradient for active icon strokes */}
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          <linearGradient id="ng" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#D946EF" />
          </linearGradient>
        </defs>
      </svg>

      {/* Drag handle — right edge */}
      <div
        onMouseDown={onDragStart}
        className={[
          'absolute right-0 top-0 h-full w-[5px] cursor-col-resize z-10 group',
          dragging ? 'bg-lav/20' : 'hover:bg-lav/20',
        ].join(' ')}
        title="Drag to resize"
      >
        {/* Visible line that brightens on hover/drag */}
        <div className={[
          'absolute right-0 top-0 h-full w-px transition-colors',
          dragging ? 'bg-lav/60' : 'bg-transparent group-hover:bg-lav/40',
        ].join(' ')} />
      </div>

      {/* Brand + top collapse button */}
      <div className={['group/header relative mb-[42px] flex items-start', collapsed ? 'justify-center px-1' : 'px-3'].join(' ')}>
        <Link href="/vault" className="flex-1">
          {collapsed ? (
            <div className="gtext text-[18px] font-black tracking-[.04em]">F</div>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <div className="gtext text-[25px] font-black tracking-[.04em]">FUNŪN</div>
                <BrandPronunciation className="text-[9.5px] font-medium tracking-normal text-lavdim" />
              </div>
              <div className="mt-[3px] text-[10px] font-bold tracking-[.32em] text-lavdim">THE ARTS</div>
            </>
          )}
        </Link>

        {/* Top collapse button — appears on hover like Notion */}
        <button
          type="button"
          onClick={toggle}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={[
            'flex h-6 w-6 flex-none items-center justify-center rounded-md text-white/0 transition-all hover:bg-white/10 hover:text-white/70 group-hover/header:text-white/40',
            collapsed ? 'mt-0.5' : 'mt-1',
          ].join(' ')}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={['transition-transform duration-200', collapsed ? 'rotate-180' : ''].join(' ')}
          >
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      </div>

      {/* Scrollable items area — keeps footer pinned at bottom */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <WorkspaceContextSwitcher
        workspaces={workspaceOptions}
        collapsed={collapsed}
      />
      {/* Workspace label */}
      {!collapsed && (
        <div className="mb-3 mt-[6px] px-[14px] text-[11px] font-bold uppercase tracking-[.18em] text-lavdim">
          Workspace
        </div>
      )}

      {/* Nav items */}
      {visibleItems.map(({ href, label, match, alsoMatches, Icon, requiresSyncLibraryAccess }) => {
        const active =
          pathname === match ||
          pathname.startsWith(match + '/') ||
          (alsoMatches ?? []).some(prefix => pathname === prefix || pathname.startsWith(prefix + '/'))
        const showDot = requiresSyncLibraryAccess && showSyncLibraryDot
        return (
          <Link
            key={href}
            href={href}
            title={collapsed ? label : undefined}
            className={[
              'group relative mb-[5px] flex items-center rounded-[11px] transition',
              collapsed
                ? 'justify-center px-[10px] py-[13px]'
                : 'gap-[14px] px-[14px] py-[13px] text-[15.5px] font-semibold',
              active
                ? 'border border-hairstrong bg-card2 text-white'
                : 'text-lav hover:bg-white/5',
            ].join(' ')}
          >
            {active && (
              <span
                className={[
                  'absolute bottom-[11px] top-[11px] w-[3px] rounded-r-[3px] bg-grad',
                  collapsed ? '-left-[10px]' : '-left-[18px]',
                ].join(' ')}
              />
            )}
            <span className="relative flex-none">
              <Icon gradient={active} className="h-[21px] w-[21px]" />
              {/* "New" dot — matches NotificationBell's unread-dot scale, no count. */}
              {showDot && (
                <span className="absolute -right-[2px] -top-[2px] h-[7px] w-[7px] rounded-full bg-brandfuchsia" />
              )}
            </span>
            {!collapsed && label}

            {/* Tooltip when collapsed */}
            {collapsed && (
              <span className="pointer-events-none absolute left-full ml-2 z-50 whitespace-nowrap rounded-lg border border-hairstrong bg-card px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-xl transition-opacity group-hover:opacity-100">
                {label}
              </span>
            )}
          </Link>
        )
      })}
      </div>

      {/* Collapse toggle button */}
      <button
        type="button"
        onClick={toggle}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className={[
          'mb-3 flex items-center rounded-[11px] py-[10px] text-white/30 transition hover:bg-white/5 hover:text-white/70',
          collapsed ? 'justify-center px-[10px]' : 'gap-[10px] px-[14px]',
        ].join(' ')}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={['transition-transform duration-200', collapsed ? 'rotate-180' : ''].join(' ')}
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
        {!collapsed && <span className="text-[13px] font-medium">Collapse</span>}
      </button>

      {clientPartner && (
        <Link
          href="/sync/catalog"
          title={collapsed ? `The Crate — ${clientPartner.organizationName}` : undefined}
          className={[
            'mb-2 flex items-center rounded-[11px] border border-hair bg-white/[.03] text-lav transition hover:border-hairstrong hover:bg-white/[.06]',
            collapsed ? 'justify-center px-[10px] py-[11px]' : 'gap-3 px-3 py-2.5',
          ].join(' ')}
        >
          <SyncLibraryIcon className="h-[20px] w-[20px]" />
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block text-[12px] font-bold text-white">Open The Crate</span>
              <span className="block truncate text-[11px] text-lavdim">
                {clientPartner.organizationName}
              </span>
            </span>
          )}
        </Link>
      )}

      {/* User footer */}
      <Link
        href="/profile"
        title={collapsed ? `${name} — ${plan}` : undefined}
        className={[
          'mt-2 flex items-center border-t border-hair py-3 transition hover:opacity-90',
          collapsed ? 'justify-center px-1' : 'gap-3 px-3',
        ].join(' ')}
      >
        <span className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-full bg-grad text-[15px] font-extrabold text-white">
          {initials}
        </span>
        {!collapsed && (
          <span className="leading-tight">
            <span className="mb-0.5 block text-[9px] font-bold uppercase tracking-[.14em] text-brandindigo">
              Personal workspace
            </span>
            <span className="block text-[14.5px] font-bold text-white">{name}</span>
            <span className="block text-[12px] text-lavdim">{plan}</span>
          </span>
        )}
      </Link>

      <div className={collapsed ? 'flex justify-center px-1 pb-2' : 'px-3 pb-2'}>
        <AccountContextSwitch currentContext="personal" collapsed={collapsed} />
      </div>

      {/* Beta escape hatch — an artist who hits something broken needs a way to
          say so; Sentry only sees code that throws, never "nothing happened". */}
      <div className={collapsed ? 'px-1' : 'px-3'}>
        <ReportProblemLink collapsed={collapsed} />
      </div>

      {/* Sign out — kept outside the /profile link so the tap targets stay distinct */}
      <div className={['pb-3', collapsed ? 'flex justify-center px-1' : 'px-3'].join(' ')}>
        <SignOutButton appearance="nav" collapsed={collapsed} />
      </div>
    </nav>
  )
}
