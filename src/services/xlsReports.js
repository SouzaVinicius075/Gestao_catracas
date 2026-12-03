// service/xlsReports.js
// ---------------------------------------------------------------------------
// Versão Excel do relatório de comprovação de acesso aos refeitórios
// (mesmo modelo do pdfReports.js).
//
// Recebe o objeto já tratado pelo controller `clientsByServices`:
//
//   { [cliente]: { [servico]: { [local]: { [pessoa]: [DataHora, ...] } } } }
//
// e devolve um arquivo .xlsx por cliente, empacotados em um único ZIP (Buffer).
// Dentro de cada planilha há uma aba por Serviço, organizada por
// Dia -> Local -> Pessoa (Nome | Horário).
//
// Dependências (adicionar ao package.json do projeto):
//   npm install exceljs archiver
//
// Uso típico no controller (escolhendo o formato via query param):
//
//   import pdfReports from "../../service/pdfReports.js";
//   import xlsReports from "../../service/xlsReports.js";
//   ...
//   const formato = (req.query.formato || "pdf").toLowerCase();
//   const zipBuffer = formato === "xlsx"
//     ? await xlsReports.gerarRelatorioXlsClientes(dadosTratados)
//     : await pdfReports.gerarRelatorioPdfClientes(dadosTratados);
//   res.setHeader("Content-Type", "application/zip");
//   res.setHeader("Content-Disposition", `attachment; filename=relatorios_${formato}.zip`);
//   return res.status(200).send(zipBuffer);
// ---------------------------------------------------------------------------

import { createRequire } from "node:module";
import { PassThrough } from "node:stream";

const require = createRequire(import.meta.url);

// Ambos os pacotes são CommonJS; carregar via require evita problemas de
// interop CJS/ESM (o mesmo motivo do pdfReports.js).
const ExcelJS = require("exceljs");
const archiver = require("archiver");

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
  titulo: "FF1F3864",
  faixaDia: "FF1F3864",
  headerTabela: "FF2E5395",
  linhaAlt: "FFF2F5FA",
  borda: "FFC7D2E0",
  textoSecundario: "FF666666",
  branco: "FFFFFFFF",
};

const FONTE = "Arial";
const NOME_EMPRESA_RODAPE = "2G2M Gestão de Restaurantes";

// ---------------------------------------------------------------------------
// Interpretação de data/hora (idêntica ao pdfReports.js)
//
// O controller monta DataHora com `toLocaleString()` sem locale fixo, então
// o texto pode vir como "27/07/2026, 07:10:09" (pt-BR) ou
// "7/27/2026, 7:10:09 AM" (en-US), conforme o servidor.
// ---------------------------------------------------------------------------
function parseDataHora(valor) {
  if (valor instanceof Date) return valor;

  const texto = String(valor).trim();

  const matchBr = texto.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2}):(\d{2})$/
  );
  if (matchBr) {
    const [, dia, mes, ano, hora, minuto, segundo] = matchBr.map(Number);
    return new Date(ano, mes - 1, dia, hora, minuto, segundo);
  }

  const dataNativa = new Date(texto);
  if (!Number.isNaN(dataNativa.getTime())) return dataNativa;

  return null;
}

function pad2(numero) {
  return String(numero).padStart(2, "0");
}

function formatarDia(data) {
  return `${pad2(data.getDate())}/${pad2(data.getMonth() + 1)}/${data.getFullYear()}`;
}

/** Hora do dia como fração de dia (formato de hora nativo do Excel). */
function horaComoFracaoDeDia(data) {
  return (data.getHours() * 3600 + data.getMinutes() * 60 + data.getSeconds()) / 86400;
}

function compararDatasBr(a, b) {
  const [da, ma, aa] = a.split("/").map(Number);
  const [db, mb, ab] = b.split("/").map(Number);
  return new Date(aa, ma - 1, da) - new Date(ab, mb - 1, db);
}

function nomeArquivoSeguro(nome) {
  return (
    nome
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "relatorio"
  );
}

/** Nome de aba válido no Excel: até 31 caracteres, sem []:*?/\ e único. */
function nomeAbaSeguro(nome, usados) {
  let base = String(nome).replace(/[\[\]:*?/\\]/g, " ").trim().slice(0, 31) || "Servico";
  let candidato = base;
  let contador = 2;
  while (usados.has(candidato.toLowerCase())) {
    const sufixo = ` (${contador})`;
    candidato = base.slice(0, 31 - sufixo.length) + sufixo;
    contador += 1;
  }
  usados.add(candidato.toLowerCase());
  return candidato;
}

