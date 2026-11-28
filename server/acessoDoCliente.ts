/**
 * O acesso que o cliente recebe ao terminar a implantação: link para criar a própria senha (nunca a senha) e a
 * mensagem de WhatsApp com ele.
 *
 * O link aponta para a tela do SPY com o código no endereço (`token_hash`), que só é usado quando a pessoa grava a
 * senha: a prévia de link do WhatsApp (e antivírus de e-mail) não "gasta" o link antes do clique, como gastaria o
 * link direto do Supabase.
 */
type Db = any;

export async function linkDeAcesso(db: Db, baseUrl: string, email: string): Promise<string | null> {
  try {
    const { data } = await db.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: `${baseUrl}/redefinir-senha` } });
    const codigo = data?.properties?.hashed_token;
    if (codigo) return `${baseUrl}/redefinir-senha?token_hash=${encodeURIComponent(codigo)}&type=recovery`;
    return data?.properties?.action_link || null;
  } catch { return null; }
}

const comoEntrar = (baseUrl: string) => `${baseUrl}/login`;
const PRIMEIROS_PASSOS = "Lá dentro, na tela inicial, o quadro *Primeiros passos* mostra o que fazer: cadastrar a equipe, conectar o Agente Secreto e começar a vender.";

export const mensagemComLink = (baseUrl: string, link: string, email: string) =>
  `🔑 *Seu acesso ao S.P.Y. está pronto!*\n\nToque no link para criar a sua senha e entrar:\n${link}\n\nSeu login é o e-mail ${email}.\n\n${PRIMEIROS_PASSOS}\n\n⏳ O link vale por pouco tempo. Se expirar, abra ${comoEntrar(baseUrl)} e toque em *Esqueci a senha*.`;

export const mensagemSemLink = (baseUrl: string) =>
  `🔑 *Como entrar no S.P.Y.*\n\nAbra ${comoEntrar(baseUrl)} e use o e-mail do seu acesso. Se não lembrar a senha, toque em *Esqueci a senha*.\n\n${PRIMEIROS_PASSOS}`;

export const MENSAGEM_EQUIPE_VAI_LIBERAR = "Recebi todos os seus dados ✅ Não consegui liberar o acesso automaticamente agora, então a nossa equipe vai concluir e te chamar por aqui. 🙂";
