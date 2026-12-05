// PADRÃO DO ECOSSISTEMA: depois do `vite build`, monta dist/ota/ (zip do app + versao.json).
// A Vercel publica junto com o site; o APK instalado baixa dali. Não precisa de chave nem senha.
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { zipSync } from 'fflate';

/** Número da versão = hora do commit (igual no APK do GitHub e no site da Vercel). */
export function numeroDoBuild() {
  try { return Number(execSync('git log -1 --format=%ct').toString().trim()) || 0; } catch { return 0; }
}

export function montarOta(pasta, site, versao) {
  const saida = join(pasta, 'ota');
  rmSync(saida, { recursive: true, force: true });
  const arquivos = {};
  const andar = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const caminho = join(d, e.name);
      if (e.isDirectory()) andar(caminho);
      else {
        const nome = relative(pasta, caminho).split(sep).join('/');
        // imagens já são comprimidas: guardar sem recomprimir
        arquivos[nome] = [readFileSync(caminho), { level: /\.(webp|png|jpg|woff2?)$/i.test(nome) ? 0 : 6 }];
      }
    }
  };
  andar(pasta);
  const zip = zipSync(arquivos);
  mkdirSync(saida, { recursive: true });
  const nomeZip = `${versao}.zip`;
  writeFileSync(join(saida, nomeZip), zip);
  const info = { versao, url: `${site}/ota/${nomeZip}`, checksum: createHash('sha256').update(zip).digest('hex') };
  writeFileSync(join(saida, 'versao.json'), JSON.stringify(info));
  return { ...info, bytes: zip.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const site = process.argv[2];
  if (!site) throw new Error('uso: node scripts/eco-ota.mjs https://seu-app.vercel.app');
  // dentro do APK o zip não é necessário: só a Vercel publica
  if (process.env.GITHUB_ACTIONS) console.log('OTA: build do APK, nada a montar.');
  else {
    const r = montarOta('dist', site, numeroDoBuild());
    console.log(`OTA: versão ${r.versao} (${(r.bytes / 1e6).toFixed(1)} MB)`);
  }
}
