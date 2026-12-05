// PADRÃO DO ECOSSISTEMA (origem: repositório meus-apps, pasta eco/). Mudou aqui? Copie para os outros apps.
// Atualização do app Android sem reinstalar o APK: ao abrir (e ao voltar para o app) confere o site,
// baixa a versão nova em segundo plano e ela entra quando o app for fechado.
import { Capacitor } from '@capacitor/core';

declare const __ECO_BUILD__: number;
export const buildAtual = (): number => (typeof __ECO_BUILD__ === 'number' ? __ECO_BUILD__ : 0);

export interface InfoVersao { versao: number; url: string; checksum?: string }
/** Só baixa o que é mais novo que o que está rodando. */
export const temNovidade = (info: Partial<InfoVersao> | null | undefined, atual: number): info is InfoVersao =>
  !!info && typeof info.versao === 'number' && typeof info.url === 'string' && atual > 0 && info.versao > atual;

/** Dentro do APK não pode sobrar service worker: ele mostraria a versão velha depois de atualizar. */
async function limparServiceWorker(): Promise<void> {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
    if (typeof caches !== 'undefined') await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
  } catch { /* sem service worker */ }
}

let ligado = false;
/** `site` = endereço do app na Vercel, ex.: "https://rota-nestle.vercel.app". No navegador não faz nada. */
export async function ligarAtualizacaoDoApp(site: string): Promise<void> {
  if (ligado || !Capacitor.isNativePlatform()) return;
  ligado = true;
  void limparServiceWorker();
  if (!Capacitor.isPluginAvailable('CapacitorUpdater')) return; // APK antigo, ainda sem a atualização automática
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
  console.log(`ECO-VERSAO ${buildAtual()}`);
  // avisa que esta versão abriu bem; sem isso o plugin volta sozinho para a anterior
  await CapacitorUpdater.notifyAppReady().catch(() => undefined);
  let ocupado = false;
  let pronta = 0;
  const conferir = async () => {
    if (ocupado) return;
    ocupado = true;
    try {
      const r = await fetch(`${site}/ota/versao.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) return;
      const info = (await r.json()) as InfoVersao;
      if (!temNovidade(info, buildAtual()) || info.versao === pronta) return;
      const baixada = await CapacitorUpdater.download({ url: info.url, version: String(info.versao), checksum: info.checksum });
      await CapacitorUpdater.next({ id: baixada.id }); // entra ao fechar o app, nunca no meio do uso
      pronta = info.versao;
    } catch { /* sem internet: segue com a versão que tem */ } finally {
      ocupado = false;
    }
  };
  void conferir();
  setInterval(() => { void conferir(); }, 30 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void conferir(); });
}
