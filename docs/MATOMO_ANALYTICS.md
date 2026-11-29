# ThrowOff – Matomo Analytics Integration (Hetzner)

ThrowOff ist vollständig für die datensparsame, **cookie-freie Nutzungsanalyse** über die bestehende selbst gehostete Matomo-Instanz auf dem Hetzner-Server (`https://analytics.vapomarkt.de`) vorbereitet – analog zur Integration bei **VapoMarkt**.

> **Sicherheits-Standard:** Solange `MATOMO_URL` und `MATOMO_SITE_ID` nicht beide gültig gesetzt sind, bleibt Analytics vollständig inaktiv (`No-Op`). Es gibt bewusst **keinen Default `siteId=1`**, damit ThrowOff-Daten niemals versehentlich in die VapoMarkt-Property (Site-ID `1`) laufen.

---

## 1. Aktivierung auf dem Hetzner-Server (ca. 2 Minuten)

### Schritt 1: Neue Website in Matomo anlegen

1. In der bestehenden Matomo-Instanz anmelden: `https://analytics.vapomarkt.de`
2. **Administration (Zahnrad)** → **Websites** → **Verwalten** → **Neue Website hinzufügen**:
   - **Name:** `ThrowOff`
   - **URLs:** `https://throwoff.app`
   - **Nur Besuche und Aktionen tracken, wenn die URL mit einer der obigen URLs beginnt:** optional aktivieren *(falls die native Mobile-App ebenfalls dieselbe Site-ID nutzt, reicht `https://throwoff.app`, da die App URLs unter `https://throwoff.app/app/...` sendet)*
   - **Zeitzone:** `Deutschland – Berlin`
   - **Währung:** `Euro (EUR)`
3. Die von Matomo vergebene **Site-ID** notieren (z. B. `2`).
4. Unter **Privatsphäre → Daten anonymisieren** kurz prüfen (in der Instanz durch VapoMarkt in der Regel bereits global aktiv):
   - IP-Adressen anonymisieren (**2 Bytes** kürzen)
   - **Do-Not-Track** unterstützen

### Schritt 2: Umgebungsvariablen in `.env.prod` setzen

Auf dem Hetzner-Server `/srv/throwoff/shared/env/.env.prod` öffnen und ergänzen:

```dotenv
MATOMO_URL=https://analytics.vapomarkt.de
MATOMO_SITE_ID=2
```

> **Kein Docker-Image-Rebuild nötig!** `MatomoLoader` liest `MATOMO_URL` und `MATOMO_SITE_ID` erst zur Laufzeit serverseitig (`await connection()` innerhalb von `<Suspense fallback={null}>` im Root-Layout).

### Schritt 3: Web-Container neu starten

```bash
cd /srv/throwoff/repo   # bzw. aktuelles Deploy-Verzeichnis
IMAGE_TAG="$(git rev-parse HEAD)" docker compose \
  --env-file /srv/throwoff/shared/env/.env.prod \
  -f docker-compose.prod.yml up -d --no-deps --force-recreate app
```

*(Falls das Deployment ohnehin über `/srv/throwoff/deploy/update-app "$(git rev-parse HEAD)"` erfolgt, übernimmt der Neustart die neuen Werte automatisch.)*

### Schritt 4: Funktion & Cookieless-Betrieb prüfen

1. `https://throwoff.app` im Browser öffnen (ohne aktiviertes *Do Not Track* und ohne Adblocker).
2. In den DevTools → **Netzwerk**:
   - `https://analytics.vapomarkt.de/matomo.js` wird geladen (`200`).
   - Beim Seitenaufruf und bei Routenwechseln (`/dashboard`, `/termine`, `/team`, …) geht ein Ping an `https://analytics.vapomarkt.de/matomo.php` (`204`).
3. In den DevTools → **Anwendung → Cookies**:
   - Es werden **keine** `_pk_id.*`- oder `_pk_ses.*`-Tracking-Cookies gesetzt.
4. In Matomo → **Besucher → Echtzeit** erscheint der Besuch sofort mit sauberem Seitentitel (`Startseite | ThrowOff`, `Dashboard | ThrowOff`, …).

---

## 2. Optional: Content-Security-Policy (Host-nginx)

Falls im Host-nginx für `throwoff.app` eine `Content-Security-Policy` aktiv ist oder später ergänzt wird (analog VapoMarkt), muss die Matomo-Origin in folgenden Direktiven freigegeben sein:

- `script-src`: `https://analytics.vapomarkt.de`
- `connect-src`: `https://analytics.vapomarkt.de`
- `img-src`: `https://analytics.vapomarkt.de`

---

## 3. Optional: Expo Mobile App (`apps/mobile`)