// ---------------------------------------------------------------------------
// Reorganização dos dados:
//   Cliente -> Serviço -> Local -> Pessoa -> [DataHora]         (entrada)
//   Cliente -> Serviço -> Dia -> Local -> Pessoa -> [{data}]    (uso interno)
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

            if (!porDia.has(diaStr)) porDia.set(diaStr, new Map());
            const porLocal = porDia.get(diaStr);

            if (!porLocal.has(local)) porLocal.set(local, new Map());
            const porPessoa = porLocal.get(local);

            if (!porPessoa.has(pessoa)) porPessoa.set(pessoa, []);
            porPessoa.get(pessoa).push({ data: dt });
          }
        }
      }
    }
  }

  if (ignorados > 0) {
    // eslint-disable-next-line no-console
    console.warn(
      `[xlsReports] ${ignorados} registro(s) de DataHora não puderam ser interpretados e foram ignorados no relatório.`
    );
  }

  return porCliente;
}

/** Totais (colaboradores distintos, registros, datas) de um Map Dia -> Local -> Pessoa. */
function totalizarDias(porDia) {
  let registros = 0;
  const pessoas = new Set();
  for (const porLocal of porDia.values()) {
    for (const porPessoa of porLocal.values()) {
      for (const [pessoa, regs] of porPessoa.entries()) {
        pessoas.add(pessoa);
        registros += regs.length;
      }
    }
  }
  return { registros, pessoas: pessoas.size };
}

// ---------------------------------------------------------------------------
// Estilos de célula
// ---------------------------------------------------------------------------
const bordaFina = {
  top: { style: "thin", color: { argb: CORES.borda } },
  left: { style: "thin", color: { argb: CORES.borda } },
  bottom: { style: "thin", color: { argb: CORES.borda } },
  right: { style: "thin", color: { argb: CORES.borda } },
};

function preencher(cell, argb) {
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
}

/** Escreve uma linha mesclada A:B com texto e estilo. */
function linhaMesclada(ws, numeroLinha, texto, { font, fill, alignment, altura } = {}) {
  ws.mergeCells(`A${numeroLinha}:B${numeroLinha}`);
  const cell = ws.getCell(`A${numeroLinha}`);
  cell.value = texto;
  cell.font = font ?? { name: FONTE, size: 10 };
  cell.alignment = alignment ?? { vertical: "middle", horizontal: "left" };
  if (fill) preencher(cell, fill);
  if (altura) ws.getRow(numeroLinha).height = altura;
  return cell;
}

