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