Die native App unterstützt ebenfalls cookieless Matomo über die offizielle **Matomo HTTP Tracking API** (`POST /matomo.php`, ohne zusätzliche native SDKs oder Cookies):

- Für lokale Tests in `apps/mobile/.env` setzen:
  ```dotenv
  EXPO_PUBLIC_MATOMO_URL=https://analytics.vapomarkt.de
  EXPO_PUBLIC_MATOMO_SITE_ID=2
  ```
- Für EAS-Builds in `apps/mobile/eas.json` unter `build.preview.env` und `build.production.env` ergänzen (oder als EAS Environment Variable hinterlegen).
- Mobile-Screens werden sauber unter `https://throwoff.app/app/...` (mit Präfix `App: … | ThrowOff`) erfasst. Alternativ kann in Matomo auch eine eigene Site-ID speziell für die Mobile-App angelegt werden.

---

## 4. Datenschutz & Erfasste Daten (DSGVO)

Die Integration folgt strikt dem Datensparsamkeits-Prinzip von VapoMarkt und ThrowOff:

- **Cookieless:** Clientseitig wird vor dem ersten Ping `["disableCookies"]` gesetzt. Es werden keine Analyse-Cookies gesetzt und kein geräteübergreifendes Tracking durchgeführt.
- **Do-Not-Track & Opt-out:** Ist im Browser *Do Not Track* (`navigator.doNotTrack === "1"`) oder ein lokales Opt-out (`localStorage["throwoff_matomo_opt_out"] = "true"`) aktiv, wird `matomo.js` **gar nicht erst geladen**.
- **Keine PII & keine Geheimnisse in URLs:**
  - Einladungslinks `/invite/<token>` werden auf `/invite/[token]` anonymisiert (inkl. neutralem Seitentitel `Team-Einladung | ThrowOff`, ohne Vereins-/Teamnamen).
  - Dynamische IDs in Druck- und Detail-Routen (`/druck/buffet/[eventId]`, `/druck/training/[eventId]`, `/termine/[eventId]`) werden normalisiert.
  - Sensible Query-Parameter (`email`, `next`, `token`, `code`, `state`, `eventId`, `playId`, `teamId`, …) werden komplett entfernt; nur sichere Parameter (`tab`, `mode`, `calendarConnected`, `utm_*`) bleiben erhalten.
- **Keine Benutzer-IDs (`setUserId`)** und keine personenbezogenen Daten in Events.

### Erfasste Custom Events (`Verhalten → Ereignisse`)

| Kategorie | Aktion | Label-Beispiel (`wert\|plattform`) | Bedeutung |
| --- | --- | --- | --- |
| `Auth` | `login` | `password\|web`, `otp\|pwa`, `passkey\|web` | Erfolgreiche Anmeldung nach Methode |
| `Auth` | `register` | `password\|web`, `otp\|pwa` | Erfolgreiche Registrierung |
| `Auth` | `logout` | `web` / `pwa` | Abmeldung |
| `Onboarding` | `setup_completed` | `with_league\|web`, `without_league\|pwa` | Verein/Mannschaft eingerichtet |
| `Onboarding` | `invite_claimed` | `PLAYER\|pwa`, `PARENT\|web`, `COACH\|web` | Einladungslink eingelöst (nur Rollen-Enum) |
| `Engagement` | `rsvp_updated` | `ACCEPTED\|pwa`, `MAYBE\|web`, `DECLINED\|pwa` | Termin-Rückmeldung (ohne Absagegrund) |
| `Navigation` | `team_switched` | `web` / `pwa` | Wechsel zwischen Mannschaften |

---

## 5. Textbaustein für die Datenschutzerklärung (analog VapoMarkt)

> **Webanalyse mit Matomo**
> Wir nutzen die Open-Source-Software Matomo zur statistischen Auswertung der Nutzung von ThrowOff. Matomo wird auf unseren eigenen Servern in Deutschland betrieben; eine Datenweitergabe an Dritte findet nicht statt.
> - **Cookieless Tracking:** Matomo wird ohne Tracking-Cookies betrieben. Es werden keine Analyse-Cookies auf Ihrem Endgerät gespeichert und kein geräteübergreifendes Tracking durchgeführt.
> - **IP-Anonymisierung:** Ihre IP-Adresse wird vor der Speicherung um 2 Bytes gekürzt, sodass kein direkter Rückschluss auf Ihre Person möglich ist.
> - **Do-Not-Track:** Wenn Sie in Ihrem Browser die „Do Not Track“-Einstellung aktiviert haben, wird Ihr Besuch nicht erfasst und das Analyse-Skript nicht geladen.
> - **Rechtsgrundlage:** Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an der statistischen Auswertung zur Verbesserung des Angebots).
