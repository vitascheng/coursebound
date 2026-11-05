import { Router, type IRouter } from "express";
import healthRouter from "./health";
import courseboundRouter from "./coursebound";

const router: IRouter = Router();

router.use(healthRouter);
router.use(courseboundRouter);

export default router;
