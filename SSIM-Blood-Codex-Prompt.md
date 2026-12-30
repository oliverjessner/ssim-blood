# Codex-Auftrag für ssim-blood

Entwickle im aktuellen Repository eine kleine Bibliothek für Gaussian SSIM mit einem gemeinsamen Blood-Kern. Implementiere, teste und benchmarke die Bibliothek. Der wichtigste Anwendungsfall ist BulkPixel. Ein Original wird gegen viele gleich große, unterschiedlich stark komprimierte Varianten verglichen. Das Ziel sind dieselben SSIM-Werte wie bei ssim.js 5.0.1, geringere Laufzeiten und kleinere ausgelieferte Pakete bei null externen Laufzeitabhängigkeiten.

Lies AGENTS.md und den vorhandenen Code. Arbeite auf einem eigenen Branch und erhalte fremde Änderungen. Wenn du das begleitende Benchmark-Archiv hast, lies dessen README, übernimm geeignete getestete Teile und reproduziere zuerst die Ausgangsmessung. Halte den alten Benchmark als Vergleich fest. Der Auftrag funktioniert auch ohne Archiv. Schreibe Code und Dokumentation auf Englisch und berichte mir auf Deutsch. Kein Push, Merge oder Publish in diesem Auftrag.

## 1. Genau drei Integrationen

| Ziel | Paketvorschlag | Umsetzung |
|---|---|---|
| Node.js | @oliverj/ssim-blood | npm, natives Addon über die C-API von node_api.h, kleiner ESM-Loader und .d.ts |
| Tauri | ssim-blood | crates.io, sichere Rust-API um eine statisch gelinkte Blood-Bibliothek |
| Browser | @oliverj/ssim-wasm | npm, eigenständiges SIMD128-Wasm mit kleinem ESM-Loader und .d.ts |

Kein CLI, keine eigene Bilddecodierung, keine UI. Priorisiere macOS ARM64 auf Apple Silicon und Linux x64. Prüfe unterstützte CPU-Features und die Build-Ziele der gepinnten Blood-Version. Verwende für die Reproduktion 0.0.28. Dokumentiere Build-Voraussetzungen, Mindestversionen und tatsächlich getestete Zielsysteme.

0 deps bedeutet keine externen npm-Abhängigkeiten, auch keine optionalen oder Peer-Pakete, keine externen Rust-Crates einschließlich build-dependencies, keine kopierten Drittanbieterbibliotheken, kein Download bei Installation oder Ausführung. Standardbibliotheken, Compiler-Runtimes und Betriebssystem-APIs sind erlaubt. Verwende weder napi-rs noch node-addon-api, bindgen, cc oder wasm-bindgen. Nur ein isoliertes, privates Test- und Benchmark-Projekt darf gepinnte Vergleichsbibliotheken und Messwerkzeuge nutzen. Prüfe npm pack, Offline-Installation mit deaktivierten Skripten sowie cargo package und cargo tree am entpackten Artefakt. Für Rust verwende build.rs mit std::process::Command, BLOOD aus dem lokalen PATH und OUT_DIR für den Build. Teste den Host ohne Tauri-Abhängigkeit in der Crate.

## 2. Öffentliche API

Entwirf eine typsichere API für dicht gepacktes RGBA8. Unterstütze Uint8Array, Uint8ClampedArray, Node-Buffer und korrekte Byte-Offsets. Das Browser-Modul darf einmal asynchron initialisiert werden. Die Kernaufrufe sollen danach synchron und ohne weitere Abhängigkeiten möglich sein.

```js
const score = ssim(original, variant);
const reference = prepare(original);
try {
  const values = reference.compareMany(variants);
  const single = reference.compare(variant);
} finally {
  reference.dispose();
}
```

Jedes Bild hat data, width und height. Liefere den mittleren SSIM-Wert als Zahl, bei compareMany ein Float64Array in Eingabereihenfolge. Der Score ist kein Prozentsatz. Die Rust-API soll die gleichen Operationen mit Slices, Result und Drop bieten. Zeige ein minimales Beispiel für Tauri mit bereits decodierten Bildern im Rust-Backend.

