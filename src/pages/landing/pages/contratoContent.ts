import type { DocContent } from "./docTypes";

const COMPANY = { razaoSocial: "PLUPPEX DIGITAL MACHINES LTDA - ME", cnpj: "61.542.757/0001-00" };

export const CONTRATO: DocContent = {
  slug: "contrato",
  metaTitle: "Contrato de Assinatura — SPY",
  metaDescription: "Contrato de assinatura e licença de uso do SPY (spycrm.com.br), aceito no checkout.",
  title: "Contrato de Assinatura",
  intro: "O contrato que vale quando você assina o SPY pelo checkout, em linguagem direta.",
  updated: "17 de dezembro de 2026",
  sections: [
    {
      id: "partes",
      title: "1. Partes",
      html: [
        `<p><strong>Contratada:</strong> ${COMPANY.razaoSocial}, CNPJ ${COMPANY.cnpj}, responsável pelo SPY (spycrm.com.br).</p>`,
        "<p><strong>Contratante:</strong> a pessoa ou empresa que preenche os dados no checkout (nome, e-mail, CPF ou CNPJ e empresa) e marca o aceite deste contrato.</p>",
        "<p>Quem assina em nome de uma empresa declara ter poderes para vinculá-la.</p>",
      ],
    },
    {
      id: "objeto",
      title: "2. Objeto",
      html: [
        "<p>Licença de uso, não exclusiva e intransferível, do SPY, plataforma de gestão comercial e operacional com a assistente de IA Aurora, durante a vigência da assinatura e conforme o plano escolhido no checkout.</p>",
        "<p>O plano, o número de usuários, o valor e o ciclo de cobrança são os que aparecem no resumo do pedido, no momento da compra. Esse resumo faz parte deste contrato.</p>",
      ],
    },
    {
      id: "documentos",
      title: "3. Documentos que fazem parte",
      html: [
        "<p>Fazem parte deste contrato os <a href=\"/termos\">Termos de Uso</a> e a <a href=\"/privacidade\">Política de Privacidade</a>. Em caso de divergência sobre condições comerciais, prevalece este contrato e o resumo do pedido.</p>",
      ],
    },
    {
      id: "pagamento",
      title: "4. Preço e pagamento",
      html: [
        "<p>O pagamento é feito no checkout, por Pix ou cartão de crédito, conforme as opções mostradas. O acesso é liberado depois da confirmação do pagamento, e os dados de acesso são enviados ao e-mail informado.</p>",
        "<p>No cartão, a renovação mensal automática só acontece se você marcar essa opção no checkout. No Pix, enviamos o aviso e o link de renovação por e-mail antes do vencimento.</p>",
        "<p>Se o pagamento não for confirmado depois do vencimento, a assinatura fica em atraso e, passado o prazo de carência informado (padrão de 7 dias corridos), o acesso é suspenso até a regularização. Os dados ficam guardados durante a suspensão e voltam a ficar disponíveis quando o pagamento é confirmado.</p>",
      ],
    },
    {
      id: "vigencia",
      title: "5. Vigência e cancelamento",
      html: [
        "<p>A assinatura vale pelo período pago e é renovada a cada ciclo. Não há fidelidade: você pode cancelar quando quiser, e o acesso continua até o fim do período já pago.</p>",
        "<p>Os valores do período já pago não são devolvidos, salvo o direito de arrependimento previsto na lei, quando aplicável, e os casos em que a lei assegure a devolução.</p>",
        "<p>A Contratada pode suspender ou encerrar o acesso em caso de uso contrário aos Termos de Uso ou a este contrato.</p>",
      ],
    },
    {
      id: "reajuste",
      title: "6. Reajuste e mudanças",
      html: [
        "<p>Os valores podem ser reajustados para os próximos ciclos, com aviso prévio por e-mail. O valor do ciclo já pago não muda. Mudanças de plano e de número de usuários valem a partir do momento em que são contratadas.</p>",
      ],
    },
    {
      id: "obrigacoes",
      title: "7. Obrigações das partes",
      html: [
        "<p><strong>A Contratada</strong> se compromete a manter a plataforma disponível com esforço razoável, prestar suporte pelos canais informados e proteger os dados conforme a Política de Privacidade.</p>",
        "<p><strong>A Contratante</strong> se compromete a informar dados verdadeiros, guardar suas credenciais, usar a plataforma de forma lícita e responder pelas ações de seus usuários e pelos dados que registra.</p>",
      ],
    },
    {
      id: "dados",
      title: "8. Dados e LGPD",
      html: [
        "<p>Sobre os dados de leads, clientes e contatos que a Contratante registra no SPY, a Contratante é a controladora e a Contratada atua como operadora, tratando esses dados somente para prestar o serviço. Os dados de cadastro e cobrança da própria Contratante seguem a <a href=\"/privacidade\">Política de Privacidade</a>.</p>",
        "<p>Ao encerrar o contrato, a Contratante pode pedir a exportação de seus dados dentro do prazo informado pela Contratada. Depois disso, os dados são tratados conforme a Política de Privacidade.</p>",
      ],
    },
    {
      id: "ia",
      title: "9. Inteligência artificial e WhatsApp",
      html: [
        "<p>O conteúdo gerado pela Aurora pode ter imprecisões e deve ser revisado por uma pessoa antes de orientar decisões importantes. O uso de IA tem um teto definido por empresa.</p>",
        "<p>A conexão com o WhatsApp é feita por leitura de QR Code, e não pela API oficial. O WhatsApp pode limitar ou banir números a seu critério, e a Contratada não controla nem responde por essas decisões.</p>",
      ],
    },
    {
      id: "responsabilidade",
      title: "10. Limitação de responsabilidade",
      html: [
        "<p>Na extensão permitida pela lei, a Contratada não responde por danos indiretos, lucros cessantes ou perdas decorrentes de uso inadequado, de falhas de serviços de terceiros ou de informações incorretas inseridas pela Contratante. A responsabilidade total fica limitada ao valor pago pela Contratante nos 12 meses anteriores ao fato.</p>",
        "<p>Nada neste contrato limita direitos que a lei não permita limitar, inclusive os do Código de Defesa do Consumidor, quando aplicável.</p>",
      ],
    },
    {
      id: "aceite",
      title: "11. Aceite eletrônico e foro",
      html: [
        "<p>Ao marcar o aceite no checkout, a Contratante concorda com este contrato. Registramos a data, a hora e a versão aceita como prova do aceite.</p>",
        "<p>Este contrato é regido pelas leis do Brasil. Fica eleito o foro da comarca da sede da Contratada, ressalvado o foro do domicílio do consumidor quando a lei assim determinar.</p>",
        "<p>Dúvidas? Fale com a gente pela <a href=\"/contato\">página de contato</a>.</p>",
      ],
    },
  ],
};
