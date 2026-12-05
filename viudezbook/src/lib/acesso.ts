// Acesso SEM LOGIN: na 1ª vez o app cria um acesso sozinho e guarda neste aparelho.
// Para usar a mesma biblioteca em outro celular, existe o "código de acesso" (menu ☰).
import { supabase } from "./supabase";

const CHAVE = "vb-acesso";

interface Acesso {
  email: string;
  senha: string;
}

function lerLocal(): Acesso | null {
  try {
    const s = localStorage.getItem(CHAVE);
    return s ? (JSON.parse(s) as Acesso) : null;
  } catch {
    return null;
  }
}

function guardarLocal(a: Acesso) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(a));
  } catch { /* sem armazenamento: entra de novo na próxima vez */ }
}

async function entrarCom(a: Acesso) {
  const { error } = await supabase.auth.signInWithPassword({ email: a.email, password: a.senha });
  if (error) throw new Error(error.message);
  guardarLocal(a);
}

let emAndamento: Promise<void> | null = null;

/** Garante que o app está dentro, sem pedir nada à pessoa. Nunca cria dois acessos ao mesmo tempo. */
export function entrarAutomatico(): Promise<void> {
  if (!emAndamento) {
    emAndamento = entrar().finally(() => {
      emAndamento = null;
    });
  }
  return emAndamento;
}

async function entrar(): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return;
  const local = lerLocal();
  if (local) {
    try {
      return await entrarCom(local);
    } catch { /* acesso antigo não vale mais: cria outro abaixo */ }
  }
  const { data: novo, error } = await supabase.functions.invoke("entrar", { body: {} });
  if (error || !novo?.email) throw new Error("Não consegui abrir o app agora. Confira a internet e tente de novo.");
  await entrarCom(novo as Acesso);
}

/** Código para usar a mesma biblioteca em outro aparelho. */
export function codigoDeAcesso(): string | null {
  const a = lerLocal();
  if (!a) return null;
  return btoa(JSON.stringify([a.email, a.senha])).replace(/=+$/, "");
}

/** Entra com o código trazido de outro aparelho. */
export async function usarCodigo(codigo: string): Promise<void> {
  let a: Acesso;
  try {
    const limpo = codigo.trim().replace(/\s+/g, "");
    const [email, senha] = JSON.parse(atob(limpo + "===".slice((limpo.length + 3) % 4))) as [string, string];
    a = { email, senha };
  } catch {
    throw new Error("Código inválido. Copie o código inteiro do outro aparelho.");
  }
  await supabase.auth.signOut().catch(() => {});
  await entrarCom(a);
}