Prüfe einmalig das Original und speichere nur verkleinerte Luminanz sowie die lokalen Mittelwerte und zweiten Momente. Vermeide eine Referenz auf veränderbare Eingabedaten nach Rückkehr. Pro Kandidat nur neue Luminanz, ihre Statistik und das Kreuzmoment berechnen. Ersetze den Referenzcache niemals mit Kandidatendaten. Arbeite im Vergleich mit wiederverwendbarem, begrenztem Arbeitsbereich. Halte die Speicherbelegung unabhängig von der Anzahl der Varianten bis auf die Ergebnisliste. Miss den Spitzenverbrauch.

## 3. Exakte Vergleichsgrundlage

Verankere ssim.js@5.0.1 als feste Referenz und prüfe zusätzlich eine neuere veröffentlichte Version, falls vorhanden. Verwende den Standardaufruf ssim(a, b).mssim ohne lokale Karte. Gaussian mit Fenster 11 × 11, Sigma 1,5, K1 = 0,01, K2 = 0,03 und L = 255. Getrennte horizontal-vertikale Faltung mit gültigen Fenstern, Float64, normalisierten Gewichten und Populationsmomenten. Alpha wird wie in der Referenz ignoriert. Vergleiche mit dem schnelleren Weber-Modus nur separat.

Teste die folgende 22-Bit-Ganzzahlformel für die Luminanz und stelle die Gleichheit für alle 16.777.216 RGB8-Farben mit der MATLAB-Rundung aus der Referenz sicher.

```text
Y = (1253829 * R + 2462237 * G + 478238 * B + 2097152) >> 22
```

Für den Wang-Modus gilt F = max(1, round(min(width, height) / 256)). Runde die einzelnen Luminanzen vor dem Mitteln. Verwende ein F × F-Boxfilter mit Padding floor((F − 1) / 2), symmetrischer Randspiegelung und aufgerundeten Zieldimensionen. Behalte nach der Mittelung die Nachkommastellen. Prüfe exakt die Reihenfolge der Operationen, gerade und ungerade Faktoren sowie die Normierung am Quellcode. Keine heimliche Reduktion der Auflösung oder Genauigkeit.

Abnahmekriterium für jede Eingabe ist ein absoluter Fehler ≤ 1e-10 gegenüber der Referenz. Melde den größten Fehler, ungültige Zahlen und die Zahl bitgleicher Scores. Vergleiche bei verfügbarer Quelle auch die veröffentlichten Referenzdaten der SSIM-Autoren. Weise externe Tests nur aus, wenn sie gelaufen sind.

## 4. Optimierung und Sicherheit

- Vergleiche skalare, automatisch vektorisierte und explizite SIMD-Varianten. Teste mindestens SIMD-Luminanz, symmetrische Gaußgewichte, getrennte Datenebenen, Zeilenpuffer und die Wiederverwendung der Originalstatistik. Prüfe F = 1, 2, 3, 4 und größere Faktoren. Vergleiche die Assembly auf ARM64 und x64 sowie die Wasm-Instruktionen.
- Miss --opt 3, s und z sowie unterstütztes LTO. Prüfe die Genauigkeit bei jedem Build. Entferne ungenutzte Symbole und Messvarianten. Wähle das kleinste Artefakt, das die Laufzeitziele noch erfüllt.
- Leihe native Eingabepuffer synchron. Verhindere ungültige, überlappende oder gleichzeitig veränderte Speicherbereiche. Prüfe Größenüberläufe, falsche Längen, unterschiedliche Bildabmessungen, Bilder unter 11 × 11 und Entsorgung. Behandle Blood-Traps sofort auf demselben Thread. Ein fehlerhafter Aufruf darf keinen gültigen Score erzeugen.
- Rechne im Browser die Kopie in den Wasm-Speicher in die öffentliche Laufzeit ein. Verwalte Speicher, erneuere Views nach memory.grow und verwirf eine Instanz nach einem Trap. Unterscheide einmalige Initialisierung, wiederverwendbare Arbeitsfläche und Vorbereitung des Originals.

## 5. Benchmark mit einem Original und vielen Varianten

