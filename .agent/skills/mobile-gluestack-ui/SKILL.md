---
name: mobile-gluestack-ui
description: >-
  Guidelines and reusable component rules for refactoring PetLink React Native / Expo
  mobile screens (`client/app`) using gluestack-ui & React Native Reusables patterns
  (with NativeWind/Tailwind-compatible semantic tokens and `@/components/ui` primitives).
  Use whenever creating, redesigning, or refactoring any screen in `client/app` to avoid
  raw core View/Text/TouchableOpacity boilerplate, keep all existing props, state,
  navigation, and handlers intact, and support both Light and Dark mode cleanly.
---

# PetLink Mobile UI Skill — gluestack-ui & React Native Reusables

## Core Rules (Always Follow on `client/app` Screens)

1. **Use Composable UI Primitives Instead of Raw Core Primitives**
   - Always import reusable primitives from `../components/ui` (aliased conceptually as `@/components/ui`):
     - Layout: `Box`, `VStack`, `HStack`, `Divider`
     - Typography: `Heading`, `UIText` (semantic `size`, `tone`, `bold` props)
     - Surfaces & Cards: `Card`, `Badge`, `Skeleton`
     - Controls & Feedback: `UIButton`, `IconButton`, `UISwitch`, `UIInput`, `ModalSheet`, `ToastBanner`
     - Theme: `useUITheme` / `UIThemeProvider` (`colorMode`: `'light' | 'dark'`, semantic `tokens`)
   - Avoid sprawling inline `View` / `Text` / `TouchableOpacity` style boilerplate when a reusable `@/components/ui` component exists.

2. **Preserve 100% of Existing Logic & Contracts**
   - Keep all existing component **props**, **state hooks**, **API calls**, **navigation callbacks**, and **event handlers** intact unless the user explicitly asks to add or change behavior.
   - Never break Expo Web (`http://localhost:8081`) or Expo Go (Android / iOS) compatibility.

3. **Full Light & Dark Mode Support**
   - Every surface, border, text tone, badge, input, and modal must read semantic theme tokens from `useUITheme()` (`bg`, `surface`, `surfaceSubtle`, `border`, `text`, `textMuted`, `primary`, `primarySoft`, `danger`, `success`, `warning`) so toggling Light/Dark mode updates the entire screen cleanly with strong contrast (WCAG AA).
   - Never hardcode pure `#000000` or washed-out light text on light cards.

4. **Consistent Spacing, Radii & Typography**
   - Spacing scale (4pt grid): `xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 20`, `2xl: 24`.
   - Border radii: `sm: 8`, `md: 12`, `lg: 16`, `xl: 20`, `full: 9999`.
   - Typography hierarchy: `Heading` (`2xl: 24`, `xl: 20`, `lg: 17`, `md: 15`) and `UIText` (`md: 14`, `sm: 13`, `xs: 11.5`), using PetLink's `Outfit` font family and crisp negative letter-spacing on headings.
   - PetLink brand palette: Primary Blue `#0066CC` / `#0056B3`, Live Emerald `#16A34A`, Amber `#D97706`, Danger `#DC2626`.

5. **NativeWind / gluestack-ui CLI Parity**
   - Reuse every component already present in `client/app/src/components/ui`.
   - Whenever a refactored screen introduces or relies on gluestack-ui component patterns (e.g. `box`, `vstack`, `hstack`, `card`, `button`, `badge`, `heading`, `text`, `divider`, `switch`, `input`, `modal`, `avatar`), always list any upstream `npx gluestack-ui add <component>` CLI commands the user would need if migrating to the upstream NativeWind v4 + gluestack-ui v2 runtime.
   - Keep `client/app` User-only (Pet Parents): never expose Admin or Shelter Provider dashboards inside the mobile app.
