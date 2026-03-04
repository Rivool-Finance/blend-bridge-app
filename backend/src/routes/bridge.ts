import { Router, Request, Response } from 'express';
import {
  getBridgeQuote,
  checkAllowance,
  buildApproveTransaction,
  buildEvmSendTransaction,
  prepareStellarBridgeTransaction,
  submitStellarBridgeTransaction,
  getBridgeTransferStatus,
  BridgeUnavailableError,
} from '../services/bridge.js';

const router = Router();

function handleBridgeError(res: Response, error: unknown) {
  if (error instanceof BridgeUnavailableError) {
    res.status(503).json({ error: 'Bridge not available on testnet' });
    return;
  }
  const message = error instanceof Error ? error.message : 'Bridge operation failed';
  console.error('[Bridge Route]', message);
  res.status(500).json({ error: message });
}

// Get bridge quote
router.get('/quote', async (req: Request, res: Response) => {
  try {
    const { amount, direction } = req.query;
    if (!amount || !direction) {
      res.status(400).json({ error: 'Missing required params: amount, direction' });
      return;
    }
    const dir = direction as 'base-to-stellar' | 'stellar-to-base';
    if (dir !== 'base-to-stellar' && dir !== 'stellar-to-base') {
      res.status(400).json({ error: 'direction must be base-to-stellar or stellar-to-base' });
      return;
    }
    const quote = await getBridgeQuote(amount as string, dir);
    res.json(quote);
  } catch (error) {
    handleBridgeError(res, error);
  }
});

// Build EVM approve transaction
router.post('/approve', async (req: Request, res: Response) => {
  try {
    const { ownerAddress, amount } = req.body;
    if (!ownerAddress || !amount) {
      res.status(400).json({ error: 'Missing required fields: ownerAddress, amount' });
      return;
    }

    const isAllowed = await checkAllowance(ownerAddress, amount);
    if (isAllowed) {
      res.json({ approved: true, tx: null });
      return;
    }

    const tx = await buildApproveTransaction(ownerAddress, amount);
    res.json({ approved: false, tx });
  } catch (error) {
    handleBridgeError(res, error);
  }
});

// Build bridge send transaction
router.post('/send', async (req: Request, res: Response) => {
  try {
    const { amount, stellarAddress, evmAddress, direction } = req.body;
    if (!amount || !stellarAddress || !evmAddress || !direction) {
      res.status(400).json({ error: 'Missing required fields: amount, stellarAddress, evmAddress, direction' });
      return;
    }

    if (direction === 'base-to-stellar') {
      // EVM → Stellar: return calldata for MetaMask
      const tx = await buildEvmSendTransaction(amount, evmAddress, stellarAddress);
      res.json({ type: 'evm', tx });
    } else if (direction === 'stellar-to-base') {
      // Stellar → EVM: return txId + hash for Privy signRawHash
      const result = await prepareStellarBridgeTransaction(stellarAddress, amount, evmAddress);
      res.json({ type: 'stellar', ...result });
    } else {
      res.status(400).json({ error: 'direction must be base-to-stellar or stellar-to-base' });
    }
  } catch (error) {
    handleBridgeError(res, error);
  }
});

// Submit signed Stellar bridge transaction
router.post('/submit-stellar', async (req: Request, res: Response) => {
  try {
    const { txId, signature, stellarAddress } = req.body;
    if (!txId || !signature || !stellarAddress) {
      res.status(400).json({ error: 'Missing required fields: txId, signature, stellarAddress' });
      return;
    }
    const result = await submitStellarBridgeTransaction(txId, signature, stellarAddress);
    res.json(result);
  } catch (error) {
    handleBridgeError(res, error);
  }
});

// Check bridge transfer status
router.get('/status/:chainSymbol/:txHash', async (req: Request, res: Response) => {
  try {
    const chainSymbol = req.params.chainSymbol as string;
    const txHash = req.params.txHash as string;

    const VALID_CHAIN_SYMBOLS = ['BAS', 'SRB'];
    if (!VALID_CHAIN_SYMBOLS.includes(chainSymbol)) {
      res.status(400).json({ error: 'Invalid chain symbol' });
      return;
    }
    const status = await getBridgeTransferStatus(chainSymbol, txHash);
    res.json(status);
  } catch (error) {
    // Transfer status is often unavailable while in progress — return pending instead of 500
    if (error instanceof BridgeUnavailableError) {
      res.status(503).json({ error: 'Bridge not available on testnet' });
      return;
    }
    res.json({ send: null, receive: null, status: 'pending' });
  }
});

export default router;
