// service/pdfReports.js
// ---------------------------------------------------------------------------
// Recebe o objeto já tratado pelo controller `clientsByServices`
// (accessesControllers.js), no formato:
//
//   { [cliente]: { [servico]: { [local]: { [pessoa]: [DataHora, ...] } } } }
//
// e devolve um PDF por cliente, agrupado por Serviço -> Dia -> Local -> Pessoa,
// empacotados em um único arquivo ZIP (Buffer), pronto para ser enviado como
// resposta HTTP (ou salvo em disco).
//
// Dependências (adicionar ao package.json do projeto):
//   npm install pdfmake archiver
//
// Uso típico dentro do controller:
//
//   import pdfReports from "../../service/pdfReports.js";
//   ...
//   const dadosTratados = getAccesses.reduce(...) // exatamente como já é feito hoje
//   const zipBuffer = await pdfReports.gerarRelatorioPdfClientes(dadosTratados);
//   res.setHeader("Content-Type", "application/zip");
//   res.setHeader("Content-Disposition", "attachment; filename=relatorios.zip");
//   return res.status(200).send(zipBuffer);
// ---------------------------------------------------------------------------

import path from "node:path";
import { createRequire } from "node:module";
import { PassThrough } from "node:stream";
import pdfMakeDefault from "pdfmake";

const require = createRequire(import.meta.url);

// O pacote "archiver" é CommonJS. Em algumas combinações de versão do Node
// com a versão do archiver, `import archiver from "archiver"` falha com
// "does not provide an export named 'default'" porque o Node não consegue
// sintetizar o export default automaticamente. Usar `require` (via
// createRequire) evita esse problema por completo, pois carrega o módulo
// exatamente como o CommonJS original exporta.
const archiver = require("archiver");

// ---------------------------------------------------------------------------
// Configuração das fontes (o pacote "pdfmake" já traz a família Roboto em
// node_modules/pdfmake/fonts/Roboto — localizamos dinamicamente para não
// depender da estrutura de pastas de quem consome este serviço).
// ---------------------------------------------------------------------------
const pastaFontesRoboto = path.join(
  path.dirname(require.resolve("pdfmake/package.json")),
  "fonts",
  "Roboto"
);

pdfMakeDefault.setFonts({
  Roboto: {
    normal: path.join(pastaFontesRoboto, "Roboto-Regular.ttf"),
    bold: path.join(pastaFontesRoboto, "Roboto-Medium.ttf"),
    italics: path.join(pastaFontesRoboto, "Roboto-Italic.ttf"),
    bolditalics: path.join(pastaFontesRoboto, "Roboto-MediumItalic.ttf"),
  },
});
pdfMakeDefault.setUrlAccessPolicy(() => false);
pdfMakeDefault.setLocalAccessPolicy((caminho) => caminho.startsWith(pastaFontesRoboto));

const DIAS_SEMANA = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

const CORES = {
  titulo: "#1F3864",
  faixaDia: "#1F3864",
  headerTabela: "#2E5395",
  linhaAlt: "#F2F5FA",
  borda: "#C7D2E0",
  textoSecundario: "#666666",
  textoRodape: "#888888",
};

const LARGURA_UTIL_PT = 511; // A4 (595pt) - margens de 42pt de cada lado
const NOME_EMPRESA_RODAPE = "2G2M Gestão de Restaurantes";

// ---------------------------------------------------------------------------
// Interpretação de data/hora
//
// O controller monta `funcionario.DataHora = new Date(...).toLocaleString()`
// SEM informar um locale fixo. Isso significa que o formato do texto
// (dd/mm/aaaa, HH:MM:SS  x  M/D/AAAA, H:MM:SS AM/PM) depende do locale padrão
// configurado no servidor Node em produção — por isso o parser abaixo aceita
// os dois formatos mais comuns e ainda cai para `new Date(valor)` como
// último recurso. Veja a observação no final da resposta sobre deixar isso
// 100% determinístico alterando uma linha do controller.
// ---------------------------------------------------------------------------
function parseDataHora(valor) {
  if (valor instanceof Date) return valor;

  const texto = String(valor).trim();

  // Formato brasileiro: "27/07/2026, 07:10:09" ou "27/07/2026 07:10:09"
  const matchBr = texto.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2}):(\d{2})$/
  );
  if (matchBr) {
    const [, dia, mes, ano, hora, minuto, segundo] = matchBr.map(Number);
    return new Date(ano, mes - 1, dia, hora, minuto, segundo);
  }

  // Qualquer outro formato que o motor JS já saiba interpretar nativamente
  // (ISO 8601, ou o formato en-US "M/D/AAAA, h:mm:ss AM/PM" que o
  // toLocaleString() sem locale costuma gerar).
  const dataNativa = new Date(texto);
  if (!Number.isNaN(dataNativa.getTime())) return dataNativa;

  return null; // valor não interpretável — será ignorado, ver reorganizar()
}

