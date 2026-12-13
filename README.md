# Obsidian Plugin Dashboard

Persönliches Analytics-Dashboard für Obsidian Community-Plugins (`finnxwz`) mit historischem Zeitverlauf, Ökosystem-Ranking, Meilenstein-Prognosen und Aktivitätsmustern.

## Features

- **Automatische Plugin-Erkennung**: Findet alle veröffentlichten Community-Plugins unter deinem GitHub-Usernamen in `obsidianmd/obsidian-releases` (konfigurierbar über `config/plugins.config.json` inkl. `include`/`exclude`).
- **Trade-Republic-Scrubbing**: Große Download-Kennzahl und prozentuales Delta aktualisieren sich live beim Hovern (Desktop) oder Streichen (Touch) über den Chart.
- **3 Diagramm-Modi**: `Gesamt` (kumuliert), `Zuwachs` (täglich + 7-Tage-Durchschnitt) und `Seit Launch` (normalisierter Vergleich ab Tag 0).
- **Live-Abgleich im Browser**: Lädt sofort die statische `public/data/history.json` und ergänzt im Hintergrund die aktuellsten Zahlen direkt von `obsidianmd/obsidian-releases`.
- **Ökosystem & Muster**: Aktueller Rang unter allen Obsidian-Plugins, Top-X-%-Perzentil, Abstand zum nächsten Platz, Meilenstein-Prognose, Download-Heatmap und Wochentags-Analyse.
- **Light- & Dark-Mode**: GitHub-Neutraltöne mit gezielten Farbakzenten und `Poppins`-Typografie.

## Lokal starten

```bash
npm install
npm run dev
```

## Daten aktualisieren

```bash
# Historischen Verlauf komplett neu aus GitHub auslesen
npm run backfill

# Täglichen Snapshot auf heute aktualisieren
npm run update-stats
```

## Auf GitHub Pages veröffentlichen

1. Neues **öffentliches** GitHub-Repository anlegen (z. B. `obsidian-plugin-dashboard`) und dieses Projekt auf den Branch `main` pushen.
2. In den Repository-Einstellungen unter **Settings → Pages → Source** die Option **GitHub Actions** auswählen.
3. Unter **Settings → Actions → General → Workflow permissions** sicherstellen, dass **Read and write permissions** erlaubt sind (damit die tägliche Action `public/data/history.json` committen darf).

Danach aktualisiert `.github/workflows/update-and-deploy.yml` jeden Tag um `00:35 UTC` automatisch die Download-Statistiken und deployt die Webseite auf GitHub Pages.
