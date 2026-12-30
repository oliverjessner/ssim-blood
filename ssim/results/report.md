# SSIM-Benchmark · Ein Original, mehrere Kompressionsstufen

Gemessen wurde die Zeit für die vollständige Serie einschließlich einmaliger Vorbereitung des Originals. Die Eingaben lagen bereits als RGBA8 vor. Angegeben ist der Median in Millisekunden.

| Host | Motiv | Anzahl | ssim.js | Blood je Paar | Blood vorbereitet | Faktor |
|---|---|---:|---:|---:|---:|---:|
| Node.js | Foto | 1 | 18,13 | – | 4,94 | 3,67× |
| Node.js | Foto | 8 | 116,00 | 35,53 | 21,81 | 5,32× |
| Node.js | Foto | 16 | 218,75 | 80,48 | 45,26 | 4,83× |
| Node.js | Full-HD-Grafik | 1 | 47,03 | – | 8,82 | 5,33× |
| Node.js | Full-HD-Grafik | 8 | 311,76 | 59,31 | 38,13 | 8,18× |
| Node.js | Full-HD-Grafik | 16 | 607,76 | 122,87 | 73,38 | 8,28× |
| Chromium | Foto | 1 | 17,70 | – | 6,80 | 2,60× |
| Chromium | Foto | 8 | 107,80 | 51,20 | 30,00 | 3,59× |
| Chromium | Foto | 16 | 218,30 | 104,30 | 61,30 | 3,56× |
| Chromium | Full-HD-Grafik | 1 | 44,00 | – | 17,70 | 2,49× |
| Chromium | Full-HD-Grafik | 8 | 350,90 | 135,00 | 82,90 | 4,23× |
| Chromium | Full-HD-Grafik | 16 | 738,20 | 255,70 | 155,70 | 4,74× |

Der Faktor ist der Quotient der Mediane ssim.js / Blood vorbereitet. Bei einem Bildpaar entsprechen sich die beiden Blood-Pfade. Bei acht Varianten wurden alle JPEGs verglichen, bei 16 kamen alle WebPs hinzu. Die einzelne Variante ist JPEG mit Qualität 85.

## Ausgelieferte Bytes

| Browser | Roh | gzip | Brotli |
|---|---:|---:|---:|
| ssim.js 5.0.1 | 9231 | 4019 | 3525 |
| Blood inklusive Loader | 6341 | 3595 | 3305 |

Die native Linux-x64-Datei allein hat 43288 Byte. Die minimalen Testpakete aus npm pack belegen gepackt 18095 Byte für Node und 4040 Byte fürs Web. Das vollständige Vergleichspaket hat 77766 Byte und enthält weitere Funktionen, Dokumentation und Quelltexte. Die Paketgrößen sind daher keine Aussage über den Größenunterschied bei identischem Lieferumfang.

## Foto · 512 × 512

Das Original hat 791555 Byte. Für die beispielhafte Grenze SSIM ≥ 0,98 gilt folgende Auswahl. Die kleinste geeignete Datei ist WEBP Q50 mit 19290 Byte und SSIM 0,983567.

| Format | Qualität | Byte | SSIM |
|---|---:|---:|---:|
| JPEG | 95 | 95544 | 0,99910283 |
| JPEG | 85 | 53147 | 0,99689499 |
| JPEG | 75 | 39686 | 0,99469498 |
| JPEG | 65 | 33141 | 0,99282275 |
| JPEG | 50 | 27040 | 0,98952007 |
| JPEG | 35 | 22011 | 0,98194538 |
| JPEG | 25 | 17823 | 0,97671296 |
| JPEG | 15 | 12799 | 0,92687143 |
| WEBP | 95 | 80056 | 0,99807349 |
| WEBP | 85 | 39238 | 0,99394537 |
| WEBP | 75 | 25812 | 0,98924278 |
| WEBP | 65 | 23152 | 0,98726329 |
| WEBP | 50 | 19290 | 0,98356654 |
| WEBP | 35 | 15754 | 0,97765013 |
| WEBP | 25 | 13208 | 0,97119796 |
| WEBP | 15 | 10898 | 0,96074075 |

## Testgrafik · 1920 × 1080

Das Original hat 22435 Byte. Für die beispielhafte Grenze SSIM ≥ 0,98 gilt folgende Auswahl. Das Original bleibt die kleinste geeignete Datei.

| Format | Qualität | Byte | SSIM |
|---|---:|---:|---:|
| JPEG | 95 | 271320 | 0,99981209 |
| JPEG | 85 | 192524 | 0,99937759 |
| JPEG | 75 | 157746 | 0,99901133 |
| JPEG | 65 | 136666 | 0,99828285 |
| JPEG | 50 | 116185 | 0,99699005 |
| JPEG | 35 | 98426 | 0,99529453 |
| JPEG | 25 | 82562 | 0,99363563 |
| JPEG | 15 | 64081 | 0,99026739 |
| WEBP | 95 | 98622 | 0,99945457 |
| WEBP | 85 | 71272 | 0,99927437 |
| WEBP | 75 | 56286 | 0,99885840 |
| WEBP | 65 | 52930 | 0,99877092 |
| WEBP | 50 | 48776 | 0,99851058 |
| WEBP | 35 | 43824 | 0,99818566 |
| WEBP | 25 | 40248 | 0,99704927 |
| WEBP | 15 | 36800 | 0,99578774 |

## Prüfungen und Grenzen

Größte absolute Abweichung gegenüber ssim.js in den Prüfungen: 0. Die Validierung umfasst 32 echte Kompressionsvarianten, 32 Vergleiche im Rust-Testhost sowie 84 zusätzliche Testpaare für kleine Bilder, Randbehandlung, Transparenz und wiederholte Aufrufe. Die Prüfung aller 16.777.216 RGB8-Farbwerte ergab 0 Abweichungen für die ganzzahlige Luminanzformel.

Pro Fall liefen vier Aufwärmserien und 21 Messserien mit wechselnder Reihenfolge. Die Bibliotheken liefen nacheinander. Die Vorbereitung pro Original, die Auswertung und die Eingabekopien in Wasm sind enthalten. Ausgenommen sind einmaliger Modulstart, Anlegen der Arbeitsflächen, Lesen, Kodieren und Dekodieren. Diese Messung beschreibt den reinen SSIM-Schritt. Ein hoher SSIM-Wert garantiert keine visuell verlustfreie Darstellung.

Die Umgebung war Linux x64 mit AMD EPYC 9V74 80-Core Processor, Node.js v24.24.0, Chromium 158.0.8127.0 und Blood 0.0.28. Ein Testlauf je Host auf virtueller Hardware mit zwei Motiven. Für eine Veröffentlichung sind unabhängige Wiederholungen, weitere Motive und Tests auf Apple Silicon erforderlich.
