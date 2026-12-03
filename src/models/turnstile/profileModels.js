import { connection } from "../../config/turnstileDatabase.js";

const list = () => {
    const query = `
        SELECT * from [PerfisDeAcesso]
    `
    return connection.query(query)
}
// const insert = () =>{
//     const query = `

//     `
// }
export default {
    list
}