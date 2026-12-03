import { Router } from "express";
import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';
import tokenMiddleware from "../middlewares/tokenMiddleware.js";
import serviceRoutes from './serviceRoutes.js'
import couponRoutes from './couponRoutes.js'
import companyRoutes from './companyRoutes.js'
import accessRoutes from './turnstile/accessRoutes.js'
import branchRoutes from './branchRoutes.js'
import turnstileCompanyRoutes from './turnstile/companyRoutes.js'
import turnstileEmployeeRoutes from './turnstile/employeeRoutes.js'
import archiveRoutes from './archiveRoutes.js'
import turnstileProfileRoutes from './turnstile/profileRoutes.js'
import turnstileCardRoutes from './turnstile/cardRoutes.js'
const routes = Router()

routes.use('/', authRoutes)
    // .use(tokenMiddleware.validate)
    .use('/users', userRoutes)
    .use('/service', serviceRoutes)
    .use('/coupon', couponRoutes)
    .use('/company', companyRoutes)
    //turnstile
    .use('/turnstile/access', accessRoutes)
    .use('/branch', branchRoutes)
    .use('/turnstile/company', turnstileCompanyRoutes)
    .use('/archive', archiveRoutes)
    .use('/turnstile/employee', turnstileEmployeeRoutes)
    .use('/turnstile/profiles', turnstileProfileRoutes)
    .use('/turnstile/cards', turnstileCardRoutes)
//.use('/')

export default routes