# Implementation Plan: Apple-style Mobile Bottom Sheet Navigation

## Context Summary

**Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion v12 (available), Lucide + React Icons (Phosphor icons via `react-icons/pi`).

**Breakpoint:** `md` = 768px (Tailwind default). Mobile = `< 768px`.

**Key files found:**
- Nav items array: `components/shared/Sidebar.tsx` → `ALL_NAV_ITEMS` (16 items, with section headers and plan-lock metadata)
- Role filtering logic: same file, `navItems = ALL_NAV_ITEMS.filter(...)` using `ROLE_NAV` from `lib/auth.tsx`
- Menu button (3-dot): `app/(dashboard)/DashboardLayoutClient.tsx` bottom nav bar → `<button onClick={() => setMobileOpen(true)}>` with `<PiDotsThree size={20} />`
- Current mobile behavior: `setMobileOpen(true)` → renders existing `<Sidebar>` with `mobileOpen` prop → sidebar slides in from left with overlay
- Layout orchestrator: `app/(dashboard)/DashboardLayoutClient.tsx` owns `mobileOpen` state

---

## Design Decisions

1. **New component `MobileNavSheet`** lives at `components/shared/MobileNavSheet.tsx`. It is a self-contained bottom sheet that accepts the same filtered `navItems` and callbacks the sidebar already uses. Keeping it separate means zero risk to desktop behavior.

2. **Animation: Framer Motion `motion.div`** with `y: "100%"` → `y: 0`. Framer Motion v12 is already in `package.json`; no new dependency needed. `AnimatePresence` wraps it so the exit animation runs correctly.

3. **Swipe-to-close:** Use Framer Motion's `drag="y"` with `dragConstraints={{ top: 0 }}` and `onDragEnd` checking velocity/offset. This is the idiomatic approach with Framer Motion and needs no extra library.

4. **Nav items source:** `ALL_NAV_ITEMS` and the role-filtering logic are **exported** from `Sidebar.tsx` and reused in `MobileNavSheet`. This avoids duplicating the array or the plan-lock logic.

5. **Conditional rendering:** In `DashboardLayoutClient.tsx`, the existing `setMobileOpen(true)` call on the "More" button stays. We add a `useEffect` / window-width check (`window.innerWidth < 768`) to decide whether to show `<MobileNavSheet>` (mobile) or the existing `<Sidebar>` overlay (already works on desktop via `md:hidden` on the bottom nav). The Sidebar's `mobileOpen` prop is only forwarded when on desktop/tablet — on mobile we render `<MobileNavSheet>` instead.

6. **Active item highlighting:** Use `usePathname()` inside `MobileNavSheet` (same pattern as `Sidebar.tsx`).

7. **Plan-locked items:** Reuse `UpgradePlanModal` and `hasPlanFeature` exactly as `Sidebar.tsx` does — the sheet shows the lock icon and opens the upgrade modal on tap.

8. **Styling:** Dark background matching sidebar (`bg-[#161618]/95 backdrop-blur-2xl`), rounded top corners (`rounded-t-[20px]`), drag handle pill, section separators, Apple Blue active state. Matches the existing design system.

---

## Implementation Plan

- [ ] 1. Export `ALL_NAV_ITEMS` and `NavItem` type from `components/shared/Sidebar.tsx`.
      Currently both are unexported (lowercase `interface NavItem` and `const ALL_NAV_ITEMS`). Change both to `export`. No logic changes — just adding the keyword.
      Files: `components/shared/Sidebar.tsx`
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 2. Create `components/shared/MobileNavSheet.tsx`.
      The component receives `open: boolean`, `onClose: () => void`, plus `user` and `router` (or use hooks internally). Internally it:
      - Calls `useAuth()` to get `user`
      - Calls `usePathname()` for active state
      - Filters `ALL_NAV_ITEMS` by `ROLE_NAV[user.role]` (same logic as Sidebar)
      - Renders via `AnimatePresence` + `motion.div` with `initial={{ y: "100%" }}` / `animate={{ y: 0 }}` / `exit={{ y: "100%" }}` / `transition={{ type: "spring", damping: 30, stiffness: 300 }}`
      - Has `drag="y"`, `dragConstraints={{ top: 0 }}`, `dragElastic={0.2}`, `onDragEnd` closing when `offset.y > 80 || velocity.y > 400`
      - Backdrop: `motion.div` with `initial={{ opacity: 0 }}` → `animate={{ opacity: 1 }}` → `exit={{ opacity: 0 }}`; tap closes sheet
      - Drag handle: `<div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-4" />`
      - Nav list: scrollable via `overflow-y-auto`, renders section headers + locked/unlocked items matching Sidebar's visual design but vertically centered for bottom sheet
      - Bottom padding: `pb-safe` + 16px so content clears iPhone home indicator
      - Each nav item: icon (18px) + label, active = `bg-[#007AFF]` pill, locked = grayed out + `PiLockKey` orange icon, tapping locked opens `UpgradePlanModal`
      - Closes on nav item tap (calls `onClose()`)
      - User chip at top of list (name, role, avatar) matching Sidebar's existing chip
      - Logout button at bottom
      Files: `components/shared/MobileNavSheet.tsx`
      Verify: `npm run build` — component compiles without errors.