// ---------------------------------------------------------------------------
// Montagem de uma aba (um Serviço) dentro da planilha do cliente
// ---------------------------------------------------------------------------
function construirAbaServico(workbook, nomeAba, cliente, servico, porDia, periodoCliente, totaisCliente) {
  const ws = workbook.addWorksheet(nomeAba, {
    pageSetup: {
      paperSize: 9, // A4
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.6, right: 0.6, top: 0.7, bottom: 0.8, header: 0.3, footer: 0.3 },
    },
    headerFooter: {
      // O espaço após &8 evita que o "2" de "2G2M" seja lido como parte do tamanho da fonte (&82)
      oddFooter: `&L&8 ${NOME_EMPRESA_RODAPE} — Relatório de Comprovação de Acesso aos Refeitórios&R&8 Página &P de &N`,
    },
    views: [{ showGridLines: false }],
  });

  ws.columns = [
    { key: "nome", width: 56 },
    { key: "horario", width: 16 },
  ];

  const totaisServico = totalizarDias(porDia);
  let linha = 1;

  linhaMesclada(ws, linha, cliente, {
    font: { name: FONTE, size: 18, bold: true, color: { argb: CORES.titulo } },
    altura: 28,
  });
  linha += 1;

  linhaMesclada(
    ws,
    linha,
    `Relatório de Comprovação de Acesso aos Refeitórios — Período: ${periodoCliente}`,
    {
      font: { name: FONTE, size: 10, color: { argb: CORES.textoSecundario } },
      alignment: { vertical: "middle", horizontal: "left", wrapText: true },
      altura: 28,
    }
  );
  linha += 1;

  linhaMesclada(
    ws,
    linha,
    `Total de colaboradores distintos: ${totaisCliente.pessoas}   |   Total de registros de passagem: ${totaisCliente.registros}`,
    { font: { name: FONTE, size: 10, color: { argb: CORES.textoSecundario } } }
  );
  linha += 2;

  linhaMesclada(ws, linha, servico, {
    font: { name: FONTE, size: 14, bold: true, color: { argb: CORES.titulo } },
    altura: 22,
  });
  linha += 1;

  linhaMesclada(
    ws,
    linha,
    `${totaisServico.pessoas} colaborador(es) · ${totaisServico.registros} registro(s) neste serviço`,
    { font: { name: FONTE, size: 9, color: { argb: CORES.textoSecundario } } }
  );
  linha += 2;

  const diasOrdenados = [...porDia.keys()].sort(compararDatasBr);

  for (const dia of diasOrdenados) {
    const [d, m, a] = dia.split("/").map(Number);
    const diaSemana = DIAS_SEMANA[new Date(a, m - 1, d).getDay()];

    linhaMesclada(ws, linha, `  ${dia} – ${diaSemana}`, {
      font: { name: FONTE, size: 11.5, bold: true, color: { argb: CORES.branco } },
      fill: CORES.faixaDia,
      altura: 22,
    });
    linha += 1;

    const porLocal = porDia.get(dia);
    const locaisOrdenados = [...porLocal.keys()].sort();

    for (const local of locaisOrdenados) {
      const porPessoa = porLocal.get(local);
      const qtdPessoas = porPessoa.size;
      const qtdRegistros = [...porPessoa.values()].reduce((acc, regs) => acc + regs.length, 0);

      linha += 1; // respiro antes do título do local
      linhaMesclada(ws, linha, `${local}   (${qtdPessoas} colaborador(es) · ${qtdRegistros} registro(s))`, {
        font: { name: FONTE, size: 11, bold: true, color: { argb: CORES.titulo } },
        altura: 18,
      });
      linha += 1;

      // Cabeçalho da tabela
      const cabNome = ws.getCell(`A${linha}`);
      const cabHora = ws.getCell(`B${linha}`);
      cabNome.value = "Nome";
      cabHora.value = "Horário";
      for (const cell of [cabNome, cabHora]) {
        cell.font = { name: FONTE, size: 9.5, bold: true, color: { argb: CORES.branco } };
        cell.alignment = { vertical: "middle", horizontal: cell === cabHora ? "center" : "left", indent: cell === cabNome ? 1 : 0 };
        cell.border = bordaFina;
        preencher(cell, CORES.headerTabela);
      }
      ws.getRow(linha).height = 20;
      linha += 1;

      const primeiraLinhaDados = linha;
      const nomesOrdenados = [...porPessoa.keys()].sort((x, y) =>
        x.toUpperCase().localeCompare(y.toUpperCase())
      );

      let indice = 0;
      for (const nome of nomesOrdenados) {
        const registros = [...porPessoa.get(nome)].sort((r1, r2) => r1.data - r2.data);
        for (const { data } of registros) {
          const cNome = ws.getCell(`A${linha}`);
          const cHora = ws.getCell(`B${linha}`);

          cNome.value = nome;
          cNome.font = { name: FONTE, size: 9.5 };
          cNome.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

          cHora.value = horaComoFracaoDeDia(data);
          cHora.numFmt = "hh:mm:ss";
          cHora.font = { name: FONTE, size: 9.5 };
          cHora.alignment = { vertical: "middle", horizontal: "center" };

          for (const cell of [cNome, cHora]) {
            cell.border = bordaFina;
            if (indice % 2 === 1) preencher(cell, CORES.linhaAlt);
          }

          ws.getRow(linha).height = 16;
          linha += 1;
          indice += 1;
        }
      }
      const ultimaLinhaDados = linha - 1;

      // Linha de total (fórmula, recalculada pelo Excel se as linhas mudarem)
      const cTotalRotulo = ws.getCell(`A${linha}`);
      const cTotalValor = ws.getCell(`B${linha}`);
      cTotalRotulo.value = "Total de registros";
      cTotalRotulo.font = { name: FONTE, size: 9.5, bold: true, color: { argb: CORES.titulo } };
      cTotalRotulo.alignment = { vertical: "middle", horizontal: "right", indent: 1 };
      cTotalValor.value = {
        formula: `COUNT(B${primeiraLinhaDados}:B${ultimaLinhaDados})`,
        result: indice,
      };
      cTotalValor.font = { name: FONTE, size: 9.5, bold: true, color: { argb: CORES.titulo } };
      cTotalValor.alignment = { vertical: "middle", horizontal: "center" };
      cTotalValor.numFmt = "0";
      for (const cell of [cTotalRotulo, cTotalValor]) {
        cell.border = bordaFina;
      }
      linha += 2;
    }
  }

  return ws;
}

