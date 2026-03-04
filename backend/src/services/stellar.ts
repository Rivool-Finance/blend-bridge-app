import {
  Keypair,
  Horizon,
  TransactionBuilder,
  Operation,
  Asset,
  BASE_FEE,
  Memo,
} from '@stellar/stellar-sdk';
import { config } from '../config/env.js';
import { getNetworkConfig } from '../config/networks.js';

const server = new Horizon.Server(config.stellarHorizonUrl);
const funderKeypair = Keypair.fromSecret(config.funderSecretKey);
const networkPassphrase = getNetworkConfig(config.stellarNetwork).networkPassphrase;

// Fetch p90 fee from Horizon fee stats for reliable inclusion. Falls back to BASE_FEE.
export async function getClassicFee(): Promise<string> {
  try {
    const stats = await server.feeStats();
    return stats.fee_charged.p90;
  } catch {
    return BASE_FEE;
  }
}

// Serializes funding requests to prevent sequence number races when concurrent
// users trigger wallet creation at the same time.
let funderQueue = Promise.resolve<void>(undefined);

async function doFundWallet(destinationAddress: string): Promise<string> {
  const fee = await getClassicFee();
  const funderAccount = await server.loadAccount(funderKeypair.publicKey());

  const builder = new TransactionBuilder(funderAccount, { fee, networkPassphrase })
    .addMemo(Memo.text('rivool'));

  // Try createAccount first; if the account already exists (external funding race),
  // fall back to a payment so we never crash and always deliver the XLM.
  try {
    const tx = builder
      .addOperation(
        Operation.createAccount({
          destination: destinationAddress,
          startingBalance: config.funderXlmAmount.toString(),
        })
      )
      .setTimeout(30)
      .build();
    tx.sign(funderKeypair);
    const result = await server.submitTransaction(tx);
    return result.hash;
  } catch (err: unknown) {
    const body = JSON.stringify(err);
    if (!body.includes('op_already_exists') && !body.includes('ACCOUNT_EXISTS')) throw err;

    // Account was created externally between our decision and submission — send payment.
    const freshFee = await getClassicFee();
    const freshAccount = await server.loadAccount(funderKeypair.publicKey());
    const payTx = new TransactionBuilder(freshAccount, { fee: freshFee, networkPassphrase })
      .addMemo(Memo.text('rivool'))
      .addOperation(
        Operation.payment({
          destination: destinationAddress,
          asset: Asset.native(),
          amount: config.funderXlmAmount.toString(),
        })
      )
      .setTimeout(30)
      .build();
    payTx.sign(funderKeypair);
    const result = await server.submitTransaction(payTx);
    return result.hash;
  }
}

export async function fundWallet(destinationAddress: string): Promise<string> {
  return new Promise((resolve, reject) => {
    funderQueue = funderQueue.then(async () => {
      try { resolve(await doFundWallet(destinationAddress)); }
      catch (err) { reject(err); }
    });
  });
}

export interface WalletBalance {
  asset: string;
  balance: string;
  issuer?: string;
}

export async function getWalletBalances(stellarAddress: string): Promise<WalletBalance[]> {
  try {
    const account = await server.loadAccount(stellarAddress);
    return account.balances.map((b) => {
      if (b.asset_type === 'native') {
        return { asset: 'XLM', balance: b.balance };
      }
      return {
        asset: (b as Horizon.HorizonApi.BalanceLineAsset).asset_code,
        balance: b.balance,
        issuer: (b as Horizon.HorizonApi.BalanceLineAsset).asset_issuer,
      };
    });
  } catch {
    return [];
  }
}

export async function hasTrustline(
  stellarAddress: string,
  assetCode: string,
  assetIssuer: string
): Promise<boolean> {
  try {
    const account = await server.loadAccount(stellarAddress);
    return account.balances.some((b) => {
      if (b.asset_type === 'native') return false;
      const bal = b as Horizon.HorizonApi.BalanceLineAsset;
      return bal.asset_code === assetCode && bal.asset_issuer === assetIssuer;
    });
  } catch {
    return false;
  }
}
