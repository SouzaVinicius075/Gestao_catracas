import { connection } from "../../config/turnstileDatabase.js";

const listByDepartament = (idDepartament) => {
    let query = `
        SELECT * FROM Cartoes Car
        INNER JOIN Funcionarios Fun ON Fun.COD_PESSOA = Car.COD_PESSOA
        WHERE COD_DEPARTAMENTO = ${idDepartament}
    `
    return connection.query(query)
}
const getOwner = (cardNumber) => {
    let query = `
        SELECT 
            Car.NUM_CARTAO,
            Car.DarBaixa,
            Fun.COD_PESSOA,
            Fun.Nome,
            Emp.Descricao AS Empresa
        FROM (([Cartoes] Car
        INNER JOIN [Funcionarios] Fun ON Fun.COD_PESSOA = Car.COD_PESSOA)
        INNER JOIN [Departamentos] Dep ON DEP.COD_DEPARTAMENTO = Fun.COD_DEPARTAMENTO)
        INNER JOIN [Empresas] Emp ON Emp.COD_EMPRESA = DEP.COD_EMPRESA
        Where Car.NUM_CARTAO = "${cardNumber}"
    `
    console.log(query);

    return connection.query(query)
}

const insert = (NUM_CARTAO, COD_PESSOA, CodigoDeBarras) => {
    const query = `
        INSERT INTO Cartoes(NUM_CARTAO, COD_PESSOA, CodigoDeBarras) VALUES ("${NUM_CARTAO}",${COD_PESSOA},"${CodigoDeBarras}")
    `

    return connection.execute(query)
}
const update = async (queryObject) => {
    const objectKeys = Object.keys(queryObject)
    objectKeys.map((arr) => {
        let query = `
        
        UPDATE FROM Cartoes SET ${arr} = ${objectValue[arr]}  
        `
        connection.execute(query)
    })
    return
}
const disableEmployee = (employeeID) => {
    let query = `
        DELETE FROM Cartoes
        WHERE COD_PESSOA = ${employeeID}
    `
    return connection.execute(query)
}
const disableCompany = (arrayEmployees) => {
    let query = `
        DELETE from Cartoes
        Where COD_PESSOA in (${arrayEmployees})       
    `
    return connection.execute(query)
}
const unLink = (NUM_CARTAO) => {
    let query = `
        UPDATE FROM Cartoes SET COD_PESSOA = NULL, DarBaixa = true
    `
}

export default {
    listByDepartament,
    getOwner,
    disableCompany,
    disableEmployee,
    insert,
    update
}