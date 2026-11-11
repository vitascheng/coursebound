import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import cookieParser from "cookie-parser";
import { authMiddleware } from "./middlewares/authMiddleware";
import { requestOrigin } from "./lib/request-origin";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.set("trust proxy", 1);
app.use(cors((req, callback) => {
  const origin = req.headers.origin;
  let allowed = !origin;
  try { allowed ||= origin === requestOrigin(req as express.Request); } catch { allowed = false; }
  callback(null, { credentials: true, origin: allowed });
}));
app.use(cookieParser());
app.use(express.json({ limit: "96kb" }));
app.use(express.urlencoded({ extended: true }));
app.use(authMiddleware);

app.use("/api", router);
app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  req.log.error({ errorType: err instanceof Error ? err.name : "Unknown" }, "Request failed");
  res.status(503).json({ error: "The online service is temporarily unavailable. Please retry. Shared discussion has no offline substitute." });
});

export default app;
