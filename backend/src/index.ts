import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config/env.js';
import { authMiddleware } from './middleware/auth.js';
import fundRouter from './routes/fund.js';
import poolRouter from './routes/pool.js';
import positionRouter from './routes/position.js';
import investRouter from './routes/invest.js';
import transactionRouter from './routes/transaction.js';
import bridgeRouter from './routes/bridge.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const dataDir = path.resolve(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const app = express();
app.set('trust proxy', 1); // Trust first proxy (ngrok / nginx / load balancer)

const defaultOrigins = ['http://localhost:5173', 'http://localhost:3000'];
const extraOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
  : [];

app.use(cors({
  origin: [...defaultOrigins, ...extraOrigins],
  credentials: true,
}));
app.use(express.json({ limit: '100kb' }));

// Rate limit wallet funding: max 5 requests per 15 minutes per IP.
// The isUserFunded DB check prevents re-funding, but this guards against
// burst requests from accounts not yet in the DB.
const fundRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many funding requests, please try again later' },
});

// Rate limit invest operations: max 30 requests per minute per IP.
const investRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Rate limit only the POST (actual funding), not the GET /balances endpoint
app.use('/api/fund-wallet', (req, res, next) => {
  if (req.method === 'POST') return fundRateLimit(req, res, next);
  return next();
}, authMiddleware, fundRouter);
app.use('/api/pool-info', authMiddleware, poolRouter);
app.use('/api/position', authMiddleware, positionRouter);
app.use('/api/invest', investRateLimit, authMiddleware, investRouter);
app.use('/api/tx', authMiddleware, transactionRouter);
app.use('/api/bridge', authMiddleware, bridgeRouter);

app.listen(config.port, () => {
  console.log(`Backend running on http://localhost:${config.port}`);
});
