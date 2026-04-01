import { Router, type IRouter } from "express";
import healthRouter from "./health";
import signalsRouter from "./signals";
import statsRouter from "./stats";
import settingsRouter from "./settings";
import macroRouter from "./macro";

const router: IRouter = Router();

router.use(healthRouter);
router.use(signalsRouter);
router.use(statsRouter);
router.use(settingsRouter);
router.use(macroRouter);

export default router;
