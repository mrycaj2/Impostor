# Impostor

Gra imprezowa na wiele telefonów: jeden pokój, wspólne rundy, dołączanie przez kod QR.

## Wrzucenie do internetu (Cloudflare, darmowy plan)

1. Wrzuć zawartość tego folderu do głównego katalogu repozytorium na GitHubie.
2. Załóż konto na https://dash.cloudflare.com.
3. Workers & Pages → Create application → Import a repository → wybierz repozytorium.
4. Nazwa projektu musi brzmieć `impostor`, tak jak `name` w `wrangler.jsonc`. Resztę zostaw i kliknij Save and Deploy.
5. Gra działa pod `https://impostor.TWOJA-NAZWA.workers.dev`.

Każda zmiana w repozytorium sama trafia do gry. Z komputera można też: `npm install`, potem `npm run deploy`.

Własna domena: dodaj ją do konta Cloudflare, a potem w projekcie Settings → Domains & Routes → Add → Custom domain.

## Co gdzie jest

- `public/words.js`: hasła, skojarzenia i losowanie
- `public/app.js`, `public/index.html`, `public/style.css`: to, co widać na telefonie
- `src/worker.js`: serwer z pokojami

Próba na własnym komputerze: `npm install`, `npm run dev`.

Pokój znika po około 7 dniach bez gry.