function pad2(numero) {
  return String(numero).padStart(2, "0");
}

function formatarDia(data) {
  return `${pad2(data.getDate())}/${pad2(data.getMonth() + 1)}/${data.getFullYear()}`;
}

function formatarHora(data) {
  return `${pad2(data.getHours())}:${pad2(data.getMinutes())}:${pad2(data.getSeconds())}`;
}

/** Ordena strings "dd/mm/aaaa" cronologicamente */
function compararDatasBr(a, b) {
  const [da, ma, aa] = a.split("/").map(Number);
  const [db, mb, ab] = b.split("/").map(Number);
  return new Date(aa, ma - 1, da) - new Date(ab, mb - 1, db);
}

/** Nome de arquivo seguro a partir do nome do cliente */
function nomeArquivoSeguro(nome) {
  return (
    nome
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") // remove acentos
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "relatorio"
  );
}

// ---------------------------------------------------------------------------
// Reorganização dos dados:
//   Cliente -> Serviço -> Local -> Pessoa -> [DataHora]        (entrada)
//   Cliente -> Serviço -> Dia -> Local -> Pessoa -> [{hora,dt}] (uso interno)
// ---------------------------------------------------------------------------
function reorganizar(dadosControlador) {
  const porCliente = new Map();
  let ignorados = 0;

  for (const [cliente, servicos] of Object.entries(dadosControlador)) {
    if (!porCliente.has(cliente)) porCliente.set(cliente, new Map());
    const porServico = porCliente.get(cliente);

    for (const [servico, locais] of Object.entries(servicos)) {
      if (!porServico.has(servico)) porServico.set(servico, new Map());
      const porDia = porServico.get(servico);

      for (const [local, pessoas] of Object.entries(locais)) {
        for (const [pessoaBruta, timestamps] of Object.entries(pessoas)) {
          const pessoa = pessoaBruta.trim();

          for (const timestamp of timestamps) {
            const dt = parseDataHora(timestamp);
            if (!dt) {
              ignorados += 1;
              continue;
            }

            const diaStr = formatarDia(dt);
            const horaStr = formatarHora(dt);

            if (!porDia.has(diaStr)) porDia.set(diaStr, new Map());
            const porLocal = porDia.get(diaStr);

            if (!porLocal.has(local)) porLocal.set(local, new Map());
            const porPessoa = porLocal.get(local);

            if (!porPessoa.has(pessoa)) porPessoa.set(pessoa, []);
            porPessoa.get(pessoa).push({ hora: horaStr, data: dt });
          }
        }
      }
    }
  }

  if (ignorados > 0) {
    // eslint-disable-next-line no-console
    console.warn(
      `[pdfReports] ${ignorados} registro(s) de DataHora não puderam ser interpretados e foram ignorados no relatório.`
    );
  }

  return porCliente;
}

// ---------------------------------------------------------------------------
// Montagem do docDefinition (pdfmake)
// ---------------------------------------------------------------------------
const layoutTabela = {
  fillColor: (rowIndex) => (rowIndex > 0 && rowIndex % 2 === 0 ? CORES.linhaAlt : null),
  hLineWidth: () => 0.5,
  vLineWidth: () => 0.5,
  hLineColor: () => CORES.borda,
  vLineColor: () => CORES.borda,
  paddingLeft: () => 6,
  paddingRight: () => 6,
  paddingTop: () => 4,
  paddingBottom: () => 4,
};

const layoutSemBorda = {
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  paddingLeft: () => 8,
  paddingRight: () => 8,
  paddingTop: () => 6,
  paddingBottom: () => 6,
};

/** Tabela (Nome | Horário) de um local — o serviço já é o agrupador da seção. */
function construirTabelaLocal(porPessoa) {
  const nomesOrdenados = [...porPessoa.keys()].sort((a, b) =>
    a.toUpperCase().localeCompare(b.toUpperCase())
  );

  const linhas = [
    [
      { text: "Nome", style: "tableHeader", fillColor: CORES.headerTabela },
      { text: "Horário", style: "tableHeader", fillColor: CORES.headerTabela, alignment: "center" },
    ],
  ];

  for (const nome of nomesOrdenados) {
    const registros = [...porPessoa.get(nome)].sort((r1, r2) => r1.data - r2.data);
    for (const { hora } of registros) {
      linhas.push([
        { text: nome, fontSize: 8.5 },
        { text: hora, fontSize: 8.5, alignment: "center" },
      ]);
    }
  }

  return {
    table: { headerRows: 1, widths: ["*", 90], body: linhas, dontBreakRows: true },
    layout: layoutTabela,
    margin: [0, 4, 0, 10],
  };
}

