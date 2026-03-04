# Rivool Finance — Blend Investment POC

POC for investing in the Blend lending protocol on Stellar using a Stellar wallet created via Privy, with USDC bridging between Base (EVM) and Stellar via Allbridge.

---

## ⚠️ Proof of Concept — Not Production Ready

This project was built as a grant deliverable to demonstrate technical feasibility. **Do not expose this backend publicly without completing a full security review**, including at minimum:

- **CSRF protection** — add CSRF tokens or `SameSite` cookie policy to all state-changing endpoints
- **Secret management** — move secrets from `.env` to a proper secrets manager (AWS Secrets Manager, Vault, etc.)
- **Authentication hardening** — enforce token expiry, replay protection, and session invalidation
- **Dependency audit** — run `npm audit` and resolve high/critical CVEs before launch
- **OWASP Top 10 audit** — full review against the OWASP Top 10 checklist

Already implemented: rate limiting (fund-wallet: 5/15min, invest: 30/min), input validation (amounts, addresses, asset whitelist, txHash format), body size limit (100kb), and request authentication on all routes.

---

## Architecture

```
Frontend (React + Vite)                Backend (Express + Node)            Stellar Network
┌──────────────────────┐              ┌──────────────────────────┐       ┌─────────────┐
│ Privy Auth + Wallet  │  prepare tx  │ POST /api/tx/prepare     │       │ Horizon API │
│ signRawHash (Ed25519)│─────────────►│   build + simulate XDR   │◄─────►│ Soroban RPC │
│ MetaMask (Base EVM)  │◄─────────────│   return { txId, hash }  │       └─────────────┘
│                      │  sign + sub  │ POST /api/tx/submit      │
│                      │─────────────►│   attach sig + poll      │       Base (EVM)
│                      │              │ GET  /api/pool-info       │       ┌─────────────┐
│                      │              │ GET  /api/position/:addr  │       │  Allbridge  │
│                      │              │ POST /api/bridge/*        │◄─────►│  Core SDK   │
│                      │              │ POST /api/fund-wallet     │       └─────────────┘
│                      │              │ SQLite (users+investments) │
└──────────────────────┘              └──────────────────────────┘
```

---

## Prerequisites

- Node.js >= 18
- npm >= 9

---

## 1. Configure Privy

