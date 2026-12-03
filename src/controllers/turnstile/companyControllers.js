import companyModels from "../../models/turnstile/companyModels.js";
import departamentModels from "../../models/turnstile/departamentModels.js";

const list = async (req, res) => {
    try {
        const companies = await companyModels.list()
        return res.status(200).json(companies)
    } catch (error) {

    }
}
const insert = async (req, res) => {
    try {
        const { descricao, cnpj } = req.body
        await companyModels.insert(descricao, cnpj)
        const index = await companyModels.lastIndex()


        await departamentModels.insert(index[0].COD_EMPRESA)
        return res.json()
    } catch (error) {
        return res.status(500).json(error.message)
    }
}

export default {
    list,
    insert
}