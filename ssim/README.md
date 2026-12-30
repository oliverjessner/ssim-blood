# SSIM Blood · Benchmark-Prototyp

Der [Messbericht](results/report.md) führt alle Serien und Kompressionsvarianten auf. [timings.csv](results/timings.csv) enthält die Mediane und p95, [scores.csv](results/scores.csv) die einzelnen SSIM-Werte und Dateigrößen. Die Messreihen und die Reihenfolge der Läufe liegen als JSON im selben Verzeichnis. Der vollständige Codex-Auftrag liegt im Hauptordner des Archivs.

## Was bereits läuft

- Ein Blood-Kern in core/kernel.blood für das Gaussian-Standardprofil von ssim.js 5.0.1. Eine Referenz wird einmal vorbereitet. Sie kann gegen viele gleich große RGBA8-Bilder verglichen werden.
- Ein natives Linux-x64-Addon für Node.js mit der C-Schnittstelle aus node_api.h und ein SIMD128-Wasm-Modul mit kleinem ESM-Loader. Beide Adapter nutzen denselben Blood-Quelltext und haben null externe Laufzeitabhängigkeiten. Die npm-Abhängigkeiten des privaten Messprojekts sind ausschließlich für Benchmarks und Tests vorgesehen.
- Der Rust-Testhost rust.rs prüft das statische Linken und die Ergebnisse für alle 32 Dateien. Eine veröffentlichbare Crate, eine Tauri-Integration, Apple-Silicon-Builds und eine endgültige API sind Aufgaben für den Codex-Auftrag.
- Die Testadapter unterstützen Bildseiten von 11 bis 16.384 Pixeln. Verwende vertrauenswürdige, vollständig dekodierte und unveränderliche RGBA8-Puffer. Der Benchmark implementiert weder beliebige Optionen von ssim.js noch eine lokale SSIM-Karte. Es gibt keine automatische Qualitätswahl im Bibliothekskern.

## Reproduktion unter Linux x64 mit AVX2

Benötigt werden Blood 0.0.28, Clang und LLD 19.1.7 einschließlich wasm-ld, rustc 1.85.1, Node.js 24.24.0 mit passenden C-Headern, npm, ImageMagick 7 mit JPEG und WebP sowie Chromium. Im Test lief Chromium Headless 158.0.8127.0. Siehe ssim-data/manifest.json für die genauen Codec-Versionen. Die Werkzeuge müssen im PATH liegen.

Das Archiv enthält Quellen und Messergebnisse. Die Testdateien entstehen lokal mit dem Generator. Der Generator lädt genau ein Referenzfoto per curl, falls es nicht bereits als ssim-data/astronaut.png vorliegt. Er prüft die fest hinterlegte Prüfsumme. Das zweite Motiv entsteht als synthetisches UI-Testmuster. Für eigene Messungen zuerst eine Arbeitskopie des Archivs anlegen, da die Skripte die Ergebnisdateien ersetzen.

Aus dem Hauptordner des entpackten Archivs ausführen.

```bash
export NODE_INCLUDE=/pfad/zu/node/include/node
export CHROME_PATH=/pfad/zu/chromium
node ssim-data/generate.cjs
cd ssim
npm ci --ignore-scripts --no-audit --no-fund
bash build.sh
node validate.mjs
node sizes.mjs
node pack.mjs
node node.mjs
node browser.mjs
node report.mjs
```

Der Browser-Test verwendet eine lokal abgefangene Testseite mit Daten aus dem Dateisystem. CHROME_PATH darf entfallen, falls Playwright bereits einen passenden Chromium-Browser installiert hat. Zum erneuten Erzeugen der Tabellen aus vorhandenen Rohdaten genügt im Verzeichnis ssim der Befehl `node report.mjs`.

## Messverfahren

Die Benchmarks starten mit exakt denselben RGB-Daten und einem deckenden Alpha-Kanal. Die Szenarien sind ein JPEG in Q85, acht JPEGs sowie acht JPEGs zusammen mit acht WebPs. Die Qualitätsstufen sind 95, 85, 75, 65, 50, 35, 25 und 15. Die Implementierungen laufen nacheinander. In jeder Runde werden sowohl Varianten als auch Methoden mit konstantem Seed durchmischt. Jeder Score wird gegen den Standardaufruf von ssim.js mit absoluter Toleranz 1e-10 geprüft.

Die Referenz nutzt die öffentliche API von ssim.js. Blood verwendet einen vorab reservierten Speicherbereich. Der Pfad bloodPairwise berechnet die Referenzstatistik in jeder Paarung neu. Der Pfad bloodPrepared berechnet sie genau einmal je gemessener Serie. Die Kopie nach Wasm ist in beiden Browserzeiten enthalten. Im nativen Adapter wird das Bild nur geliehen. Die Daten bleiben während der Messung im Arbeitsspeicher. Untersucht wurde die Geschwindigkeit der SSIM-Auswertung. Transkodierung, Festplattenzugriffe, Modulstart und Reservierung der Arbeitsfläche sind nicht im Zeitfenster.

Der Messwert ist jeweils der Median der kompletten Serie. MAD ist der Median der absoluten Abweichungen vom Median. p95 ist das empirische 95-%-Quantil. Die Beschleunigung ist das Verhältnis der Mediane. Der gesonderte Vergleich mit dem paarweisen Blood-Pfad zeigt den Effekt der Referenzwiederverwendung. Die Messung auf zwei Motiven in einer virtuellen Maschine ist eine erste technische Prüfung.

Der Blood-Kern nutzt acht Ebenen mit je vier zusätzlichen Float64-Werten als SIMD-Puffer. Die Arbeitsfläche benötigt 64 × (Anzahl verkleinerter Pixel + 4) Byte. Das sind 4.194.560 Byte für das Foto und 8.294.656 Byte für die Full-HD-Grafik. Wasm hält zusätzlich eine RGBA8-Eingabefläche. Weniger Rechenzeit geht hier mit diesem Speicherbedarf einher. Der Prototyp verwaltet den Arbeitsbereich je Bildgröße. Vor einer Veröffentlichung sind Lebensdauer, Fehlerbehandlung und Wiederverwendung des Speichers weiter zu testen.

Die Web-Größe wird für beide ESM-Einstiege mit esbuild 0.28.2, ES2022, Minifizierung und ohne Source Maps ermittelt. Die getrennt komprimierten Bytes des Loaders und des Wasm-Moduls werden addiert. pack.mjs erstellt und installiert lokale Testpakete ohne Netz und ohne Installationsskripte. Das native Testpaket enthält nur Linux x64. Es fehlen insbesondere weitere Plattformen, Dokumentation und Typen. Die npm-Größen sind deshalb eine Momentaufnahme. Es wurde nichts veröffentlicht.

## Primärquellen

- [SSIM und Referenzverfahren](https://ece.uwaterloo.ca/~z70wang/research/ssim/)
- [ssim.js](https://github.com/obartra/ssim) und [Version 5.0.1](https://registry.npmjs.org/ssim.js/-/ssim.js-5.0.1.tgz)
- [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28)
- [NASA-Testfoto von Eileen Collins über scikit-image](https://scikit-image.org/docs/0.24.x/api/skimage.data.html#skimage.data.astronaut)
