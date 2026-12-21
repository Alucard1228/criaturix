#!/bin/sh
# Junta las reglas del juego (core.js) y el servidor en un solo archivo para pegarlo en Cloudflare.
cd "$(dirname "$0")"
{ echo "// Criaturix · servidor completo (archivo generado: no editar; se crea con server/build.sh)"; echo; cat ../core.js; echo; cat worker.src.js; echo; cat clan.src.js; echo; cat bots.src.js; } > worker.js
echo "worker.js listo ($(wc -c < worker.js) bytes)"
