// entrar: cria um acesso automático (sem e-mail e sem senha para a pessoa digitar).
// O app chama isto na 1ª vez que abre no aparelho, guarda o acesso no aparelho
// e entra sozinho daí em diante. O e-mail é interno e nunca recebe mensagens.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (dados: unknown, status = 200) =>
  new Response(JSON.stringify(dados), { status, headers: { ...cors, "Content-Type": "application/json" } });

function senhaAleatoria(): string {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/[^A-Za-z0-9]/g, "").slice(0, 28) + "Aa1!";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const email = `leitor-${crypto.randomUUID()}@acesso.viudezbook.app`;
  const senha = senhaAleatoria();
  const { error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) return json({ erro: "Não consegui criar o acesso: " + error.message }, 500);
  return json({ email, senha });
});
