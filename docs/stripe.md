# Stripe no SPY: Pix com baixa automática e mensalidade no cartão

O Stripe ocupa o lugar do Asaas. Com a chave dele no servidor, o checkout passa a cobrar por ele; sem a chave, tudo
segue como antes (Pix direto com comprovante). O código do Asaas continua no projeto, desligado, até o Stripe ser
testado de verdade.

## O que ele faz

- **Pix do checkout** (compra, renovação e adicionais): cada Pix é um pagamento do Stripe. O QR Code e o "copia e cola"
  são dele. Quando o dinheiro entra, o pedido é liberado sozinho. O servidor sempre consulta o pagamento no Stripe antes
  de liberar e confere valor e referência.
- **Mensalidade no cartão** (opcional, escolhida pelo cliente depois do primeiro Pix): o cartão é digitado na página
  do Stripe, nunca no SPY. A primeira cobrança no cartão cai no fim do período já pago (o Stripe exige no mínimo
  48 horas de antecedência; se faltar menos, ele cobra com 48 horas). Cada pagamento anda **um** mês.
- **Cancelar** pelo sistema remove a assinatura no Stripe sem bloquear a empresa: ela usa até o fim do que pagou.
- **Comprar adicional** muda o valor da assinatura no Stripe (sem cobrar proporcional).

## Configuração

Teste primeiro com a chave de **teste** do Stripe (começa com `sk_test_`; nada é cobrado de verdade).

1. No painel do Stripe, ative **Pix** e **Cartões** em Configurações › Formas de pagamento (a conta precisa ser brasileira).
2. Em Desenvolvedores › Chaves de API, copie a **chave secreta** (`sk_live_…` em produção, `sk_test_…` nos testes).
3. Em Desenvolvedores › Webhooks, crie um endpoint:
   - URL `https://www.spycrm.com.br/api/billing/webhook/stripe`
   - Eventos: `payment_intent.succeeded`, `checkout.session.completed`, `invoice.paid`,
     `invoice.payment_failed`, `customer.subscription.deleted`.
   - Copie a **chave de assinatura** do endpoint (`whsec_…`).
4. Na Vercel (produção), cadastre:
   - `STRIPE_SECRET_KEY`: a chave secreta.
   - `STRIPE_WEBHOOK_SECRET`: a chave de assinatura do webhook.
5. Faça um novo deploy. Em Planos › Checkout, o quadro **Stripe** mostra se está conectado e se a chave foi aceita.

A chave nunca vai para o navegador. O aviso do Stripe é tratado só como um "sinal": o servidor relê o evento no
Stripe pelo id e nunca usa o que veio no corpo da chamada.

## O que conferir no teste

- Gerar um Pix no checkout e simular o pagamento no painel do Stripe: o pedido libera sozinho.
- Pedido pago, depois "ligar cartão" em Liberar módulos: a página do Stripe abre; depois dela a assinatura da
  empresa passa a `stripe`.
- Pagamento da fatura confirmado anda o vencimento um mês, uma vez só (mesmo se o Stripe reenviar o aviso).
- Cartão recusado (`invoice.payment_failed`) deixa a empresa em atraso.
- Cancelar pelo sistema remove a assinatura no Stripe sem bloquear a empresa.
- Comprar um adicional muda o valor da assinatura.

## Antes de ligar em produção (checklist de segurança)
- Troque as chaves de teste pelas de produção (`STRIPE_SECRET_KEY` e a chave pública) só no ambiente de produção da Vercel.
- Crie o endpoint do webhook no Stripe em modo de produção e guarde o `STRIPE_WEBHOOK_SECRET` dele (é outra chave, diferente da do teste).
- Mesmo sem essa chave o aviso é seguro: o servidor sempre relê o evento no Stripe pelo id. A chave é uma segunda camada. Se o log mostrar "assinatura não conferida: corpo bruto indisponível", a hospedagem não entregou o corpo bruto e só a releitura está valendo.
- `CHECKOUT_AUTO_FULFILL` deve ficar desligada: com ela, qualquer comprovante enviado vira venda. Hoje não existe em nenhum ambiente.
- `CHECKOUT_BOT_BLOCK=true` só depois de comprar de verdade, num navegador comum, no ambiente de teste e ver `[checkout-bot] humano` nos logs. Até agora todos os registros do teste foram "robô" (compras feitas por script), então ligar sem esse teste pode barrar clientes.

## Arrumação da conta Stripe (teste e ao vivo)

Princípio: o Stripe só cobra. Faturas, recibos, histórico e troca de cartão aparecem dentro do SPY (Meu plano › Cobrança da assinatura). Tudo abaixo é feito uma vez em cada conta (teste e ao vivo).

**Já feito na conta de teste (pelo assistente):** catálogo (4 planos, 4 implantações, 7 adicionais e 13 módulos com suas implantações), portal do cliente (sem uso na tela, deixado pronto), cores da marca `#7A2BFF`, webhook com os 5 eventos.

**Ao vivo:** o botão "Sincronizar com o Stripe" (Planos › Checkout) cria todo o catálogo. O resto é manual:

| Onde no Stripe | O que ajustar |
|---|---|
| Configurações › Detalhes da empresa | Nome público "SPY · Inteligência Comercial", site, e-mail e telefone de suporte, descrição na fatura do cartão (ex.: `SPY`) |
| Configurações › Marca | Ícone `public/logo-icon.png`, logotipo `public/logo-full.png`, cor da marca e de destaque `#7A2BFF` |
| Configurações › Faturamento › E-mails do cliente | Desligar "recibos de pagamentos bem-sucedidos" e "faturas/cobranças que falharam" (o SPY já avisa) |
| Configurações › Faturamento › Portal do cliente | Opcional: só se um dia voltarmos a usá-lo (cancelar/trocar plano ficam desligados) |
| Desenvolvedores › Webhooks | Endereço `https://www.spycrm.com.br/api/billing/webhook/stripe`, eventos: `payment_intent.succeeded`, `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted`, `charge.refunded` (aviso de reembolso ao cliente) |
| Desenvolvedores › Chaves (Vercel, só Produção, Sensível) | `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` |
