# Projektregeln: Obsidian Plugins Admin Dashboard

## Versionierungs-Regel

- Immer wenn ein User-Prompt eine Änderung an der Webseite/App anfordert, wird die Versionsnummer (`"version"`) in `package.json` (und `package-lock.json`) genau **einmal pro Prompt** hochgezählt (nicht mehrfach für einzelne Datei-Edits oder Zwischenschritte innerhalb desselben Prompts).
- Bei reinen Rückfragen, Checks oder Regel-/Meta-Prompts ohne Änderung an der Webseite bleibt die Versionsnummer unverändert.
- **Zählschema (Übertrag jeweils nach `9`):**
  - Patch `0` → `9`, danach Übertrag auf Minor: z. B. `1.0.0` → `1.0.1` → … → `1.0.9` → `1.1.0`
  - Minor `0` → `9`, danach Übertrag auf Major: z. B. `1.9.9` → `2.0.0`
- **Kommunikation:** Nicht kommentieren, dass die Version wegen der Regel geändert oder nicht geändert wurde. Nur wenn die Version geändert wurde, am Ende der Antwort schlicht schreiben: `Version auf X.Y.Z geändert.`

## GitHub-Push & Deploy

- Änderungen immer zuerst **nur lokal** umsetzen.
- **Nicht** automatisch auf GitHub pushen oder deployen – erst, wenn der User ausdrücklich darum bittet.
