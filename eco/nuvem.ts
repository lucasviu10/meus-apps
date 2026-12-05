// PADRÃO DO ECOSSISTEMA (origem: repositório meus-apps, pasta eco/). Mudou aqui? Copie para os outros apps.
// Backup automático na nuvem, sem senha: cada aparelho tem um "código de recuperação" criado sozinho.
// Salva segundos depois de cada mudança, ao sair do app, quando a internet volta e a cada minuto.
// Tudo vai para a mesma tabela fechada (eco_backup) do Supabase "meus-apps".

export const ECO_URL = 'https://janvqfbjxgfslwxzlurd.supabase.co';
export const ECO_CHAVE_PUBLICA = 'sb_publishable_e-hxQwu6ar8KQpP5OEsBQA_J4adZo1P';

export interface OpcoesNuvem<D extends object> {
  /** nome curto do app, ex.: "rota-nestle" */
  app: string;
  /** tudo o que o app guarda (sem datas de agora: se nada mudou, o texto tem de sair igual) */
  exportar: () => Promise<D>;
  /** app sem nada guardado nunca é enviado (não apaga a nuvem por engano) */
  vazio: (dados: D) => boolean;
  /** troca o que está no aparelho pelo que veio da nuvem */
  importar: (dados: D) => Promise<void>;
  buscar?: typeof fetch;
  esperaMs?: number;
}

export type Situacao = 'salvo' | 'salvando' | 'sem_internet' | 'erro' | 'vazio';
export interface EstadoNuvem { situacao: Situacao; quando?: string }

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function novoCodigo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join('');
}
/** Para mostrar: ABCD-EFGH-... */
export const codigoBonito = (c: string) => c.match(/.{1,4}/g)?.join('-') ?? c;
/** O que a pessoa colou (com traços, espaços, minúsculas). null se não é um código. */
export function lerCodigo(texto: string): string | null {
  const c = texto.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 24 ? c : null;
}
export function assinatura(texto: string): string {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `${texto.length}:${(h >>> 0).toString(36)}`;
}

