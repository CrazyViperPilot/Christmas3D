# ❄️ Operation Nordpol: Die frechen Eis-Kobolde

Ein buntes **WebXR-3D-Weihnachtsspiel** für die **Meta Quest 3** (mit Three.js & TypeScript) – speziell gemacht für Kinder (8 & 10 Jahre) zum **Abwechselnd-Spielen (Pass-and-Play)** auf einer gemeinsamen Brille!

---

## 🎄 Highlights
- **Zweisprachig (Deutsch & Polnisch):** Alle Menüs, Auszeichnungen, 3D-Tafeln und die 3D-VR-Tastatur (inkl. `Ä Ö Ü` sowie `Ą Ć Ę Ł Ń Ó Ś Ź Ż`) lassen sich per 1 Klick auf der Startseite und direkt in VR zwischen **🇩🇪 Deutsch** und **🇵🇱 Polski** umschalten.
- **Direkt im Meta-Quest-3-Browser spielbar** – keine App-Installation, kein Kabel, kein Entwicklerkonto nötig.
- **Zwei Werkzeuge in den Händen (Linkshänder-Tausch per 1 Klick):**
  - **Zuckerstangen-Werfer:** Glitzer-Schneebälle mit kindgerechter Zielhilfe & buntem **Glitzer-Turbo** bei Gold-Geschenken.
  - **Sternen-Lasso:** Magischer Sternen-Zauberstab, der fallengelassene Geschenke heranzieht und mit Schlitten-Magnet in den Weihnachtsschlitten wirft.
- **3 freche Eis-Kobold-Arten & Boss-Finale:**
  - *Schlepper*, *Backblech-Rodler* und *Schneemann-Verstecker* in 3 Wellen (~2:50 Min. pro Runde).
  - Im Finale wartet der tollpatschige **Riesen-Schneemann-Boss**, der Stück für Stück (Hut & Kopf → Schneekugel → Mega-Geschenk) zerlegt wird – inklusive **Polarlicht-Feuerwerk**!
- **Gemacht für 1 Meta Quest 3 & mehrere Kinder (Pass-and-Play):**
  - Eigene **Spielerinnen-Profile** (Name, Avatar-Symbol & Lieblingsfarbe) – anlegbar direkt auf der Startseite **oder** in VR über die **deutsche 3D-QWERTZ-Tastatur**.
  - Getrennte **Top-Bestenlisten** für **Schneeflocke (8 J.)** und **Nordpol-Profi (10 J.)**, lustige Medaillen nach jeder Runde und ein **„Brille weitergeben!“-Wechselscreen**.
  - **Schwestern-Team-Modus:** Gemeinsam denselben Schlitten bis zum Team-Ziel (25 Geschenke) vollmachen!
- **Optionaler Wohnzimmer-Modus (Mixed Reality):** Auf der Meta Quest 3 lässt sich per Farb-Passthrough (`immersive-ar`) direkt im echten Wohnzimmer spielen, während es schneit und magische Schnee-Portale leuchten. *(Experimentell: Laufwege und Boss sind noch auf die große Winterlichtung ausgelegt.)*
- **Prozedurales Weihnachts-Sounddesign & Haptik:** Schlittenglocken, Kobold-Kichern, Kombo-Pling, Boss-Poltern, Sieges-Jingle und Quest-3-Controller-Vibration – ganz ohne externe Audiodateien.

---

## 🎮 Steuerung

### Auf der Meta Quest 3
| Aktion | Steuerung |
|---|---|
| **Schneeball werfen / 3D-Menü klicken** | Trigger an der Werfer-Hand (standardmäßig **Rechts**) |
| **Sternen-Lasso (ziehen & in den Schlitten werfen)** | Trigger oder Grip an der Lasso-Hand (standardmäßig **Links**) gedrückt halten & beim Loslassen werfen |
| **Werfer & Lasso tauschen** | Im 3D-Hauptmenü auf **„✋ Rechts / 🤚 Links“** klicken |

### Im normalen Browser (Desktop-Vorschau)
| Aktion | Steuerung |
|---|---|
| **Umschauen** | Linke Maustaste ziehen oder `WASD` / Pfeiltasten |
| **Schneeball werfen / 3D-Menü klicken** | Linksklick (kurz) oder `Leertaste` |
| **Sternen-Lasso** | Rechtsklick oder Taste `E` |
| **Ton an/aus** | Taste `M` oder Button oben rechts |
| **Direkt zum Boss-Finale springen** | Taste `B` oder Button **„Boss-Finale (B)“** |
| **Glitzer-Turbo testen** | Taste `T` |
| **Zurück zum 3D-Menü** | `ESC` |

---

## 🚀 Auf der Meta Quest 3 spielen (über GitHub Pages – empfohlen)
WebXR benötigt im Meta-Quest-Browser eine **HTTPS**-Verbindung. Mit dem enthaltenen Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) geht das automatisch:

1. In diesem GitHub-Repository unter **Settings → Pages → Build and deployment** als Quelle **GitHub Actions** auswählen (nicht „Deploy from a branch“, sonst wird nur unbrauchbarer Quellcode veröffentlicht).
2. Auf `main` pushen – GitHub baut und veröffentlicht das Spiel automatisch unter:
   `https://<dein-github-name>.github.io/Christmas3D/`
3. Diesen Link im **Meta Quest Browser** öffnen, als Lesezeichen speichern und auf **„In VR starten (Winterlichtung)“** oder **„Im Wohnzimmer starten (Mixed Reality)“** tippen!

---

## 💻 Lokal entwickeln & im WLAN testen

```bash
# Abhängigkeiten installieren
npm install

# Normale Entwicklung im Browser (http://localhost:5173)
npm run dev

# Mit lokalem HTTPS für direkte Tests im WLAN auf der Meta Quest 3
npm run dev:https

# TypeScript-Prüfung & Produktions-Build
npm run build
```

---

## 📚 Dokumentation

- [Architektur](docs/ARCHITECTURE.md)
- [Projektstandards](docs/STANDARDS.md)
- [Review vom 22.12.2026](docs/reviews/2026-12-22-projekt-review.md) und [Verbesserungsplan](docs/superpowers/plans/2026-12-22-verbesserungen.md)
