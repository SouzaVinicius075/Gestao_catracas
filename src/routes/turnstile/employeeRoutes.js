import { Router } from "express";
import employeeControllers from "../../controllers/turnstile/employeeControllers.js";

const routes = Router()

routes.post('/', employeeControllers.insert)
    .get('/', employeeControllers.listByCompanies)
    .put('/:employeeID', employeeControllers.update)

export default routes