function construirFaixaDia(dia) {
  const [d, m, a] = dia.split("/").map(Number);
  const diaSemana = DIAS_SEMANA[new Date(a, m - 1, d).getDay()];

  return {
    table: {
      widths: ["*"],
      body: [
        [
          {
            text: `${dia} – ${diaSemana}`,
            bold: true,
            fontSize: 11.5,
            color: "#FFFFFF",
            fillColor: CORES.faixaDia,
          },
        ],
      ],
    },
    layout: layoutSemBorda,
    margin: [0, 10, 0, 6],
  };
}

/** Conteúdo (array de nós pdfmake) de um Serviço inteiro, dentro de um cliente. */
function construirConteudoServico(servico, porDia) {
  const conteudo = [];

  const diasOrdenados = [...porDia.keys()].sort(compararDatasBr);
  let totalRegistros = 0;
  const totalPessoas = new Set();
  for (const porLocal of porDia.values()) {
    for (const porPessoa of porLocal.values()) {
      for (const [pessoa, regs] of porPessoa.entries()) {
        totalPessoas.add(pessoa);
        totalRegistros += regs.length;
      }
    }
  }

  conteudo.push({
    text: servico,
    style: "servicoTitulo",
    margin: [0, 14, 0, 2],
  });
  conteudo.push({
    text: `${totalPessoas.size} colaborador(es) · ${totalRegistros} registro(s) neste serviço`,
    style: "servicoInfo",
    margin: [0, 0, 0, 4],
  });

  for (const dia of diasOrdenados) {
    conteudo.push(construirFaixaDia(dia));

    const porLocal = porDia.get(dia);
    const locaisOrdenados = [...porLocal.keys()].sort();

    for (const local of locaisOrdenados) {
      const porPessoa = porLocal.get(local);
      const qtdPessoas = porPessoa.size;
      const qtdRegistros = [...porPessoa.values()].reduce((acc, regs) => acc + regs.length, 0);

      conteudo.push({
        text: [
          { text: local, style: "localTitulo" },
          { text: `   (${qtdPessoas} colaborador(es) · ${qtdRegistros} registro(s))`, style: "localInfo" },
        ],
      });

      conteudo.push(construirTabelaLocal(porPessoa));
    }
  }

  return conteudo;
}

/** Conteúdo completo de um cliente: título + todos os serviços. */
function construirConteudoCliente(cliente, porServico, ehPrimeiroCliente) {
  const conteudo = [];

  const servicosOrdenados = [...porServico.keys()].sort();

  let totalRegistros = 0;
  const totalPessoas = new Set();
  const todasAsDatas = [];
  for (const porDia of porServico.values()) {
    todasAsDatas.push(...porDia.keys());
    for (const porLocal of porDia.values()) {
      for (const porPessoa of porLocal.values()) {
        for (const [pessoa, regs] of porPessoa.entries()) {
          totalPessoas.add(pessoa);
          totalRegistros += regs.length;
        }
      }
    }
  }
  const datasOrdenadas = [...new Set(todasAsDatas)].sort(compararDatasBr);
  const periodo =
    datasOrdenadas.length > 1
      ? `${datasOrdenadas[0]} a ${datasOrdenadas[datasOrdenadas.length - 1]}`
      : datasOrdenadas[0] ?? "—";

  conteudo.push({
    text: cliente,
    style: "clienteTitulo",
    pageBreak: ehPrimeiroCliente ? undefined : "before",
  });

  conteudo.push({
    canvas: [
      { type: "line", x1: 0, y1: 0, x2: LARGURA_UTIL_PT, y2: 0, lineWidth: 1.2, lineColor: CORES.titulo },
    ],
    margin: [0, 4, 0, 8],
  });

  conteudo.push({
    text: `Relatório de Comprovação de Acesso aos Refeitórios — Período: ${periodo}`,
    style: "subtitulo",
  });
  conteudo.push({
    text: `Total de colaboradores distintos: ${totalPessoas.size}   |   Total de registros de passagem: ${totalRegistros}`,
    style: "subtitulo",
  });

  for (const servico of servicosOrdenados) {
    conteudo.push(...construirConteudoServico(servico, porServico.get(servico)));
  }

  return conteudo;
}

