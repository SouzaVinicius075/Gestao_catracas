import personModels from "../../models/turnstile/personModels.js"
import employeeModels from "../../models/turnstile/employeeModels.js"
const insert = async (req, res) => {
    try {
        await personModels.insert()
        const lastIndex = await personModels.lastIndex()
        const COD_PESSOA = lastIndex[0].COD_PESSOA

        const result = await employeeModels.insert(COD_PESSOA, req.body.nome, req.body.COD_DEP, req.body.COD_ZT || 1, req.body.COD_PER)

        return res.status(201).json(COD_PESSOA)

    } catch (error) {
        return res.status(500).json(error.message)
    }
}
const find = async (req, res) => {
    try {
        const employeeInfo = await employeeModels.find(req.params.employeeID)

        return res.status(200).json(employeeInfo)
    } catch (error) {
        res.status(500).json(error.message)
    }
}
const listByCompanies = async (req, res) => {
    try {
        const companyEmployees = await employeeModels.listByCompany(Object.keys(req.query)[0], Object.values(req.query)[0])
        return res.status(200).json(companyEmployees)
    } catch (error) {
        return res.status(500).json(error.message)
    }
}
const update = async (req, res) => {
    try {
        const { nome, COD_PERFIL } = req.body
        const entradas = Object.fromEntries(
            Object.entries({ nome, COD_PERFIL }).filter(([, valor]) => valor)
        )
        let query = ``
        for(let entrada of entradas){
            query =+ `${Object.keys(entrada)[0]} = `
        }
        await employeeModels.update(req.params.employeeID, entradas)
    } catch (error) {
        res.status(500).json(error.message)

    }
}


export default {
    insert,
    update,
    listByCompanies,
    find
}