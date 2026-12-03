import fs from 'fs'

import accessModels from "../models/turnstile/accessModels.js";
import couponModels from "../models/couponModels.js";
import servicesModels from "../models/servicesModels.js";

const list = async (req, res) => {
    try {
        const { startDate, endDate } = req.query
        const identificaServico = (arrayServicos, horaPassagem) => {
            let horaConvertida = new Date(horaPassagem).toLocaleTimeString('pt-BR')
            for (let servico of arrayServicos) {
                if (horaConvertida >= servico.horaInicio && horaConvertida <= servico.horaFim) {
                    return servico.id
                }
            }
            return "Not Found"
        }
        let matricula = 10000
        const getAccesses = await accessModels.getClientsByPeriod(startDate, endDate)


        const getServices = await servicesModels.list()
        const getCoupons = await couponModels.findByDate(startDate, endDate)
        // console.log(getCoupons);

        let saida = []
        let falhas = []
        getCoupons?.map((item) => {
            let arrayData = new Date(item.data_referencia).toLocaleDateString('pt-BR', { timeZone: 'UTC' }).split("/")
            let arrayHora = new Date(item.data_referencia).toLocaleTimeString().split(':')
            for (let i = 0; i < item.quantidade; i++) {

                saida.push({
                    matricula: item.servico.id + `${matricula}`,
                    servico: item.servico.id,
                    cnpj: item.centro_custo.empresa.cnpj,
                    dia: arrayData[0],
                    mes: arrayData[1],
                    ano: arrayData[2],
                    hora: arrayHora[0],
                    minuto: arrayHora[1],
                    segundo: arrayHora[2]
                })
                matricula++
                console.log(item);

            }
        })
        getAccesses
            .map((item) => {
                item.servico = identificaServico(getServices, item.DataHora)
                if (item.servico != "Not Found" && item.empresa !== "2G2M GESTAO DE ALIMENTOS E SERVICOS LTDA" && item.cnpj) {
                    let arrayData = new Date(item.DataHora).toLocaleDateString('pt-BR').split("/")
                    let arrayHora = new Date(item.DataHora).toLocaleTimeString().split(':')

                    saida.push({
                        matricula: item.servico + `${matricula}`,
                        servico: item.servico,
                        cnpj: item.cnpj,
                        dia: arrayData[0],
                        mes: arrayData[1],
                        ano: arrayData[2],
                        hora: arrayHora[0],
                        minuto: arrayHora[1]
                    })
                    matricula++
                    return
                }
                falhas.push(item)
                return
            })
        const gerarTXT = () => {
            let tempo = Date.now()
            res.setHeader("Content-Type", "text/plain");
            res.setHeader("Content-Disposition", `attachment; filename="efetivos${tempo}.txt"`);
            saida.forEach((item) => {
                const linha = `${item.matricula} ${item.ano} ${item.mes} ${item.dia} ${item.hora} ${item.minuto} ${item.servico} ${item.cnpj}\n`
                res.write(linha)
            })
            return res.end()
        }
        gerarTXT()
    } catch (error) {
        return res.status(500).json(error.message)
    }
}

export default {
    list
}