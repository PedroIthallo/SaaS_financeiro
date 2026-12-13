import { LEGAL } from "./legal-config";

export interface LegalSection {
  title: string;
  paragraphs: string[];
}

const S = LEGAL.serviceName;

export const TERMS_OF_USE: LegalSection[] = [
  {
    title: "1. Aceitação",
    paragraphs: [
      `Estes Termos de Uso regulam o uso do ${S}, aplicação de organização financeira pessoal e familiar. Ao marcar "Li e concordo" e clicar em "Autorizar e entrar", você declara que leu, compreendeu e aceita estes Termos e a Política de Privacidade. Sem esse aceite não é possível usar o serviço.`,
      `O serviço é oferecido por ${LEGAL.controllerName}, inscrito(a) sob o documento ${LEGAL.controllerDocument} ("Responsável"). Contato: ${LEGAL.contactEmail}.`,
    ],
  },
  {
    title: "2. O que o serviço é (e o que não é)",
    paragraphs: [
      "O serviço permite registrar receitas, despesas, contas, cartões, parcelamentos, recorrências, metas, orçamentos e investimentos, e visualizar relatórios, projeções e cotações.",
      "O serviço é uma ferramenta de organização. Ele NÃO é consultoria financeira, de investimentos, contábil, tributária ou jurídica, e nada nele constitui recomendação de compra, venda ou manutenção de qualquer ativo. Cálculos, projeções e estimativas (como rendimento de cofres, juros de parcelamentos e saldo projetado) são aproximações baseadas nos dados que você informa e podem divergir dos valores reais cobrados por bancos e instituições.",
      "As cotações exibidas são informativas, podem ter atraso, imprecisões ou indisponibilidade e não devem ser usadas como única base para decisões de investimento.",
    ],
  },
  {
    title: "3. Cadastro e segurança da conta",
    paragraphs: [
      "É necessário ter 18 anos completos ou, se menor, estar assistido(a) por responsável legal. Você deve fornecer informações verdadeiras e mantê-las atualizadas.",
      "Você é responsável por manter em sigilo sua senha e o acesso ao e-mail ou à conta Google usados no login, e por toda atividade realizada na sua conta. Avise-nos imediatamente se suspeitar de acesso indevido.",
      "Se você usar a planilha de lançamentos, mantenha-a privada e compartilhada só com quem deve ter acesso, e não registre nela senhas nem dados de cartão.",
      "Não informe no serviço senhas bancárias, códigos de segurança (CVV) ou números completos de cartão. O serviço não precisa desses dados.",
    ],
  },
  {
    title: "4. Conta familiar",
    paragraphs: [
      'O titular da conta pode gerar links de convite para outras pessoas ("familiares"). Quem aceita o convite passa a ver, e, se o titular permitir, a editar e lançar, os dados financeiros da conta do titular. Enquanto estiver na conta familiar, o familiar não visualiza seus próprios dados, e pode sair a qualquer momento.',
      "O titular é responsável por escolher com quem compartilha o link, por definir o nível de permissão e por remover o acesso quando desejar. Quem tem o link e o aceita primeiro passa a ter acesso, portanto trate-o como uma senha. Cada link serve para uma única pessoa.",
      "Ao aceitar um convite, o familiar reconhece que os dados que ele lançar pertencem à conta do titular e ficarão visíveis a este.",
    ],
  },
  {
    title: "5. Assistente com inteligência artificial",
    paragraphs: [
      "A importação de extratos usa regras, o seu histórico e, quando necessário, inteligência artificial para sugerir categorias. As sugestões podem errar: confira cada movimentação antes de confirmar. Evite enviar extratos com dados de terceiros que você não possa compartilhar.",
      "O assistente usa inteligência artificial para responder perguntas e propor lançamentos com base nos dados da sua conta. As respostas são geradas automaticamente, podem conter erros e devem ser conferidas por você. Lançamentos propostos só são gravados depois da sua confirmação.",
      "Para funcionar, as informações necessárias da conversa e um resumo dos seus dados financeiros são enviados ao provedor de inteligência artificial contratado, conforme detalhado na Política de Privacidade.",
    ],
  },
  {
    title: "6. Uso permitido",
    paragraphs: [
      "É proibido: usar o serviço para fins ilícitos; tentar acessar dados de outras contas; contornar limites de segurança ou de permissão; realizar engenharia reversa, varredura automatizada ou sobrecarga do serviço; inserir conteúdo ilegal ou que viole direitos de terceiros; e compartilhar o acesso de forma que viole estes Termos.",
      "O Responsável pode suspender ou encerrar contas que violem estes Termos ou coloquem em risco a segurança do serviço ou de outros usuários.",
    ],
  },
  {
    title: "7. Seus dados e sua responsabilidade",
    paragraphs: [
      "Os dados que você insere continuam sendo seus. Você concede ao Responsável apenas a licença necessária para armazená-los e processá-los com a finalidade de prestar o serviço.",
      "Você é responsável pela exatidão do que lança. O serviço oferece exportação dos seus dados (em Relatórios); recomendamos manter cópias próprias.",
    ],
  },
  {
    title: "8. Fase de testes, disponibilidade e alterações",
    paragraphs: [
      "O serviço está em evolução. Funcionalidades podem ser alteradas, limitadas ou removidas, e pode haver interrupções para manutenção ou por falhas de terceiros (hospedagem, banco de dados, provedores de dados e de inteligência artificial). Não garantimos funcionamento ininterrupto nem ausência de erros.",
      "Atualmente o uso é gratuito. Se algum recurso passar a ser pago, você será avisado(a) com antecedência e nenhuma cobrança será feita sem a sua contratação expressa.",
    ],
  },
  {
    title: "9. Propriedade intelectual",
    paragraphs: [
      `O software, a marca ${S}, o design e os textos do serviço pertencem ao Responsável ou a seus licenciantes. Estes Termos não transferem a você nenhum direito sobre eles, além do direito de uso pessoal e não exclusivo do serviço.`,
    ],
  },
  {
    title: "10. Limitação de responsabilidade",
    paragraphs: [
      "Nos limites permitidos pela lei, e sem afastar direitos que a legislação (inclusive o Código de Defesa do Consumidor) garante a você, o Responsável não responde por decisões financeiras tomadas com base nas informações do serviço, por lucros cessantes, por falhas ou indisponibilidade de terceiros, nem por acesso indevido decorrente de descuido com sua senha ou com links de convite.",
    ],
  },
  {
    title: "11. Encerramento",
    paragraphs: [
      "Você pode parar de usar o serviço a qualquer momento e excluir sua conta e seus dados em Configurações → Excluir minha conta (ou solicitar pelo canal de contato), conforme a Política de Privacidade. Após o encerramento, o acesso é desativado e os dados são eliminados nos prazos indicados naquela política, ressalvadas obrigações legais de guarda.",
    ],
  },
  {
    title: "12. Alterações destes Termos",
    paragraphs: [
      "Podemos atualizar estes Termos. Quando houver mudança relevante, será necessário um novo aceite para continuar usando o serviço. A data da versão vigente consta no topo deste documento.",
    ],
  },
  {
    title: "13. Lei aplicável e foro",
    paragraphs: [
      "Estes Termos são regidos pelas leis da República Federativa do Brasil. Fica eleito o foro do domicílio do usuário consumidor para dirimir controvérsias, sem prejuízo de solução amigável pelo canal de contato.",
    ],
  },
];

