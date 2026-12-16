# Ember Forge UI Provenance & Licensing

All Ember Forge components in `astro-app/src/ui/forge/` are clean-room TypeScript + `motion/react` + scoped CSS implementations owned by Ember Workspace. No paid components, premium templates, or proprietary registry packages were installed or copied.

## Runtime & Typography Dependencies

| Package | Version | License | Purpose |
|---|---|---|---|
| `motion` (`motion/react`) | `^15.0.2` (pre-existing) | MIT | Shared spring physics, `layoutId` spatial transitions, `AnimatePresence`, `MotionConfig` reduced motion |
| `lucide-react` | `^1.80.0` (pre-existing) | ISC | Consistent line icon hierarchy |
| `@fontsource-variable/space-grotesk` | installed locally | OFL-1.1 | Self-hosted display headings (zero remote requests) |
| `@fontsource-variable/geist` | installed locally | OFL-1.1 | Self-hosted UI typography (zero remote requests) |
| `@fontsource-variable/jetbrains-mono` | `^5.3.1` (pre-existing) | OFL-1.1 | Self-hosted monospace metadata, IDs, CLI snippets |

## Component Provenance Table

| Ember Forge Component | File | Design Reference / Inspiration | Reference License | Local Implementation Notes |
|---|---|---|---|---|
| `EmberMark`, `EmberWordmark`, `ElectricEmberReveal` | `brand/EmberBrand.tsx` | Original Ember geometric faceted anvil-ember; one-shot reveal inspired by React Bits Electric Logo (`https://reactbits.dev/c/animations/electric-logo`) | Original + MIT/Commons Clause reference (not vendored) | Static SVG assets (`ember-forge-mark.svg`, `ember-forge-mono.svg`); one-shot stroke draw settles to static mark |
| `ForgePillNav` | `primitives/ForgePillNav.tsx` | React Bits Pill Nav (`https://reactbits.dev/c/components/pill-nav`) | Reference only (not vendored) | Motion `layoutId` molten pill, keyboard arrows/Home/End, zero text shift |
| `ForgeSpecularButton`, `ForgeIconButton` | `primitives/ForgeSpecularButton.tsx` | React Bits Specular Button (`https://reactbits.dev/c/components/specular-button`) | Reference only (not vendored) | Pointer-tracking molten radial sheen, press physics, loading/success morph, 4 variants |
| `ForgeRubberSegment` | `primitives/ForgeRubberSegment.tsx` | React Bits Rubber Segment (`https://reactbits.dev/c/micro/rubber-segment`) | Reference only (not vendored) | Elastic `layoutId` thumb with tablist/radiogroup keyboard semantics |
| `ForgeWarmTooltip`, `ForgeTooltipProvider` | `primitives/ForgeWarmTooltip.tsx` | React Bits Warm Tooltip (`https://reactbits.dev/c/micro/warm-tooltip`) | Reference only (not vendored) | Shared group warm-delay state, shortcut `<kbd>` badges, accessible `aria-describedby` |
| `ForgeSpringCheck`, `ForgeSquishSwitch`, `ForgeJellyRadio`, `ForgeScrubField` | `primitives/ForgeControls.tsx` | React Bits micro-interactions (`spring-check`, `squish-switch`, `jelly-radio`, `scrub-field`) | Reference only (not vendored) | Full ARIA roles (`checkbox`, `switch`, `radiogroup`, `spinbutton`), keyboard & pointer scrub |
| `ForgeGlideSelect`, `ForgeCombobox`, `ForgeTreeSelect`, `ForgeChipInput` | `primitives/ForgeSelects.tsx` | React Bits Glide Select (`https://reactbits.dev/c/micro/glide-select`) & shadcn/ui Combobox patterns | Reference only (not vendored) | Gliding highlight pill, searchable 11-kind selector, hierarchical tree parent selector, editable chip tokens |
| `ForgeBranchedMenu` | `primitives/ForgeBranchedMenu.tsx` | React Bits Branched Menu (`https://reactbits.dev/c/micro/branched-menu`) | Reference only (not vendored) | Animated submenu flyout branches, Escape/Arrow navigation, focus restoration |
| `ForgeMagicBento`, `ForgeMagicCard` | `widgets/ForgeMagicBento.tsx` | React Bits Magic Bento & Magic UI Magic Card (`https://magicui.design/docs/components/magic-card`) | Reference only (not vendored) | Adaptive natural-height bento grid + subtle pointer spotlight; disabled in `effects="off"` / reduced motion |
| `ForgeMorphDialog` | `widgets/ForgeMorphDialog.tsx` | Motion Primitives Morphing Dialog (`https://motion-primitives.com/docs/morphing-dialog`) | MIT reference (not vendored) | Shared `layoutId` expansion, focus trap/restore, Escape & backdrop dismissal |
| `ForgeDynamicToolbar` | `widgets/ForgeDynamicToolbar.tsx` | Motion Primitives Toolbar Dynamic (`https://motion-primitives.com/docs/toolbar-dynamic`) | MIT reference (not vendored) | In-place morphing contextual toolbar for formatting, `[[link]]` search, and snippets |
| `ForgeDock` | `widgets/ForgeDock.tsx` | React Bits Dock (`https://reactbits.dev/c/components/dock`) | Reference only (not vendored) | Fixed hit-target slots with gentle upward lift (no target jumping), collapsible pill, MUI X bottom-right clearance |
| `ForgeStepper` | `widgets/ForgeStepper.tsx` | React Bits Stepper (`https://reactbits.dev/c/components/stepper`) | Reference only (not vendored) | Guided wizard with validation gates + compact Hub phase-rail mode |
| `ForgeAnimatedList` | `widgets/ForgeAnimatedList.tsx` | Magic UI / React Bits Animated List (`https://magicui.design/docs/components/animated-list`) | MIT reference (not vendored) | Spring enter/exit on real mutations only; no looping mock feeds |
| `ForgeAnimatedBeam` | `widgets/ForgeAnimatedBeam.tsx` | Magic UI Animated Beam (`https://magicui.design/docs/components/animated-beam`) | MIT reference (not vendored) | Conceptual Context Bridge SVG pulse diagram; pauses in reduced motion / `effects="off"` |
| `ForgeDitherBackdrop` | `widgets/ForgeDitherBackdrop.tsx` | Magic UI Dither (`https://magicui.design/docs/components/dither`) | MIT reference (not vendored) | Bounded Bayer-matrix canvas texture for hero banner; static default in subtle/reduced motion, pauses offscreen |
| `ForgeCommandPalette` | `widgets/ForgeCommandPalette.tsx` | shadcn/ui Command / Raycast interaction pattern | MIT reference (not vendored) | Grouped `Ctrl+K` fuzzy command & artifact palette with keyboard selection |
| `ForgeTerminal` | `widgets/ForgeTerminal.tsx` | Magic UI Terminal (`https://magicui.design/docs/components/terminal`) | MIT reference (not vendored) | Clean CLI snippet card with one-click copy feedback |

## MUI X Isolation Guarantee

- All Ember Forge CSS tokens and component rules are strictly scoped to `[data-ember-forge]` and `[data-ember-forge-portal]`.
- The independent MUI X AI agent space (`astro-app/src/ui/AgentChat.tsx`), its `ThemeProvider`, `.agent-overlay`, and bottom-right `.chat-launcher` are explicitly excluded and remain untouched.