Führe die Tests wirklich aus. Vergleiche mindestens ein Foto, eine UI-Grafik in Full HD und weitere unterschiedliche Motive bis 4K. Verwende echte JPEG- und WebP-Encodes mit Qualitätsstufen 95, 85, 75, 65, 50, 35, 25 und 15. Decodiere vor der Zeitmessung und verwende bytegleiche RGBA8-Puffer. Speichere Herkunft, Encoder-Versionen, Einstellungen, Abmessungen, Dateigrößen, Prüfsummen und sämtliche Einzelwerte. Die Codecs gehören ausschließlich in den Benchmark.

Teste ein Original gegen 1, 2, 4, 8 und 16 Varianten. Vergleiche für jeden Umfang diese drei Wege.

1. ssim.js mit der öffentlichen API für jedes Paar.
2. Blood mit unabhängiger Neuberechnung des Originals für jedes Paar.
3. Blood mit einmaliger Vorbereitung des Originals innerhalb jeder gemessenen Serie, anschließend alle Kandidaten.

Halte das Vorbereiten des Originals innerhalb des Timers. Weise reinen Durchsatz mit schon vorbereiteter Referenz, Arbeitsbereichsaufbau, Kaltstart sowie einen optionalen vollständigen Codec-Durchlauf separat aus. Zeige zusätzlich, ab welcher Serienlänge sich der Cache lohnt. Für ein Beispiel mit SSIM ≥ 0,98 finde die kleinste getestete Datei. Prüfe auch das Original als Kandidaten. Kein Rückschluss von einem Score auf garantierte Unsichtbarkeit.

Starte mit mindestens fünf Aufwärmrunden und 30 gemessenen Serien je Hauptfall über mehrere frische Prozesse. Randomisiere die Methodenreihenfolge und nutze identische Kandidatenreihenfolgen für gepaarte Vergleiche. Niemals konkurrierende Benchmarks gleichzeitig ausführen. Verbrauche und validiere jede Ausgabe. Gib p50, p95, Streuung, Varianten pro Sekunde, Speicher und Konfidenzintervalle der gepaarten Laufzeitverhältnisse an. Kein Sieg bei unklarer Messlage. Teste macOS ARM64 möglichst auf dem M2 Pro und Linux x64. Vergleiche bei Rust auch mit einer gleichwertigen nativen Referenz, falls verfügbar.

## 6. Größenbudget und Abschluss

- Browser mit esbuild 0.28.2, bundle, minify, ESM, ES2022, ohne Sourcemap und ohne Inline-Lizenzkommentare messen. Verwende die komplette öffentliche API. Addiere die separat komprimierten Bytes von Loader und Wasm. Die gemessene Referenz ssim.js 5.0.1 hat 9.231 Byte roh, 4.019 Byte gzip und 3.525 Byte Brotli. Verifiziere die Zahlen erneut und unterbiete alle drei.
- Node mit npm pack, installierten Bytes und benötigtem Code je Ziel vergleichen. Bei mehreren vorgebauten Binaries die gesamte Distribution beziffern. Für Rust Größe des .crate und Mehrgröße eines gestrippten Release-Hosts mit und ohne tatsächlich verwendete Bibliothek ermitteln. Kein Vergleich einer einzelnen Wasm-Datei mit einem kompletten npm-Archiv.
- Zeige pro Ziel und Vergleich getrennt, ob Korrektheit, Geschwindigkeit, Größe und 0 deps erreicht wurden. Sobald ein Ziel offen ist, profiliere den Engpass, teste mindestens zwei konkrete Verbesserungen und dokumentiere die verbleibende Lücke. Ändere weder die Bezugsgröße noch den Funktionsumfang, um ein Ergebnis schönzurechnen.
- Liefere reproduzierbare Build-, Test- und Benchmark-Befehle, Rohdaten in JSON/CSV, einen kurzen Bericht mit Versionen und Hardware, eine englische README mit Beispielen und CI für Tests, Paketinhalt und Größenbudgets. Keine instabilen harten Zeitgrenzen auf geteilten CI-Maschinen.

Primärquellen sind [ssim.js](https://github.com/obartra/ssim), [die SSIM-Autoren](https://ece.uwaterloo.ca/~z70wang/research/ssim/), [Blood FFI](https://github.com/anomalyco/blood/blob/dev/docs/guide/ffi.md) und [Blood Performance](https://github.com/anomalyco/blood/blob/dev/docs/guide/perf.md).
