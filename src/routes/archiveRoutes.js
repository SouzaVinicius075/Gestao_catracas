import { Router } from "express";
import archiveControllers from "../controllers/archiveControllers.js";

const routes = Router()
routes.get('/', archiveControllers.list)

export default routes