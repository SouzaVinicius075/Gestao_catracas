import { connection } from "../../config/turnstileDatabase.js";

const insert = (IDCompany) => {
    console.log("foi aqui");
    console.log(IDCompany);

    const query = `
        INSERT INTO Departamentos(COD_EMPRESA, Descricao) VALUES (${IDCompany}, "PADRAO")
    `
    return connection.execute(query)
}

export default {
    insert
}