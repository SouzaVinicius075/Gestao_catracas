import { connection } from "../../config/turnstileDatabase.js";

const list = () => {
    const query = `
    SELECT 
        Emp.COD_EMPRESA,
        Emp.Descricao,
        Emp.CNPJ,
        Dep.COD_DEPARTAMENTO
    from [Empresas] Emp
    INNER JOIN [Departamentos] Dep ON Dep.COD_EMPRESA = Emp.COD_EMPRESA
    `
    return connection.query(query)
}
const insert = (descricao, cnpj) => {
    const query = `
        INSERT INTO Empresas(Descricao, CNPJ) VALUES ("${descricao}", "${cnpj}")
    `


    return connection.execute(query)
}
const lastIndex = () => {
    console.log("ou aqui?");

    const query = `
        SELECT TOP 1 COD_EMPRESA from Empresas ORDER BY COD_EMPRESA desc 
    `
    return connection.query(query)
}
const update = () => {
    const query = `
        
    `
}

export default {
    list,
    insert,
    lastIndex
}