// Sem tela de login: o app entra sozinho. Esta tela só aparece por um instante,
// ou se não houver internet (aí mostra "Tentar de novo").
import { useEffect, useState } from "react";
import { entrarAutomatico, usarCodigo } from "../lib/acesso";
import Logo from "./Logo";

declare const __VERSAO__: string;

export default function Entrando() {
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const [codigo, setCodigo] = useState("");
  const [mostrarCodigo, setMostrarCodigo] = useState(false);

  useEffect(() => {
    setErro("");
    entrarAutomatico().catch((e) => setErro(e instanceof Error ? e.message : String(e)));
  }, [tentativa]);

  async function entrarComCodigo(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    try {
      await usarCodigo(codigo);
    } catch (err) {
      setErro(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <main className="tela centro">
      <Logo tamanho={96} />
      <h1 className="marca">Viudezbook</h1>
      {!erro && <p className="fraco">Abrindo a sua biblioteca…</p>}
      {erro && (
        <div className="cartao">
          <p className="erro">{erro}</p>
          <button className="botao" onClick={() => setTentativa((n) => n + 1)}>Tentar de novo</button>
        </div>
      )}
      <button className="link" onClick={() => setMostrarCodigo(!mostrarCodigo)}>Já uso o app em outro celular</button>
      {mostrarCodigo && (
        <form className="cartao" onSubmit={entrarComCodigo}>
          <label htmlFor="codigo">Cole o código de acesso do outro celular (menu ☰ de lá)</label>
          <input id="codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="código de acesso" />
          <button className="botao" disabled={!codigo.trim()}>Entrar com o código</button>
        </form>
      )}
      <p className="fraco pequeno">Versão {__VERSAO__}</p>
    </main>
  );
}
