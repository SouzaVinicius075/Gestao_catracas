import prisma from "../config/prisma.js";

const list = () => {
    return prisma.comandas.findMany({
        select: {
            id: true,
            id_centro_custo: true,
            quantidade: true,
            assinado: true,
            centro_custo: true,
            data_referencia: true,
            servico: {
                select: {
                    descricao: true,
                    id: true
                }
            },
            usuario: {
                select: {
                    nome: true
                }
            },
            centro_custo: {
                select: {
                    descricao: true,
                    empresa: {
                        select: {
                            nome: true,
                            cnpj: true
                        }
                    }
                }
            }

        }, take: 20, orderBy: { id: 'desc' }
    })
}
const findByDate = (startDate, endDate) => {
    return prisma.comandas.findMany({
        select: {
            id: true,
            id_centro_custo: true,
            quantidade: true,
            assinado: true,
            centro_custo: true,
            data_referencia: true,
            servico: {
                select: {
                    descricao: true,
                    id: true
                }
            },
            usuario: {
                select: {
                    nome: true
                }
            },
            centro_custo: {
                select: {
                    descricao: true,
                    empresa: {
                        select: {
                            nome: true,
                            cnpj: true
                        }
                    }
                }
            }

        },
        where: {
            AND: [
                { data_referencia: { gte: new Date(startDate) } },
                { data_referencia: { lte: new Date(endDate) } }
            ]
        }
    })
}
const find = (objectFilter) => {
    return prisma.comandas.findMany({
        where: objectFilter,
        select: {
            id: true,
            id_centro_custo: true,
            quantidade: true,
            assinado: true,
            centro_custo: true,
            servico: {
                select: {
                    descricao: true
                }
            },
            usuario: {
                select: {
                    nome: true
                }
            },
            centro_custo: {
                select: {
                    descricao: true
                }
            }
        }
    })
}
const insert = (couponInsertData) => {
    return prisma.comandas.createMany({
        data: couponInsertData
    })
}
const remove = (objectFilter) => {
    return prisma.comandas.delete({
        where: objectFilter
    })
}


export default {
    list,
    findByDate,
    find,
    insert,
    remove
}