import { connection } from "../../config/turnstileDatabase.js";

const insert = () => {
    const query = `
    INSERT INTO [Pessoas](Identificador_Facial) VALUES (null)
    `
    return connection.execute(query)
}
const lastIndex = () => {
    const query = `
    SELECT TOP 1 * from Pessoas Pes
    ORDER BY Pes.COD_PESSOA desc
    `
    return connection.query(query)
}

export default {
    insert,
    lastIndex
}