1. Go to [https://dashboard.privy.io](https://dashboard.privy.io) and create an account
2. Create a new app
3. From the app dashboard, copy:
   - **App ID** (e.g. `clxxxxxxxxxxxxxxxxx`)
   - **App Secret** (available under Settings > API Keys)
4. Under **Login Methods**, enable `Email` and/or `Google`
5. Under **Embedded Wallets**, ensure **Stellar** support is enabled

---

## 2. Create the funder wallet (Stellar)

The funder wallet sends XLM to new users. On testnet:

```bash
# Install Stellar CLI (if not already installed)
npm install -g @stellar/cli

# Generate a new keypair
stellar keys generate funder --network testnet

# Show the public key
stellar keys address funder

# Show the secret key (starts with S)
stellar keys show funder
```

**Alternative without CLI — via Stellar Laboratory:**

1. Go to [https://laboratory.stellar.org/#account-creator?network=test](https://laboratory.stellar.org/#account-creator?network=test)
2. Click **Generate Keypair** — copy the Public Key and Secret Key
3. Click **Fund account with Friendbot** to receive 10,000 test XLM

Save the **Secret Key** (starts with `S`) — it goes in `FUNDER_STELLAR_SECRET_KEY`.

---

## 3. Get the Blend Pool ID

For the POC you need the contract address of a Blend pool. Options:

- **Use an existing pool** (check [https://docs.blend.capital](https://docs.blend.capital) or the Blend Discord for active pools)
- **Deploy your own pool** using [blend-utils](https://github.com/blend-capital/blend-utils)

The Pool ID is a contract address in the format: `CXXX...` (56 characters).

---

## 4. Configure environment variables

### Backend

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:

```env
PORT=3001
FUNDER_STELLAR_SECRET_KEY=SCZANGBA5YHTNY...    # Funder wallet secret key
FUNDER_XLM_AMOUNT=10                             # XLM amount to send per new user
PRIVY_APP_ID=clxxxxxxxxxxxxxxxxx                  # Privy dashboard App ID
PRIVY_APP_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx  # Privy dashboard App Secret
STELLAR_NETWORK=testnet
STELLAR_HORIZON_URL=https://horizon-testnet.stellar.org
STELLAR_RPC_URL=https://soroban-testnet.stellar.org
BLEND_POOL_ID=CXXX...                            # Blend pool contract address
ALLBRIDGE_API_KEY=                               # Optional
CORS_ORIGINS=                                    # Optional — comma-separated extra origins (e.g. ngrok URLs)
```

### Frontend

```bash
cp frontend/.env.example frontend/.env
```

Edit `frontend/.env`:

```env
VITE_PRIVY_APP_ID=clxxxxxxxxxxxxxxxxx             # Same App ID as backend
VITE_BACKEND_URL=http://localhost:3001
VITE_NETWORK=testnet
VITE_ALLOWED_HOSTS=                              # Optional — comma-separated extra hosts for Vite dev server
```

---

## 5. Install dependencies

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

---

## 6. Run the project

In two separate terminals:

```bash
# Terminal 1 — Backend
cd backend
npm run dev
```

```bash
# Terminal 2 — Frontend
cd frontend
npm run dev
```

- Backend: `http://localhost:3001`
- Frontend: `http://localhost:5173`

---

## 7. Run tests

```bash
cd backend
npm test
```

Expected: **260 tests passing** across 20 test files.

---

## 8. Usage flow

1. Go to `http://localhost:5173`
2. Click **Connect with Privy**
3. Log in (email or Google)
4. The system automatically:
   - Creates a Stellar wallet via Privy
   - Sends XLM from the funder wallet to the new wallet (once)
5. The dashboard shows:
   - Wallet address and balances
   - Blend pool info (TVL, APYs)
   - Forms to deposit, withdraw, borrow, repay, and bridge USDC
6. To bridge USDC from Base to Stellar and invest:
   - Install MetaMask and connect to Base network
   - Go to the "Bridge & Invest" tab
   - Enter the USDC amount and follow the steps: approve ERC-20 → send bridge tx → auto-deposit into Blend
7. To withdraw from Blend and bridge back to Base:
   - Go to "Disinvest & Bridge"
   - The system withdraws from Blend and bridges USDC back to your Base wallet via Allbridge

---

## 9. Debugging

### Check funder wallet balance

```bash
curl "https://horizon.stellar.org/accounts/GXXX..." | jq '.balances'
```

(Replace `GXXX...` with the funder public key)

### Inspect the database

```bash
sqlite3 backend/data/blend.db "SELECT * FROM users;"
sqlite3 backend/data/blend.db "SELECT * FROM investments ORDER BY created_at DESC LIMIT 20;"
```

### Backend health check

```bash
curl http://localhost:3001/api/health
# Expected: {"status":"ok"}
```

### View transactions in explorer

After funding, look up the address on [Stellar Expert](https://stellar.expert/explorer/public).

---

## Project structure

```
blend-bridge-app/
├── backend/
│   ├── src/
│   │   ├── index.ts              # Express app, rate limiters, route registration
│   │   ├── config/
│   │   │   ├── env.ts            # Fail-fast env validation
│   │   │   ├── networks.ts       # Network presets (mainnet/testnet)
│   │   │   ├── assets.ts         # Asset registry (contract IDs, codes, issuers)
│   │   │   └── bridge.ts         # Bridge constants
│   │   ├── middleware/auth.ts    # Privy JWT verification
│   │   ├── routes/
│   │   │   ├── fund.ts           # POST /api/fund-wallet, GET balances
│   │   │   ├── pool.ts           # GET /api/pool-info (60s cache)
│   │   │   ├── position.ts       # GET /api/position/:address
│   │   │   ├── invest.ts         # POST /api/invest/{deposit,withdraw,borrow,repay}
│   │   │   ├── transaction.ts    # POST /api/tx/prepare, /submit, /ensure-trustline
│   │   │   └── bridge.ts         # GET/POST /api/bridge/*
│   │   ├── services/
│   │   │   ├── database.ts       # SQLite WAL (users, investments tables)
│   │   │   ├── stellar.ts        # Horizon: funding queue, dynamic fees, trustlines
│   │   │   ├── blend.ts          # Blend SDK pool data + positions (30s cache)
│   │   │   ├── transaction.ts    # Soroban tx builder, in-memory store (5min TTL), submitter
│   │   │   └── bridge.ts         # Allbridge SDK integration (lazy init)
│   │   └── __tests__/            # Unit tests (vitest, 260 tests)
│   ├── data/                     # SQLite DB (gitignored)
│   └── .env
├── frontend/
│   ├── src/
│   │   ├── main.tsx              # Entry point + Buffer polyfill
│   │   ├── App.tsx               # Auth gate: Login vs WalletProvider → Dashboard
│   │   ├── contexts/
│   │   │   ├── WalletContext.tsx  # Stellar address, signRawHash, refreshKey
│   │   │   └── BlendDataContext.tsx # Shared pool + position data (single fetch)
│   │   ├── providers/
│   │   │   └── PrivyProvider.tsx
│   │   ├── components/
│   │   │   ├── Dashboard.tsx     # Layout, tab navigation
│   │   │   ├── ErrorBoundary.tsx # React error boundary with retry
│   │   │   ├── WalletInfo.tsx    # Address + balances
│   │   │   ├── PoolInfo.tsx      # Blend pool reserves + APYs
│   │   │   ├── PositionInfo.tsx  # Supplied/borrowed KPIs + positions
│   │   │   ├── InvestForm.tsx    # Deposit to Blend
│   │   │   ├── WithdrawForm.tsx  # Withdraw from Blend
│   │   │   ├── BorrowForm.tsx    # Borrow from Blend
│   │   │   ├── RepayForm.tsx     # Repay loan
│   │   │   └── BridgeCard.tsx    # Base↔Stellar USDC bridge (MetaMask)
│   │   ├── hooks/
│   │   │   ├── useTransaction.ts # Unified Blend ops: prepare → sign → submit
│   │   │   ├── useBridge.ts      # Multi-step bridge state machine (18 steps)
│   │   │   ├── useBlendPool.ts   # Fetches pool reserves
│   │   │   ├── useUserPosition.ts# Fetches user position
│   │   │   ├── useStellarWallet.ts
│   │   │   ├── useFundWallet.ts
│   │   │   └── useMetaMask.ts    # MetaMask + viem
│   │   ├── config/               # networks.ts, bridge.ts (Base chain config)
│   │   ├── services/api.ts       # HTTP client for all backend endpoints
│   │   └── utils/assets.ts       # Contract ID → symbol/name mapping
│   └── .env
└── .gitignore
```

---

## Technical notes

- **Privy Stellar as Tier 2**: creates a keypair and signs raw Ed25519 hashes via `signRawHash`, but does not expose `signTransaction`. All transaction building happens on the backend; the frontend only signs hashes and returns `DecoratedSignature`.
- **Blend SDK v3.2.2**: use `PoolV2` and `PoolContractV2`. `submit()` returns base64-encoded XDR operation, not a full transaction.
- **Funder queue**: wallet funding calls are serialized via a promise chain to prevent sequence number races when multiple users register simultaneously.
- **Dynamic classic fees**: trustline and funding transactions use `feeStats().p90` from Horizon (falls back to `BASE_FEE` if unavailable).
- **Soroban sequence numbers**: always use `horizon.loadAccount()` (not `sorobanRpc.getAccount()`) for sequence numbers. Soroban RPC can return stale values after recent on-chain activity (e.g. bridge delivery).
- **In-memory transaction stores**: `transaction.ts` and `bridge.ts` maintain `Map<txId, { xdr, ... }>` with 5-minute TTL. These do not survive restarts; users simply repeat the operation if the server restarts mid-signing.
- **Allbridge `WITH_STABLECOIN` fee model**: the `amount` passed to `rawTxBuilder.send()` already includes the gas fee — the SDK deducts it internally. Do not subtract the fee before passing to the SDK (causes double deduction).
- **BlendDataContext**: pool info and user position are fetched once per page load and shared across all components, avoiding redundant API calls.
- **SQLite** with WAL mode. Composite unique index `(privy_user_id, network)` for multi-network support.
- **60s cache** on pool info, **30s cache** on user positions to avoid overloading the Soroban RPC.