/** Monta o Workbook completo de um cliente. */
function construirWorkbookCliente(cliente, porServico) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = NOME_EMPRESA_RODAPE;
  workbook.title = `Relatório de Acesso aos Refeitórios — ${cliente}`;
  workbook.created = new Date();

  const todasAsDatas = [];
  const pessoasCliente = new Set();
  let registrosCliente = 0;
  for (const porDia of porServico.values()) {
    todasAsDatas.push(...porDia.keys());
    for (const porLocal of porDia.values()) {
      for (const porPessoa of porLocal.values()) {
        for (const [pessoa, regs] of porPessoa.entries()) {
          pessoasCliente.add(pessoa);
          registrosCliente += regs.length;
        }
      }
    }
  }
  const datasOrdenadas = [...new Set(todasAsDatas)].sort(compararDatasBr);
  const periodo =
    datasOrdenadas.length > 1
      ? `${datasOrdenadas[0]} a ${datasOrdenadas[datasOrdenadas.length - 1]}`
      : datasOrdenadas[0] ?? "—";
  const totaisCliente = { pessoas: pessoasCliente.size, registros: registrosCliente };

  const abasUsadas = new Set();
  const servicosOrdenados = [...porServico.keys()].sort();

  for (const servico of servicosOrdenados) {
    const nomeAba = nomeAbaSeguro(servico, abasUsadas);
    construirAbaServico(workbook, nomeAba, cliente, servico, porServico.get(servico), periodo, totaisCliente);
  }

  // Cliente sem nenhum registro interpretável: o Excel exige ao menos uma aba.
  if (workbook.worksheets.length === 0) {
    const ws = workbook.addWorksheet("Sem registros");
    ws.getCell("A1").value = `Nenhum registro encontrado para ${cliente}.`;
    ws.getCell("A1").font = { name: FONTE, size: 11 };
  }

  return workbook;
}

// ---------------------------------------------------------------------------
// API pública do serviço
// ---------------------------------------------------------------------------

/**
 * Gera uma planilha .xlsx (Buffer) para cada cliente presente no objeto
 * retornado por `accessesControllers.clientsByServices`.
 *
 * @param {object} dadosControlador - Cliente -> Serviço -> Local -> Pessoa -> [DataHora]
 * @returns {Promise<Array<{ cliente: string, nomeArquivo: string, buffer: Buffer }>>}
 */
async function gerarXlsPorCliente(dadosControlador) {
  const porCliente = reorganizar(dadosControlador);
  const resultado = [];

  for (const [cliente, porServico] of porCliente.entries()) {
    const workbook = construirWorkbookCliente(cliente, porServico);
    const conteudo = await workbook.xlsx.writeBuffer();

    resultado.push({
      cliente,
      nomeArquivo: `${nomeArquivoSeguro(cliente)}.xlsx`,
      buffer: Buffer.from(conteudo),
    });
  }

  return resultado;
}

/**
 * Cria uma instância de archive ZIP compatível com qualquer versão do pacote
 * "archiver" (v7 e anteriores: função; v8+: classe ZipArchive).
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
      "Verifique a versão instalada (`npm ls archiver`)."
  );
}

/**
 * Compacta uma lista de { nomeArquivo, buffer } em um único ZIP (Buffer).
 *
 * @param {Array<{ nomeArquivo: string, buffer: Buffer }>} arquivos
 * @returns {Promise<Buffer>}
 */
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
 * devolve diretamente o Buffer do ZIP com uma planilha .xlsx por cliente.
 *
 * @param {object} dadosControlador
 * @returns {Promise<Buffer>}
 */
async function gerarRelatorioXlsClientes(dadosControlador) {
  const arquivos = await gerarXlsPorCliente(dadosControlador);
  return criarZip(arquivos);
}

export default {
  gerarRelatorioXlsClientes,
  gerarXlsPorCliente,
  criarZip,
};
