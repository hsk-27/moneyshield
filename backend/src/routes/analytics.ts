import { Router } from "express";
import { getDeepSqlAnalytics, getOverviewAnalytics } from "../services/analyticsService";

export const analyticsRouter = Router();

analyticsRouter.get("/overview", async (_req, res, next) => {
  try {
    const data = await getOverviewAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get("/deep", async (_req, res, next) => {
  try {
    const data = await getDeepSqlAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
});
