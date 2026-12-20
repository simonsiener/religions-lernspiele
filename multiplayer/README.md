# Abraham – Online-Koop (Pilot)

**Status:** Testetappe Ur – Die Herde. Zwei unabhängige Browser auf zwei Geräten, ohne Schülerkonto. Abraham ist der Spielraum-Ersteller und berechnet die Spielwelt; Sara sendet Bewegungs- und Aktionsbefehle. Beide sammeln gemeinsam fünf Schafe und Münzen, teilen sechs Herzen, erreichen das Ziel gemeinsam und beantworten dieselbe Lernfrage. Sara lenkt mit F (Touch: Stab-Taste) nahe Tiere kurz ab. Kein Multiplayer-Fortschritt und keine Namen im Einzelspielstand. Die restlichen Etappen und das Höhlenlevel sind noch nicht im Online-Modus verfügbar.

## Öffentliche, verschlüsselte Spielräume (Cloudflare Workers Free)

1. Ein Cloudflare-Konto einrichten, **Workers Free** verwenden. Kein kostenpflichtiges Upgrade erforderlich.
2. Repository lokal klonen, Node.js/npm installieren, Terminal im Ordner `multiplayer` öffnen.
3. Einmalig mit `npx wrangler login` anmelden. Danach `npx wrangler deploy` ausführen. Die Konfiguration erzeugt einen SQLite-backed Durable Object pro temporärem privaten Raum. Den ausgegebenen HTTPS-Worker-URL kopieren.
4. Auf beiden Geräten das Lernspiel öffnen und im Menü »Online zu zweit spielen« die Server-Adresse eintragen (HTTPS wird automatisch in WSS übersetzt). Alternativ kann die Lehrkraft den Link `https://simonsiener.github.io/religions-lernspiele/?server=HTTPS-WORKER-URL` mit der URL als URL-kodiertem Parameter weitergeben. Ein Schüler erstellt den Raum, der andere gibt den zehnstelligen Code ein.

Der Worker akzeptiert ausschließlich die Herkunft `https://simonsiener.github.io`, nur zwei Teilnehmer pro Raum und keine öffentliche Raumliste. Räume verfallen beim Trennen. Es werden keine Spielstände, Chatnachrichten oder Schülernamen im Worker gespeichert; betriebliche Logs/Verbindungsdaten des Hosting-Anbieters und dessen Datenschutzbedingungen bleiben zu prüfen. Das Free-Kontingent und Schul-WLAN vor dem Unterricht testen. Ein Abbruch der Verbindung beendet den Raum; automatische Wiederaufnahme ist noch nicht implementiert.

## Lokaler Test (ohne Cloudflare)

Nur für ein vertrauenswürdiges lokales Netzwerk; nicht im Internet veröffentlichen. Python 3 mit `websockets>=14` installieren. Im Repository zwei Terminals öffnen:

```sh
python -m http.server 8000
python multiplayer/local_relay.py
````

Beide Geräte öffnen `http://IP-DES-TESTRECHNERS:8000/` und tragen `ws://IP-DES-TESTRECHNERS:8765` als Server ein. Das Schulnetz muss direkte Geräteverbindungen erlauben. Die öffentliche HTTPS-GitHub-Seite kann diesen unverschlüsselten lokalen Testserver nicht aufrufen.
