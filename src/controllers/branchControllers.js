import branchModels from "../models/branchModels.js";
import companyModels from "../models/turnstile/companyModels.js";
import departamentModels from "../models/turnstile/departamentModels.js";

const list = async (req, res) => {
    try {
        const companies = await companyModels.list()
        if (companies.length == 0) {
            return res.status(404).json("Nenhum dado retornado")
        }

        return res.status(200).json(companies)
    } catch (error) {
        return res.status(500).json(error.message)
    }
}
const insert = async (req, res) => {
    try {
        const { id_matriz, descricao } = req.body
        const insertBranch = await branchModels.insert({
            id_matriz, descricao
        })
        await companyModels.insert(descricao, id_matriz)
        const lastIndex = await companyModels.lastIndex()
        console.log(lastIndex[0].COD_EMPRESA);

        await departamentModels.insert(lastIndex[0].COD_EMPRESA)

        return res.status(200).json(insertBranch)
    } catch (error) {
        return res.status(500).json(error.message)
    }
}

export default {
    insert,
    list
}