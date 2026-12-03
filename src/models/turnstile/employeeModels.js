import { connection } from "../../config/turnstileDatabase.js"

const lastIndex = () => {
    const query = `
    SELECT TOP 1 * from [Funcionarios]
    ORDER BY [Funcionarios].COD_PESSOA DESC
    `
    return connection.query(query)
}
const insert = (COD_PESSOA, nome, COD_DEPARTAMENTO, COD_ZT, COD_PERFIL) => {
    console.log(COD_PESSOA, ' ', nome, ' ', COD_DEPARTAMENTO, ' ', COD_ZT, ' ', COD_PERFIL);

    const query = `
    INSERT INTO [Funcionarios]([COD_PESSOA], [nome], [COD_DEPARTAMENTO], [COD_ZT], [COD_PERFIL]) 
    VALUES (${COD_PESSOA}, '${nome}',${COD_DEPARTAMENTO}, ${COD_ZT}, ${COD_PERFIL})
    `
    return connection.execute(query)
}
const listByCompany = (chave, valor) => {
    let query = `
        SELECT 
            Fun.COD_PESSOA,
            Fun.Nome,
            Fun.COD_ZT,
            Fun.COD_PERFIL,
            Prf.Descricao,
            Emp.Descricao as Empresa,
            Emp.CNPJ,
            Emp.COD_EMPRESA,
            Dep.COD_DEPARTAMENTO,
            Car.NUM_CARTAO
        FROM (((([Funcionarios] Fun
        INNER JOIN [Departamentos] Dep ON Dep.COD_DEPARTAMENTO = Fun.COD_DEPARTAMENTO)
        INNER JOIN Empresas Emp ON Emp.COD_EMPRESA = Dep.COD_EMPRESA)
        LEFT JOIN [Cartoes] Car ON Car.COD_PESSOA = Fun.COD_PESSOA)
        INNER JOIN [PerfisDeAcesso] Prf ON Prf.COD_PERFIL = Fun.COD_PERFIL)
    `

    if (chave) {
        query += `
            WHERE ${chave} = ${valor}
            `
    }
    return connection.query(query)
}
const find = (employeeID) => {
    const query = `
    SELECT * from [Funcionarios]
    WHERE [Funcionarios].COD_PESSOA = ${employeeID}
`
    return connection.query(query)
}
const update = (employeeID, employeeData) => {

    const query = `
    UPDATE [Funcionarios]
    SET ${employeeData}
    WHERE COD_PESSOA = ${employeeID}
    `
    console.log(query);

    return connection.execute(query)
}

export default {
    lastIndex,
    insert,
    listByCompany,
    find,
    update
}