const dois = (n: number) => String(n).padStart(2, '0');
/** O que mostrar na tela. */
export function fraseEstado(e: EstadoNuvem, agora = new Date()): string {
  if (e.situacao === 'salvando') return 'Salvando…';
  if (e.situacao === 'sem_internet') return 'Sem internet agora. Salvo sozinho quando voltar.';
  if (e.situacao === 'erro') return 'Não consegui salvar agora. Tento de novo sozinho.';
  if (e.situacao === 'salvo' && e.quando) {
    const d = new Date(e.quando);
    const dia = d.toDateString() === agora.toDateString() ? 'hoje' : `em ${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
    return `✓ Salvo na nuvem ${dia} às ${dois(d.getHours())}:${dois(d.getMinutes())}`;
  }
  return 'Ainda não há dados para salvar.';
}

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? undefined; } catch { return undefined; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* sem armazenamento */ } },
};

export function criarNuvem<D extends object>(op: OpcoesNuvem<D>) {
  const K = { codigo: `eco.${op.app}.codigo`, ultimo: `eco.${op.app}.ultimo`, assinatura: `eco.${op.app}.assinatura` };
  const ouvintes = new Set<(e: EstadoNuvem) => void>();
  let estado: EstadoNuvem = { situacao: ls.get(K.ultimo) ? 'salvo' : 'vazio', quando: ls.get(K.ultimo) };
  let memoria: string | undefined; // código quando não há localStorage
  let fila: Promise<unknown> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let restaurando = false;

  const mudar = (situacao: Situacao) => {
    estado = { situacao, quando: ls.get(K.ultimo) };
    ouvintes.forEach((f) => f(estado));
    return estado;
  };
  const codigo = () => {
    let c = ls.get(K.codigo) ?? memoria;
    if (!c) { c = novoCodigo(); memoria = c; ls.set(K.codigo, c); }
    return c;
  };
  async function rpc(nome: 'eco_salvar' | 'eco_ler', corpo: object): Promise<unknown> {
    const buscar = op.buscar ?? fetch;
    const r = await buscar(`${ECO_URL}/rest/v1/rpc/${nome}`, {
      method: 'POST',
      headers: { apikey: ECO_CHAVE_PUBLICA, 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });
    if (!r.ok) throw new Error(`nuvem ${r.status}`);
    return r.json();
  }
  async function enviar(forcar: boolean): Promise<EstadoNuvem> {
    if (restaurando) return estado;
    try {
      const dados = await op.exportar();
      if (op.vazio(dados)) return mudar(ls.get(K.ultimo) ? 'salvo' : 'vazio');
      const sig = assinatura(JSON.stringify(dados));
      const hoje = new Date().toDateString();
      const ultimo = ls.get(K.ultimo);
      // nada mudou e a cópia de hoje já foi: não gasta internet
      if (!forcar && sig === ls.get(K.assinatura) && ultimo && new Date(ultimo).toDateString() === hoje) return mudar('salvo');
      mudar('salvando');
      const quando = (await rpc('eco_salvar', { p_app: op.app, p_chave: codigo(), p_dados: dados })) as string;
      ls.set(K.assinatura, sig);
      ls.set(K.ultimo, quando);
      return mudar('salvo');
    } catch {
      return mudar(typeof navigator !== 'undefined' && navigator.onLine === false ? 'sem_internet' : 'erro');
    }
  }
  /** Um envio por vez. */
  function salvar(forcar = false): Promise<EstadoNuvem> {
    const p = fila.then(() => enviar(forcar));
    fila = p;
    return p;
  }
  /** Chame a cada mudança: espera uns segundos sem mexer e salva. */
  function agendar(): void {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { void salvar(); }, op.esperaMs ?? 3000);
  }
  /** Traz a última cópia de um código (deste ou de outro aparelho). false = código sem backup. */
  async function restaurar(texto: string): Promise<boolean> {
    const c = lerCodigo(texto);
    if (!c) return false;
    await fila;
    restaurando = true;
    try {
      const r = (await rpc('eco_ler', { p_app: op.app, p_chave: c })) as { dados?: D; atualizado?: string } | null;
      if (!r?.dados) return false;
      await op.importar(r.dados);
      memoria = c;
      ls.set(K.codigo, c);
      ls.del(K.assinatura);
      if (r.atualizado) ls.set(K.ultimo, r.atualizado);
      mudar('salvo');
      return true;
    } finally {
      restaurando = false;
    }
  }
  let parar: (() => void) | undefined;
  /** Liga o backup automático. Seguro chamar mais de uma vez. */
  function iniciar(): () => void {
    if (parar) return parar;
    codigo();
    const tentar = () => { void salvar(); };
    const aoSair = () => { tentar(); };
    const t0 = setTimeout(tentar, 2000);
    const t = setInterval(tentar, 60 * 1000);
    document.addEventListener('visibilitychange', aoSair);
    window.addEventListener('online', tentar);
    window.addEventListener('pagehide', tentar);
    parar = () => {
      clearTimeout(t0); clearInterval(t); if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', aoSair);
      window.removeEventListener('online', tentar);
      window.removeEventListener('pagehide', tentar);
      parar = undefined;
    };
    return parar;
  }
  return {
    iniciar, salvar, agendar, restaurar, codigo,
    estado: () => estado,
    ouvir: (f: (e: EstadoNuvem) => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
  };
}

/** Para apps com Dexie: avisa a cada gravação, troca ou exclusão nas tabelas escolhidas. */
export function vigiarDexie(db: { table: (nome: string) => unknown }, tabelas: readonly string[], avisar: () => void): void {
  for (const nome of tabelas) {
    const t = db.table(nome) as { hook: (evento: string, fn: () => void) => void };
    // as funções não devolvem nada de propósito: no Dexie, devolver algo mudaria o registro
    t.hook('creating', () => { avisar(); });
    t.hook('updating', () => { avisar(); });
    t.hook('deleting', () => { avisar(); });
  }
}