- [ ] 3. Wire `MobileNavSheet` into `DashboardLayoutClient.tsx`.
      - Import `MobileNavSheet`
      - Add `const isMobile = useIsMobile()` using an inline hook (`useState(false)` + `useEffect` with `window.matchMedia("(max-width: 767px)")` listener)
      - Render `<MobileNavSheet open={mobileOpen && isMobile} onClose={() => setMobileOpen(false)} />` unconditionally in JSX (AnimatePresence handles mounting)
      - Change `<Sidebar ... mobileOpen={mobileOpen} ...>` to `<Sidebar ... mobileOpen={mobileOpen && !isMobile} ...>` so the sidebar only slides in on tablet/desktop
      - The mobile bottom-nav "More" button already calls `setMobileOpen(true)` — no change needed there
      - The Topbar hamburger (`PiList`) in `Topbar.tsx` also calls `onMobileMenuToggle` → same `setMobileOpen(true)` — works correctly, `isMobile` check handles which UI appears
      Files: `app/(dashboard)/DashboardLayoutClient.tsx`
      Verify: `npm run build` — zero TypeScript errors.

- [ ] 4. Apply visual polish and ensure full scrollability.
      - Sheet max height: `max-h-[85dvh]` to leave the status bar visible and feel native
      - Sheet min height: `min-h-[40dvh]` so it always feels substantial
      - Sheet inner content: `flex flex-col h-full`; nav `flex-1 overflow-y-auto`
      - `overscroll-contain` on the scrollable nav div to prevent body scroll-bleed
      - `touch-action: none` on the drag handle area, `touch-action: pan-y` on the scrollable list so scroll and drag coexist correctly
      - Backdrop `z-40`, sheet `z-50` (above bottom nav at `z-40` — adjust bottom nav to `z-30` or accept overlap; sheet overlaps bottom nav intentionally when open)
      Files: `components/shared/MobileNavSheet.tsx`
      Verify: `npm run build` — no errors. Manual check: open sheet on 390px viewport, all 16 nav items visible via scroll, sheet closes on swipe down.

- [ ] 5. Final integration check — ensure no desktop regression.
      - Confirm `md:hidden` on the bottom nav bar in `DashboardLayoutClient.tsx` (already present) means the "More" button never appears on desktop
      - Confirm `<Sidebar ... mobileOpen={mobileOpen && !isMobile} ...>` means the sidebar overlay still opens on 768px+ when menu button is used
      - Confirm `isMobile` defaults to `false` (SSR-safe) so hydration doesn't mismatch
      Files: `app/(dashboard)/DashboardLayoutClient.tsx`, `components/shared/Sidebar.tsx`
      Verify: `npm run build` and `npm run lint` both pass cleanly.

---

## Component Structure: `MobileNavSheet.tsx`

```
MobileNavSheet
├── AnimatePresence (from framer-motion)
│   ├── Backdrop: motion.div (opacity 0→1, tap closes)
│   └── Sheet: motion.div (y 100%→0, drag="y", spring transition)
│       ├── DragHandle: div (pill/bar, touch-action:none)
│       ├── UserChip: div (avatar, name, roleLabel)
│       ├── NavList: div (overflow-y-auto, flex-1)
│       │   └── for each navItem:
│       │       ├── SectionHeader (if section changes)
│       │       ├── LockedButton (if plan-locked, opens UpgradePlanModal)
│       │       └── NavLink (Link href, closes sheet, active highlight)
│       └── Footer
│           └── LogoutButton
└── UpgradePlanModal (portal, rendered outside sheet)
```

---

## Animation / Gesture Details

```
Sheet enter: y: "100%" → y: 0
  transition: spring, damping: 30, stiffness: 300 (feels snappy, not bouncy)

Sheet exit: y: 0 → y: "100%"
  transition: spring, damping: 30, stiffness: 300

Backdrop enter: opacity: 0 → 1   (duration: 0.2s)
Backdrop exit:  opacity: 1 → 0   (duration: 0.2s)

Drag: drag="y", dragConstraints={{ top: 0 }}, dragElastic={0.15}
Close triggers: offset.y > 100 || velocity.y > 500
```

---

## Files to Create

| File | Action |
|------|--------|
| `components/shared/MobileNavSheet.tsx` | CREATE |

## Files to Modify

| File | Change |
|------|--------|
| `components/shared/Sidebar.tsx` | Export `NavItem` interface and `ALL_NAV_ITEMS` array |
| `app/(dashboard)/DashboardLayoutClient.tsx` | Add `useIsMobile`, render `MobileNavSheet`, gate sidebar's `mobileOpen` |

## No changes to

- `app/(dashboard)/layout.tsx` — server component, untouched
- `components/shared/Topbar.tsx` — hamburger already fires `onMobileMenuToggle`, no change
- Any page component, any other route

---

## Verification

After all steps:

```bash
# TypeScript + build
npm run build

# Lint
npm run lint

# Manual mobile test (Chrome DevTools, 390×844 — iPhone 14)
# 1. Open any dashboard page
# 2. Tap the "More" (3-dot) in the bottom nav → bottom sheet slides up
# 3. Scroll the sheet → all 16 nav items visible
# 4. Tap a nav item → sheet closes, navigation works
# 5. Swipe down on sheet → sheet closes
# 6. Tap backdrop → sheet closes
# 7. Switch to 1024px+ → "More" button gone, sidebar works unchanged
```
