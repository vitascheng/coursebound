import { Router, type IRouter } from "express";
import healthRouter from "./health";
import courseboundRouter from "./coursebound";
import instructorRouter from "./instructor";

const router: IRouter = Router();

router.use(healthRouter);
router.use(courseboundRouter);
router.use(instructorRouter);

export default router;
