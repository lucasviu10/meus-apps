# Padrão do ecossistema: nuvem e atualização

Todo app novo do Lucas nasce com isto. Pedido dele em 05/12/2026.

## 1. Backup automático, sem senha
- Tabela fechada `eco_backup` no Supabase `meus-apps`; só se entra pelas funções `eco_salvar` e `eco_ler`.
- Cada aparelho cria um **código de recuperação** (24 letras). 1 cópia por dia, guardada por 30 dias.
- App vazio nunca é enviado.

**App com TypeScript:** copie `nuvem.ts` para `src/eco/`.
```ts
const nuvem = criarNuvem({ app: 'nome-do-app', exportar, vazio, importar });
nuvem.iniciar();                         // uma vez, ao abrir
vigiarDexie(db, tabelas, nuvem.agendar); // salva segundos depois de cada mudança
```
Na tela de ajustes: estado (`fraseEstado`), "Salvar agora", "Guardar meu código" e "Trazer da nuvem".

**App sem etapa de montagem (HTML/JS):** use `nuvem.js` (`EcoNuvem.criarNuvem`) e chame `eco.agendar()` ao salvar.
`nuvem.js` é gerado de `nuvem.ts`:
```bash
npx esbuild@0.25.10 nuvem.ts --format=iife --global-name=EcoNuvem --target=es2020 --charset=utf8 \
  --banner:js="// PADRÃO DO ECOSSISTEMA (gerado de meus-apps/eco/nuvem.ts: não edite aqui)." --outfile=nuvem.js
```

## 2. App Android que se atualiza sem reinstalar
1. `npm i @capgo/capacitor-updater` (v7 no Capacitor 7, v8 no Capacitor 8) e `npm i -D fflate`.
2. `capacitor.config.ts`: `plugins: { CapacitorUpdater: { autoUpdate: false, resetWhenUpdate: true, statsUrl: '' } }`.
3. Copie `atualizar.ts` para `src/eco/` e chame `ligarAtualizacaoDoApp('https://app.vercel.app')` ao abrir.
4. Copie `build.mjs` para `scripts/eco-ota.mjs`; build = `vite build && node scripts/eco-ota.mjs https://app.vercel.app`.
5. `vite.config.ts`: `define: { __ECO_BUILD__: JSON.stringify(numeroDoBuild()) }`; sem service worker dentro do APK.
6. `vercel.json`: deixar `/ota/` fora do redirecionamento, com `Access-Control-Allow-Origin: *` e sem cache.

A versão nova baixa quando o app abre e entra quando ele é fechado.
Mudança em parte nativa (plugin, permissão, widget) ainda exige APK novo: avisar o Lucas antes.

## Banco (já aplicado, migração `eco_backup_ecossistema`)
Limites: 6 MB por cópia, 100 aparelhos por app. A chave é guardada só como hash.
