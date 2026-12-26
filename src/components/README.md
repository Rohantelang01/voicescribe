# Components Architecture

All UI components are organized by responsibility for easy navigation:

```
src/components/
├── layout/          # Global app shell (top navigation & persistent Asset Vault sidebar)
│   ├── Header.tsx
│   └── LeftSidebarVault.tsx
├── ui/              # Shared reusable UI primitives & theme system
│   ├── ThemeProvider.tsx
│   ├── ThemeToggle.tsx
│   ├── InlineRename.tsx
│   ├── StudioAudioPlayer.tsx
│   └── SrtSyncPreview.tsx
├── modals/          # App-wide modals
│   ├── ApiKeyModal.tsx
│   └── AudioHistoryModal.tsx
├── persona/         # Full-screen Character Profile & Voice Design studio
│   ├── PersonaModal.tsx
│   ├── AvatarPlayground.tsx
│   ├── VoicePickerTab.tsx
│   └── constants.ts
└── tabs/            # Main workspace pipeline tabs
    ├── StudioTab.tsx
    ├── AudioMergerTab.tsx
    ├── AudioCleanerTab.tsx
    ├── AudioToSrtTab.tsx
    ├── SrtCleanerTab.tsx
    └── ModelTestChatTab.tsx
```

## Themes
VoiceScribe supports **Dark** (default) and **Light** themes via `ThemeProvider.tsx`, using Tailwind CSS v4 class/data-attribute variants (`data-theme="dark" | "light"` + `.dark` class) persisted in `localStorage`.
