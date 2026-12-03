import cardModels from "../../models/turnstile/cardModels.js";
import employeeModels from "../../models/turnstile/employeeModels.js";

const list = async (req, res) => {
    try {
        const cardList = await cardModels.listByDepartament(req.query.COD_DEPARTAMENTO)
        return res.status(200).json(cardList)
    } catch (error) {
        return res.status(500).json(error.message)
    }
}
const insert = async (req, res) => {
    try {
        const { NUM_CARTAO, COD_PESSOA, CodigoDeBarras } = req.body
        const cardOwner = await cardModels.getOwner(NUM_CARTAO)
        if (cardOwner.length != 0) {
            return res.status(409).json(cardOwner[0])
        }

        await cardModels.insert(NUM_CARTAO, COD_PESSOA, CodigoDeBarras)

        return res.status(201).json()
    } catch (error) {
        return res.status(500).json(error.message)
    }
}
const update = async (req, res) => {
    try {
        await cardModels.update('nao sei', 123, req.query)
    } catch (error) {

    }
}
const disableEmployee = async (req, res) => {
    try {
        await cardModels.disableEmployee(req.params.COD_PESSOA)
        return res.status(204).json()
    } catch (error) {
        return res.status(500).json(error.message)
    }
}
const disableCompany = async (req, res) => {
    try {
        const arrayEmployees = await employeeModels.listByCompany(Object.keys(req.query)[0], Object.values(req.query)[0])
        let arrayPersons = []

        arrayEmployees.map((arr) => {
            return arrayPersons.push(arr.COD_PESSOA)

        })
        await cardModels.disableCompany(arrayPersons)
        return res.status(204).json()


    } catch (error) {
        return res.status(500).json(error.message)
    }
}
const getOwner = async (req, res) => {
    try {
        const getOwner = await cardModels.getOwner(req.params.IDCard)
        if (getOwner.length == 0) {
            return res.status(404).json("Cartão não encontrado ou nenhuma titularidade vinculada ao Cartão")
        }
        return res.status(200).json(getOwner)
    } catch (error) {
        return res.status(500).json(error.message)
    }
}
const unlink = async (req, res) => {
    try {
        const { NUM_CARTAO } = req.body
    } catch (error) {

    }
}
export default {
    list,
    insert,
    update,
    disableCompany,
    disableEmployee,
    getOwner
}