import { Router } from "express";
import profileControllers from "../../controllers/turnstile/profileControllers.js";
const routes = Router()

routes.get('/', profileControllers.list)

export default routes