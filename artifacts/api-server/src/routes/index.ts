import { Router, type IRouter } from "express";
import healthRouter from "./health";
import courseboundRouter from "./coursebound";
import instructorRouter from "./instructor";
import teachingRouter from "./teaching";
import authRouter from "./auth";
import classroomRouter from "./classroom";
import classUpdateRouter from "./class-update";
import sharedChatsRouter from "./shared-chats";
import tutorRouter from "./tutor";
import handoutRouter from './handout';
import courseFilesRouter from "./course-files";
import { requireInstructor } from "../lib/classroom-access";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(classUpdateRouter);
router.use(sharedChatsRouter);
router.use(tutorRouter);
router.use(classroomRouter);
router.use(courseFilesRouter);
router.use("/insights", requireInstructor);
router.use(courseboundRouter);
router.use("/instructor", requireInstructor);
router.use(instructorRouter);
router.use(["/recitation", "/quiz"], requireInstructor);
router.use(teachingRouter);

router.use(handoutRouter);
export default router;