function construirDocDefinition(cliente, porServico) {
  return {
    pageSize: "A4",
    pageMargins: [42, 40, 42, 50],
    defaultStyle: { font: "Roboto", fontSize: 8.5 },
    styles: {
      clienteTitulo: { fontSize: 20, bold: true, color: CORES.titulo },
      subtitulo: { fontSize: 10.5, color: CORES.textoSecundario },
      servicoTitulo: { fontSize: 14, bold: true, color: CORES.titulo },
      servicoInfo: { fontSize: 9, color: CORES.textoSecundario },
      localTitulo: { fontSize: 11, bold: true, color: CORES.titulo },
      localInfo: { fontSize: 9, color: CORES.textoSecundario },
      tableHeader: { bold: true, fontSize: 9, color: "#FFFFFF" },
    },
    footer: (currentPage, pageCount) => ({
      margin: [42, 8, 42, 0],
      columns: [
        { text: `${NOME_EMPRESA_RODAPE} — Relatório de Comprovação de Acesso aos Refeitórios`, fontSize: 7.5, color: CORES.textoRodape },
        { text: `Página ${currentPage} de ${pageCount}`, fontSize: 7.5, color: CORES.textoRodape, alignment: "right" },
      ],
    }),
    content: construirConteudoCliente(cliente, porServico, true),
  };
}

// ---------------------------------------------------------------------------
// API pública do serviço
// ---------------------------------------------------------------------------

/**
 * Gera um PDF (Buffer) para cada cliente presente no objeto retornado por
 * `accessesControllers.clientsByServices`.
 *
 * @param {object} dadosControlador - Cliente -> Serviço -> Local -> Pessoa -> [DataHora]
 * @returns {Promise<Array<{ cliente: string, nomeArquivo: string, buffer: Buffer }>>}
 */
async function gerarPdfsPorCliente(dadosControlador) {
  const porCliente = reorganizar(dadosControlador);
  const resultado = [];

  for (const [cliente, porServico] of porCliente.entries()) {
    const docDefinition = construirDocDefinition(cliente, porServico);
    const documentoPdf = pdfMakeDefault.createPdf(docDefinition);
    const buffer = await documentoPdf.getBuffer();

    resultado.push({
      cliente,
      nomeArquivo: `${nomeArquivoSeguro(cliente)}.pdf`,
      buffer,
    });
  }

  return resultado;
}

/**
 * Compacta uma lista de { nomeArquivo, buffer } em um único ZIP (Buffer).
 *
 * @param {Array<{ nomeArquivo: string, buffer: Buffer }>} arquivos
 * @returns {Promise<Buffer>}
 */
/**
 * Cria uma instância de archive ZIP, compatível com qualquer versão do
 * pacote "archiver" instalada no projeto:
 *   - v7 e anteriores: `archiver` é uma função -> archiver("zip", opts)
 *   - algumas versões intermediárias:            archiver.create("zip", opts)
 *   - v8.0.0 em diante: API baseada em classes -> new archiver.ZipArchive(opts)
 */
function criarArchiveZip(opcoes) {
  if (typeof archiver === "function") {
    return archiver("zip", opcoes);
  }
  if (typeof archiver.create === "function") {
    return archiver.create("zip", opcoes);
  }
  if (archiver.ZipArchive) {
    return new archiver.ZipArchive(opcoes);
  }
  throw new Error(
    "Não foi possível determinar a API do pacote 'archiver' instalado. " +
      "Verifique a versão instalada (`npm ls archiver`) e a documentação em https://www.archiverjs.com/."
  );
}

async function criarZip(arquivos) {
  return new Promise((resolve, reject) => {
    const archive = criarArchiveZip({ zlib: { level: 9 } });

    const stream = new PassThrough();
    const pedacos = [];

    stream.on("data", (chunk) => pedacos.push(chunk));
    stream.on("end", () => resolve(Buffer.concat(pedacos)));

    archive.on("error", reject);
    archive.on("warning", (err) => {
      if (err.code !== "ENOENT") reject(err);
    });

    archive.pipe(stream);
    for (const { nomeArquivo, buffer } of arquivos) {
      archive.append(buffer, { name: nomeArquivo });
    }
    archive.finalize();
  });
}

/**
 * Função principal: recebe o objeto do controller `clientsByServices` e
 * devolve diretamente o Buffer do ZIP com um PDF por cliente.
 *
 * @param {object} dadosControlador
 * @returns {Promise<Buffer>}
 */
async function gerarRelatorioPdfClientes(dadosControlador) {
  const pdfs = await gerarPdfsPorCliente(dadosControlador);
  return criarZip(pdfs);
}

export default {
  gerarRelatorioPdfClientes,
  gerarPdfsPorCliente,
  criarZip,
};
