import { Router, type IRouter } from "express";
import { getMacroSentiment } from "../lib/macroNews";

const router: IRouter = Router();

router.get("/macro", async (_req, res): Promise<void> => {
  try {
    const sentiment = await getMacroSentiment();
    res.json(sentiment);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch macro sentiment" });
  }
});

export default router;
