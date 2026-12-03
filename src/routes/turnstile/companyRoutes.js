import companyControllers from "../../controllers/turnstile/companyControllers.js";
import { Router } from "express";

const routes = Router()

routes.get('/', companyControllers.list)
    .post('/', companyControllers.insert)
// .post('/disable', companyControllers.)

export default routes