export const PRIVACY_POLICY: LegalSection[] = [
  {
    title: "1. Quem somos e como falar com a gente",
    paragraphs: [
      `Esta Política explica como os seus dados pessoais são tratados no ${S}, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 – LGPD).`,
      `Controlador: ${LEGAL.controllerName} (${LEGAL.controllerDocument}). Encarregado pelo tratamento de dados (DPO): ${LEGAL.dpoName}. Contato para qualquer assunto de privacidade: ${LEGAL.contactEmail}.`,
    ],
  },
  {
    title: "2. Quais dados tratamos",
    paragraphs: [
      "Dados de cadastro e acesso: nome, e-mail, foto de perfil (quando você entra com Google), identificador da conta e dados de sessão.",
      "Dados financeiros que você mesmo insere: lançamentos (receitas, despesas, transferências), contas, cartões (nome, limite, datas de fechamento e vencimento), parcelamentos, recorrências, categorias, orçamentos, metas, investimentos e observações que você escrever.",
      "Conta familiar: vínculo entre titular e familiar, nome informado no convite e nível de permissão.",
      "Assistente de IA: o texto que você escreve, as respostas e os lançamentos propostos.",
      "Registro do aceite: versão dos Termos aceita, data e hora e identificação do navegador, para comprovar o seu consentimento.",
      "Dados técnicos: endereço IP, data e hora de acesso, navegador e dispositivo, gerados pela hospedagem e pela autenticação para segurança e funcionamento.",
      "Não coletamos senhas de banco, CVV nem número completo de cartão, e não acessamos suas contas bancárias. Dados financeiros não são “dados sensíveis” nos termos da LGPD, mas os tratamos com cuidado reforçado.",
    ],
  },
  {
    title: "3. Para que usamos e em que base legal",
    paragraphs: [
      "Prestar o serviço (criar sua conta, guardar e calcular seus lançamentos, gerar relatórios e projeções, permitir a conta familiar): execução de contrato, LGPD art. 7º, V.",
      "Segurança, prevenção a fraudes e melhoria do serviço: legítimo interesse, art. 7º, IX, sempre respeitando seus direitos e expectativas.",
      "Cumprir obrigações legais, como guardar registros de acesso: art. 7º, II (Marco Civil da Internet).",
      "Registrar o seu aceite destes documentos e usar o assistente de IA: consentimento, art. 7º, I, que você pode revogar a qualquer momento (veja o item 8).",
      "Não vendemos seus dados, não os usamos para publicidade e não os compartilhamos para fins comerciais de terceiros.",
    ],
  },
  {
    title: "4. Com quem compartilhamos (operadores e terceiros)",
    paragraphs: [
      "Compartilhamos dados apenas com prestadores necessários ao funcionamento, que os tratam em nosso nome: banco de dados e autenticação (Supabase), hospedagem da aplicação (Vercel), login social (Google) e provedor de inteligência artificial do assistente (atualmente Google Gemini, via API).",
      "Para o assistente, enviamos ao provedor de IA o texto da conversa e um resumo dos seus dados do período consultado (saldos, lançamentos, categorias, metas e orçamento). Não enviamos sua senha. Configuramos o uso por API, sem finalidade de publicidade; consulte as condições do provedor para saber como ele trata os dados.",
      "Cotações: ao pesquisar ou acompanhar um ativo, o código do ativo (por exemplo, PETR4) é consultado em fonte pública de cotações. Não enviamos seus dados pessoais nem seus valores.",
      "Importação de extratos (opcional): arquivos OFX e CSV são lidos no seu navegador, e só as movimentações que você enviar para a Caixa de entrada ficam guardadas na sua conta. Arquivos PDF são enviados ao provedor de inteligência artificial apenas para a leitura. Para sugerir categorias, enviamos ao provedor de IA somente as descrições das movimentações e os nomes das suas categorias, sem valores, datas ou dados de conta. Nada é lançado sem a sua confirmação.",
      "Planilha de lançamentos (opcional): se você conectar uma planilha do Google Planilhas, o serviço lê as linhas de lançamento dessa planilha e escreve nela apenas o status de cada linha. O conteúdo da planilha fica sob as regras do Google e do titular da planilha; quem tem permissão de edição nela pode propor lançamentos, que só entram na conta depois de confirmados na Caixa de entrada. Você pode desconectar a planilha a qualquer momento.",
      "Conta familiar: os dados financeiros da conta ficam visíveis aos familiares convidados pelo titular, conforme a permissão que ele definiu.",
      "Também podemos divulgar dados quando exigido por lei, ordem judicial ou autoridade competente.",
    ],
  },
  {
    title: "5. Transferência internacional",
    paragraphs: [
      "Alguns prestadores (hospedagem, IA, login) podem processar dados em servidores fora do Brasil. Nesses casos, adotamos as salvaguardas previstas no art. 33 da LGPD, como cláusulas contratuais e a escolha de fornecedores com padrões reconhecidos de segurança e privacidade.",
    ],
  },
  {
    title: "6. Por quanto tempo guardamos",
    paragraphs: [
      "Mantemos seus dados enquanto sua conta estiver ativa. Ao pedir a exclusão, eliminamos seus dados financeiros e de cadastro em até 30 dias, ressalvados registros que a lei obrigue a guardar (como logs de acesso por 6 meses, Marco Civil da Internet, art. 15) e dados necessários ao exercício regular de direitos.",
      "Cópias de segurança podem conservar dados por um curto período adicional antes de serem sobrescritas.",
    ],
  },
  {
    title: "7. Como protegemos",
    paragraphs: [
      "Adotamos medidas técnicas e organizacionais proporcionais ao risco: conexão criptografada (HTTPS), autenticação, regras de acesso por linha no banco de dados que impedem um usuário de ler dados de outro (exceto o vínculo da conta familiar autorizado pelo titular), controle de permissão de leitura/edição, segredos de integração fora do código e criptografia em repouso oferecida pelo provedor do banco de dados.",
      "Nenhum sistema é totalmente imune a falhas. Em caso de incidente que possa causar risco ou dano relevante, comunicaremos você e a Autoridade Nacional de Proteção de Dados (ANPD) em prazo razoável, nos termos do art. 48 da LGPD.",
      "Você também ajuda: use senha forte e exclusiva, não compartilhe seu acesso e trate os links de convite como senhas.",
    ],
  },
  {
    title: "8. Seus direitos (LGPD, art. 18)",
    paragraphs: [
      "Você pode solicitar, a qualquer momento: confirmação de que tratamos seus dados; acesso; correção de dados incompletos ou desatualizados; anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desconformidade; portabilidade; informação sobre com quem compartilhamos; eliminação dos dados tratados com base no consentimento; e revogação do consentimento.",
      "Você pode exportar seus dados em Relatórios e excluir sua conta e seus dados a qualquer momento em Configurações → Excluir minha conta. Demais pedidos devem ser enviados ao contato indicado no item 1; responderemos em prazo razoável e, no máximo, em 15 dias, conforme a regulamentação aplicável.",
      "Revogar o consentimento para o tratamento essencial ao serviço (como o armazenamento dos seus lançamentos) implica a impossibilidade de continuar usando o serviço. O assistente de IA é um recurso opcional: você pode deixar de usá-lo.",
      "Decisões automatizadas: o assistente apenas sugere informações e lançamentos; nenhuma decisão com efeito jurídico sobre você é tomada automaticamente. Você pode pedir revisão e explicações (art. 20).",
      "Se entender que seus direitos não foram atendidos, você pode reclamar à ANPD (gov.br/anpd).",
    ],
  },
  {
    title: "9. Cookies e armazenamento local",
    paragraphs: [
      "Usamos apenas armazenamento essencial no navegador para manter sua sessão de login e preferências (como o tema). Não usamos cookies de publicidade nem ferramentas de rastreamento de terceiros.",
    ],
  },
  {
    title: "10. Crianças e adolescentes",
    paragraphs: [
      "O serviço não é destinado a menores de 18 anos sem a assistência de um responsável legal. Se identificarmos dados de menor tratados sem a devida autorização, eles serão eliminados (LGPD, art. 14).",
    ],
  },
  {
    title: "11. Futuras conexões com bancos",
    paragraphs: [
      "Se o serviço passar a oferecer conexão com contas bancárias (por exemplo, via Open Finance), isso dependerá de consentimento específico, separado deste, com explicação clara dos dados acessados, da finalidade e do prazo, e você poderá revogá-lo quando quiser.",
    ],
  },
  {
    title: "12. Alterações desta Política",
    paragraphs: [
      "Podemos atualizar esta Política. Mudanças relevantes exigirão um novo aceite. A versão vigente e sua data aparecem no topo do documento.",
    ],
  },
];
