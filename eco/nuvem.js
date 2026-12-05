// PADRÃO DO ECOSSISTEMA (gerado de meus-apps/eco/nuvem.ts: não edite aqui).
var EcoNuvem = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var nuvem_exports = {};
  __export(nuvem_exports, {
    ECO_CHAVE_PUBLICA: () => ECO_CHAVE_PUBLICA,
    ECO_URL: () => ECO_URL,
    assinatura: () => assinatura,
    codigoBonito: () => codigoBonito,
    criarNuvem: () => criarNuvem,
    fraseEstado: () => fraseEstado,
    lerCodigo: () => lerCodigo,
    novoCodigo: () => novoCodigo,
    vigiarDexie: () => vigiarDexie
  });
  const ECO_URL = "https://janvqfbjxgfslwxzlurd.supabase.co";
  const ECO_CHAVE_PUBLICA = "sb_publishable_e-hxQwu6ar8KQpP5OEsBQA_J4adZo1P";
  const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function novoCodigo() {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    return Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("");
  }
  const codigoBonito = (c) => c.match(/.{1,4}/g)?.join("-") ?? c;
  function lerCodigo(texto) {
    const c = texto.toUpperCase().replace(/[^A-Z0-9]/g, "");
    return c.length === 24 ? c : null;
  }
  function assinatura(texto) {
    let h = 2166136261;
    for (let i = 0; i < texto.length; i++) {
      h ^= texto.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `${texto.length}:${(h >>> 0).toString(36)}`;
  }
  const dois = (n) => String(n).padStart(2, "0");
  function fraseEstado(e, agora = /* @__PURE__ */ new Date()) {
    if (e.situacao === "salvando") return "Salvando…";
    if (e.situacao === "sem_internet") return "Sem internet agora. Salvo sozinho quando voltar.";
    if (e.situacao === "erro") return "Não consegui salvar agora. Tento de novo sozinho.";
    if (e.situacao === "salvo" && e.quando) {
      const d = new Date(e.quando);
      const dia = d.toDateString() === agora.toDateString() ? "hoje" : `em ${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
      return `✓ Salvo na nuvem ${dia} às ${dois(d.getHours())}:${dois(d.getMinutes())}`;
    }
    return "Ainda não há dados para salvar.";
  }
  const ls = {
    get: (k) => {
      try {
        return localStorage.getItem(k) ?? void 0;
      } catch {
        return void 0;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
      } catch {
      }
    },
    del: (k) => {
      try {
        localStorage.removeItem(k);
      } catch {
      }
    }
  };
  function criarNuvem(op) {
    const K = { codigo: `eco.${op.app}.codigo`, ultimo: `eco.${op.app}.ultimo`, assinatura: `eco.${op.app}.assinatura` };
    const ouvintes = /* @__PURE__ */ new Set();
    let estado = { situacao: ls.get(K.ultimo) ? "salvo" : "vazio", quando: ls.get(K.ultimo) };
    let memoria;
    let fila = Promise.resolve();
    let timer;
    let restaurando = false;
    const mudar = (situacao) => {
      estado = { situacao, quando: ls.get(K.ultimo) };
      ouvintes.forEach((f) => f(estado));
      return estado;
    };
    const codigo = () => {
      let c = ls.get(K.codigo) ?? memoria;
      if (!c) {
        c = novoCodigo();
        memoria = c;
        ls.set(K.codigo, c);
      }
      return c;
    };
    async function rpc(nome, corpo) {
      const buscar = op.buscar ?? fetch;
      const r = await buscar(`${ECO_URL}/rest/v1/rpc/${nome}`, {
        method: "POST",
        headers: { apikey: ECO_CHAVE_PUBLICA, "content-type": "application/json" },
        body: JSON.stringify(corpo)
      });
      if (!r.ok) throw new Error(`nuvem ${r.status}`);
      return r.json();
    }
    async function enviar(forcar) {
      if (restaurando) return estado;
      try {
        const dados = await op.exportar();
        if (op.vazio(dados)) return mudar(ls.get(K.ultimo) ? "salvo" : "vazio");
        const sig = assinatura(JSON.stringify(dados));
        const hoje = (/* @__PURE__ */ new Date()).toDateString();
        const ultimo = ls.get(K.ultimo);
        if (!forcar && sig === ls.get(K.assinatura) && ultimo && new Date(ultimo).toDateString() === hoje) return mudar("salvo");
        mudar("salvando");
        const quando = await rpc("eco_salvar", { p_app: op.app, p_chave: codigo(), p_dados: dados });
        ls.set(K.assinatura, sig);
        ls.set(K.ultimo, quando);
        return mudar("salvo");
      } catch {
        return mudar(typeof navigator !== "undefined" && navigator.onLine === false ? "sem_internet" : "erro");
      }
    }
    function salvar(forcar = false) {
      const p = fila.then(() => enviar(forcar));
      fila = p;
      return p;
    }
    function agendar() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void salvar();
      }, op.esperaMs ?? 3e3);
    }
    async function restaurar(texto) {
      const c = lerCodigo(texto);
      if (!c) return false;
      await fila;
      restaurando = true;
      try {
        const r = await rpc("eco_ler", { p_app: op.app, p_chave: c });
        if (!r?.dados) return false;
        await op.importar(r.dados);
        memoria = c;
        ls.set(K.codigo, c);
        ls.del(K.assinatura);
        if (r.atualizado) ls.set(K.ultimo, r.atualizado);
        mudar("salvo");
        return true;
      } finally {
        restaurando = false;
      }
    }
    let parar;
    function iniciar() {
      if (parar) return parar;
      codigo();
      const tentar = () => {
        void salvar();
      };
      const aoSair = () => {
        tentar();
      };
      const t0 = setTimeout(tentar, 2e3);
      const t = setInterval(tentar, 60 * 1e3);
      document.addEventListener("visibilitychange", aoSair);
      window.addEventListener("online", tentar);
      window.addEventListener("pagehide", tentar);
      parar = () => {
        clearTimeout(t0);
        clearInterval(t);
        if (timer) clearTimeout(timer);
        document.removeEventListener("visibilitychange", aoSair);
        window.removeEventListener("online", tentar);
        window.removeEventListener("pagehide", tentar);
        parar = void 0;
      };
      return parar;
    }
    return {
      iniciar,
      salvar,
      agendar,
      restaurar,
      codigo,
      estado: () => estado,
      ouvir: (f) => {
        ouvintes.add(f);
        return () => {
          ouvintes.delete(f);
        };
      }
    };
  }
  function vigiarDexie(db, tabelas, avisar) {
    for (const nome of tabelas) {
      const t = db.table(nome);
      t.hook("creating", () => {
        avisar();
      });
      t.hook("updating", () => {
        avisar();
      });
      t.hook("deleting", () => {
        avisar();
      });
    }
  }
  return __toCommonJS(nuvem_exports);
})();
