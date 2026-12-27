# Abraham II · Mamre-Klassenraum (Staging)
 
Basis: geschützter Spielstand 0.31.1. Aktueller Produktionsstand bleibt unverändert.
 
## Cloudflare-Erstinbetriebnahme (Lehrkraft / Kontoinhaber)
 
1. Cloudflare Dashboard öffnen und Compute / Workers & Pages wählen.
2. Einen Worker aus einem verbundenen GitHub-Repository erstellen. Nur das Repository
   `simonsiener/religions-lernspiele` freigeben. Branch: `classroom-cloudflare`,
   Root directory: `cloudflare-classroom`. Deploy command: `npx wrangler deploy`.
   Tests vor Deploy: `node --test worker.test.mjs`.
3. Im Worker unter Settings / Variables and Secrets einen **Secret** namens
   `CLASSROOM_HOST_KEY` hinterlegen (mindestens 24 zufällige Zeichen; nicht das
   Spielpasswort und weder in den Chat noch in Git schreiben).
   Der Klassenraum kann ohne diesen Schlüssel nicht eröffnet werden.
4. Die konkrete HTTPS-Worker-URL an die Entwicklung weitergeben. Diese URL ist öffentlich,
   kein Schlüssel. Erst nach realem Zwei-Geräte-Test das Spiel verbinden: 
   `node cloudflare-classroom/install-hook.mjs mamre.html https://...workers.dev`.
   Der Patch ergänzt den Connector und die Musik erst nach erfolgreicher Entschlüsselung.
   Danach die geschützte Version gezielt veröffentlichen.
 
## Datenschutz und Grenzen
 
- Klassencode, keine Namen, keine E-Mail-Adressen; keine Freitexte, Fotos oder Spielpasswörter.
- Nur vier anonym aggregierte Reflexionsfragen, und freiwillige Standbilder mit Figurpositionen,
  Posen, Gesichtsausdrücken und Beleuchtung. Keine personenbezogenen Bewertungen.
- Lehrkraft startet Runde mit eigenem Geheimnis und erhält temporäres Raum-Token.
- Runde läuft zwei Stunden; manuelles Löschen und Alarm-Löschung. Schüler erhalten weder Galerie
  noch Abstimmergebnisse. Ergebnisse werden erst beim Schließen einer Frage sichtbar.
- EU-Jurisdiktion für Durable Objects. Keine Aussage über sonstige Cloudflare-Betriebsdaten.
  Die Schule muss die Nutzung und Verträge prüfen. Keine echten Schülerdaten im Test verwenden.
- 120 Stimmen je Frage, 100 Standbilder je Runde. Die zufällige Stimme verhindert erneutes
  Absenden aus derselben Browsersitzung, ist aber keine eindeutige Schüleridentifizierung.
  Ein neuer Browser könnte erneut abstimmen. Keine personenbezogene Kontrolle beabsichtigt.
- Keine kostenpflichtigen Optionen aktivieren; Free-Plan und dessen Grenzen vor Freigabe prüfen.
 
## Lokale Prüfung
 
`node --test worker.test.mjs` testet Worker und Durable-Object-Logik mit simuliertem Storage.
Der originale Standbild-Renderer wurde lokal mit verschiedenen Posen und Lichtsituationen
geprüft. Ein echter Cloudflare-Deploy und Tests mit zwei Geräten sind noch ausstehend.
