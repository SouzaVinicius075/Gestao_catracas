import cardControllers from '../../controllers/turnstile/cardControllers.js'
import { Router } from 'express'

const routes = Router()
routes.get('/', cardControllers.list)
    .get('/:IDCard', cardControllers.getOwner)
    .post('/', cardControllers.insert)
    .put('/', cardControllers.update)
    .post('/disable', cardControllers.disableCompany)
    .post('/disable/:COD_PESSOA', cardControllers.disableEmployee)

export default routes