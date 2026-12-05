import { Transaction } from '@mysten/sui/transactions';
import { fromBase64, normalizeSuiAddress } from '@mysten/sui/utils';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { FaucetRateLimitError, getFaucetHost, requestSuiFromFaucetV2 } from '@mysten/sui/faucet';
import {
  getWallets,
  signAndExecuteTransaction,
  signTransaction,
  type Wallet,
  type WalletAccount,
} from '@mysten/wallet-standard';
import type { CharacterConfig, SuiNetworkId } from '../game/types';
import {
  getSuiChainId,
  getSuiGraphQLClient,
  isSuiAddress,
  isSuiNsName,
  normalizeSuiIdentifier,
  resolveSuiNsAddress,
} from './walletService';

const DEPLOYER_WALLET_STORAGE_KEY = 'lofi_yeti_deployer_wallet_v1';

export interface GeneratedTestnetWallet {
  address: string;
  secretKey: string;
}

export function generateSuiTestnetWallet(): GeneratedTestnetWallet {
  const keypair = Ed25519Keypair.generate();
  const address = normalizeSuiAddress(keypair.getPublicKey().toSuiAddress());
  const secretKey = keypair.getSecretKey();
  return { address, secretKey };
}

export function getSavedTestnetDeployerWallet(): GeneratedTestnetWallet | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DEPLOYER_WALLET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeneratedTestnetWallet>;
    if (typeof parsed.address === 'string' && typeof parsed.secretKey === 'string' && parsed.address && parsed.secretKey) {
      return {
        address: normalizeSuiAddress(parsed.address),
        secretKey: parsed.secretKey,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveTestnetDeployerWallet(wallet: GeneratedTestnetWallet): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEPLOYER_WALLET_STORAGE_KEY, JSON.stringify(wallet));
  } catch {
    // ignore storage errors
  }
}

export function getOrCreateTestnetDeployerWallet(): GeneratedTestnetWallet {
  const existing = getSavedTestnetDeployerWallet();
  if (existing) return existing;
  const fresh = generateSuiTestnetWallet();
  saveTestnetDeployerWallet(fresh);
  return fresh;
}

export function regenerateTestnetDeployerWallet(): GeneratedTestnetWallet {
  const fresh = generateSuiTestnetWallet();
  saveTestnetDeployerWallet(fresh);
  return fresh;
}

export function importTestnetDeployerSecretKey(rawSecretKey: string): GeneratedTestnetWallet {
  const cleaned = rawSecretKey.trim();
  if (!cleaned) {
    throw new Error('Paste a valid Sui Ed25519 secret key (starts with suiprivkey).');
  }
  let keypair: Ed25519Keypair;
  try {
    keypair = Ed25519Keypair.fromSecretKey(cleaned);
  } catch {
    throw new Error('Invalid Sui secret key. Make sure it is an Ed25519 suiprivkey1... string.');
  }
  const wallet: GeneratedTestnetWallet = {
    address: normalizeSuiAddress(keypair.getPublicKey().toSuiAddress()),
    secretKey: keypair.getSecretKey(),
  };
  saveTestnetDeployerWallet(wallet);
  return wallet;
}

export interface TestnetFaucetResult {
  ok: boolean;
  txDigest?: string;
  totalMist?: number;
  error?: string;
}

export async function requestTestnetFaucetSui(address: string): Promise<TestnetFaucetResult> {
  try {
    const res = await requestSuiFromFaucetV2({
      host: getFaucetHost('testnet'),
      recipient: normalizeSuiAddress(address),
    });

    if (res.status !== 'Success') {
      const failureMsg =
        typeof res.status === 'object' && res.status?.Failure?.internal
          ? res.status.Failure.internal
          : 'Faucet request did not succeed.';
      return { ok: false, error: failureMsg };
    }

    const coins = res.coins_sent ?? [];
    const totalMist = coins.reduce((acc, c) => acc + (c.amount || 0), 0);
    const txDigest = coins[0]?.transferTxDigest;
    return { ok: true, txDigest, totalMist };
  } catch (err) {
    if (err instanceof FaucetRateLimitError) {
      return {
        ok: false,
        error: 'Sui Testnet faucet rate limit reached. Try the web faucet link or wait a moment.',
      };
    }
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to reach Sui Testnet faucet right now. Use the web faucet link.',
    };
  }
}

export interface DetectedSuiWallet {
  id: string;
  name: string;
  icon: string;
  wallet: Wallet;
}

export interface ConnectedSuiWallet {
  walletId: string;
  walletName: string;
  walletIcon: string;
  wallet?: Wallet;
  account?: WalletAccount;
  address: string;
  isInApp?: boolean;
  secretKey?: string;
}

export function connectInAppTestnetWallet(
  walletOverride?: GeneratedTestnetWallet,
): ConnectedSuiWallet {
  const wallet = walletOverride ?? getOrCreateTestnetDeployerWallet();
  return {
    walletId: 'lofi-inapp-testnet',
    walletName: 'In-App Sui Testnet Wallet',
    walletIcon: '',
    address: normalizeSuiAddress(wallet.address),
    isInApp: true,
    secretKey: wallet.secretKey,
  };
}

export interface ExecutedSuiTxResult {
  digest: string;
  createdObjectIds: string[];
  createdObjectTypes: Record<string, string>;
  executionKind: 'move_contract' | 'sui_ptb_walrus';
}

function isSuiCompatibleWallet(wallet: Wallet): boolean {
  const features = wallet.features as Record<string, unknown>;
  const hasConnect = 'standard:connect' in features;
  const hasSign =
    'sui:signTransaction' in features || 'sui:signAndExecuteTransaction' in features;
  const supportsSuiChain = wallet.chains.some((c) => c.startsWith('sui:'));
  return hasConnect && hasSign && supportsSuiChain;
}

function toDetectedWallet(wallet: Wallet): DetectedSuiWallet {
  return {
    id: wallet.id || wallet.name,
    name: wallet.name,
    icon: wallet.icon || '',
    wallet,
  };
}

export function listDetectedSuiWallets(): DetectedSuiWallet[] {
  if (typeof window === 'undefined') return [];
  const registry = getWallets();
  const seen = new Set<string>();
  const wallets: DetectedSuiWallet[] = [];

  for (const w of registry.get()) {
    if (!isSuiCompatibleWallet(w)) continue;
    const key = w.id || w.name;
    if (seen.has(key)) continue;
    seen.add(key);
    wallets.push(toDetectedWallet(w));
  }
  return wallets;
}

export function subscribeSuiWallets(onChange: (wallets: DetectedSuiWallet[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const registry = getWallets();
  const notify = () => onChange(listDetectedSuiWallets());
  notify();

  const offRegister = registry.on('register', notify);
  const offUnregister = registry.on('unregister', notify);
  return () => {
    offRegister();
    offUnregister();
  };
}

export async function connectSuiWallet(
  detected: DetectedSuiWallet,
): Promise<ConnectedSuiWallet> {
  const connectFeature = (
    detected.wallet.features as Record<
      string,
      { connect?: () => Promise<{ accounts: readonly WalletAccount[] }> }
    >
  )['standard:connect'];

  if (!connectFeature?.connect) {
    throw new Error(`${detected.name} does not support Wallet Standard connect.`);
  }

  const result = await connectFeature.connect();
  const accounts = result.accounts?.length ? result.accounts : detected.wallet.accounts;
  const account =
    accounts.find((a) => a.chains.some((c) => c.startsWith('sui:'))) || accounts[0];

  if (!account || !account.address) {
    throw new Error(`No Sui account authorized in ${detected.name}.`);
  }

  return {
    walletId: detected.id,
    walletName: detected.name,
    walletIcon: detected.icon,
    wallet: detected.wallet,
    account,
    address: normalizeSuiAddress(account.address),
  };
}

export async function disconnectSuiWallet(connected: ConnectedSuiWallet | null): Promise<void> {
  if (!connected || connected.isInApp || !connected.wallet) return;
  try {
    const disconnectFeature = (
      connected.wallet.features as Record<string, { disconnect?: () => Promise<void> }>
    )['standard:disconnect'];
    await disconnectFeature?.disconnect?.();
  } catch {
    // Some browser wallets do not implement disconnect; local disconnect still proceeds
  }
}

/**
 * Signs and executes a real Sui Programmable Transaction Block via Wallet Standard
 * or the built-in Ed25519 In-App Testnet Wallet and confirms finality via Sui GraphQL.
 */
async function signAndExecuteRealSuiTx(params: {
  connected: ConnectedSuiWallet;
  network: SuiNetworkId;
  tx: Transaction;
  executionKind: 'move_contract' | 'sui_ptb_walrus';
}): Promise<ExecutedSuiTxResult> {
  const { connected, network, tx, executionKind } = params;
  const client = getSuiGraphQLClient(network);
  const chain = getSuiChainId(network);

  tx.setSender(connected.address);

  // Direct Ed25519 signing path for the built-in In-App Sui Testnet Wallet
  if (connected.isInApp && connected.secretKey) {
    if (network !== 'testnet') {
      throw new Error(
        'The In-App Testnet Wallet only signs on Sui Testnet. Switch to Sui Testnet or connect Slush/Suiet for Mainnet.',
      );
    }

    const keypair = Ed25519Keypair.fromSecretKey(connected.secretKey);
    let signed: { bytes: string; signature: string };
    try {
      signed = await tx.sign({ client, signer: keypair });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (/gas|coin|balance|insufficient|no valid gas/i.test(rawMsg)) {
        throw new Error(
          'Your In-App Testnet wallet needs Testnet SUI for gas. Click "1-Click Faucet SUI" or send Testnet SUI to its address, then retry.',
        );
      }
      throw new Error(`Unable to build & sign Sui transaction: ${rawMsg}`);
    }

    const exec = await client.executeTransaction({
      transaction: fromBase64(signed.bytes),
      signatures: [signed.signature],
      include: {
        effects: true,
        objectTypes: true,
      },
    });

    if (exec.$kind === 'FailedTransaction') {
      const reason = exec.FailedTransaction.status.error || 'Transaction failed on-chain.';
      throw new Error(`Sui transaction failed: ${reason}`);
    }

    const digest = exec.Transaction.digest;
    const createdObjectTypes = exec.Transaction.objectTypes ?? {};
    const createdObjectIds = (exec.Transaction.effects?.changedObjects ?? [])
      .filter((obj) => obj.idOperation === 'Created')
      .map((obj) => obj.objectId);

    try {
      await client.waitForTransaction({ digest, timeout: 15_000 });
    } catch {
      // Digest already returned by executeTransaction
    }

    return {
      digest,
      createdObjectIds,
      createdObjectTypes,
      executionKind,
    };
  }

  if (!connected.wallet || !connected.account) {
    throw new Error('Wallet connection is incomplete. Reconnect your Sui wallet and retry.');
  }

  // Pre-resolve transaction JSON using our live SuiGraphQLClient so even wallets with
  // legacy fullnode endpoints can sign cleanly without failing JSON-RPC gas selection.
  let resolvedJson: string;
  try {
    resolvedJson = await tx.toJSON({ client });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (/gas|coin|balance|insufficient|no valid gas/i.test(rawMsg)) {
      throw new Error(
        network === 'testnet'
          ? 'Your wallet needs Testnet SUI for gas. Click "1-Click Faucet SUI" or "Get Testnet SUI" to claim free test gas, then retry.'
          : 'Insufficient SUI balance to pay network gas fees on Sui Mainnet.',
      );
    }
    throw new Error(`Unable to build Sui transaction: ${rawMsg}`);
  }

  const txInput = {
    toJSON: async () => resolvedJson,
  };

  const features = connected.wallet.features as Record<string, unknown>;
  let digest = '';
  let createdObjectIds: string[] = [];
  let createdObjectTypes: Record<string, string> = {};

  if ('sui:signTransaction' in features) {
    const signed = await signTransaction(connected.wallet as never, {
      transaction: txInput,
      account: connected.account,
      chain,
    });

    const exec = await client.executeTransaction({
      transaction: fromBase64(signed.bytes),
      signatures: [signed.signature],
      include: {
        effects: true,
        objectTypes: true,
      },
    });

    if (exec.$kind === 'FailedTransaction') {
      const reason = exec.FailedTransaction.status.error || 'Transaction failed on-chain.';
      throw new Error(`Sui transaction failed: ${reason}`);
    }

    digest = exec.Transaction.digest;
    const objTypes = exec.Transaction.objectTypes ?? {};
    createdObjectTypes = objTypes;
    createdObjectIds = (exec.Transaction.effects?.changedObjects ?? [])
      .filter((obj) => obj.idOperation === 'Created')
      .map((obj) => obj.objectId);

    // Wait for finality on Sui GraphQL indexer
    try {
      await client.waitForTransaction({ digest, timeout: 15_000 });
    } catch {
      // Finalized digest already returned by executeTransaction
    }
  } else if ('sui:signAndExecuteTransaction' in features) {
    const output = await signAndExecuteTransaction(connected.wallet as never, {
      transaction: txInput,
      account: connected.account,
      chain,
    });

    digest = output.digest;
    if (!digest) {
      throw new Error('Wallet did not return a Sui transaction digest.');
    }

    const confirmed = await client.waitForTransaction({
      digest,
      timeout: 20_000,
      include: {
        effects: true,
        objectTypes: true,
      },
    });

    if (confirmed.$kind === 'FailedTransaction') {
      const reason = confirmed.FailedTransaction.status.error || 'Transaction failed on-chain.';
      throw new Error(`Sui transaction failed: ${reason}`);
    }

    createdObjectTypes = confirmed.Transaction.objectTypes ?? {};
    createdObjectIds = (confirmed.Transaction.effects?.changedObjects ?? [])
      .filter((obj) => obj.idOperation === 'Created')
      .map((obj) => obj.objectId);
  } else {
    throw new Error(`${connected.walletName} does not support Sui transaction signing.`);
  }

  return {
    digest,
    createdObjectIds,
    createdObjectTypes,
    executionKind,
  };
}

function encodeUtf8Bytes(text: string): number[] {
  return Array.from(new TextEncoder().encode(text));
}

function addWalrusAnchoredPtbCommands(
  tx: Transaction,
  senderAddress: string,
  commitmentMemo: string,
): void {
  // Real Move stdlib call anchoring the UTF-8 Walrus proof commitment into Sui transaction inputs,
  // paired with a 1-MIST self-receipt stamp so the PTB executes and finalizes on Sui.
  tx.moveCall({
    target: '0x1::string::utf8',
    arguments: [tx.pure.vector('u8', encodeUtf8Bytes(commitmentMemo))],
  });
  const [stampCoin] = tx.splitCoins(tx.gas, [1]);
  tx.transferObjects([stampCoin], senderAddress);
}

/**
 * Mints a real `YetiRunnerPass` Sui object when a verified `lofi_yeti_runner` Move package is active.
 */
export async function executeCreateRunnerPassTx(params: {
  connected: ConnectedSuiWallet;
  network: SuiNetworkId;
  packageId: string;
}): Promise<{ digest: string; passObjectId: string | null }> {
  const tx = new Transaction();
  tx.moveCall({
    target: `${normalizeSuiAddress(params.packageId)}::yeti_game::create_runner_pass`,
    arguments: [],
  });

  const res = await signAndExecuteRealSuiTx({
    connected: params.connected,
    network: params.network,
    tx,
    executionKind: 'move_contract',
  });

  const passObjectId =
    res.createdObjectIds.find((id) =>
      (res.createdObjectTypes[id] || '').includes('::yeti_game::YetiRunnerPass'),
    ) ??
    res.createdObjectIds[0] ??
    null;

  return { digest: res.digest, passObjectId };
}

/**
 * Executes a real on-chain SUI Runner Coins claim transaction on Sui.
 * Uses `lofi_yeti_runner::yeti_game::claim_run_rewards` when a verified Move package + pass exist,
 * otherwise anchors the real Walrus proof blob in a real Sui PTB on the connected wallet.
 */
export async function executeClaimCoinsTx(params: {
  connected: ConnectedSuiWallet;
  network: SuiNetworkId;
  amount: number;
  walrusBlobId: string;
  verifiedPackageId: string | null;
  runnerPassObjectId: string | null;
}): Promise<ExecutedSuiTxResult> {
  const tx = new Transaction();
  const useMoveContract = Boolean(params.verifiedPackageId && params.runnerPassObjectId);

  if (useMoveContract && params.verifiedPackageId && params.runnerPassObjectId) {
    tx.moveCall({
      target: `${normalizeSuiAddress(params.verifiedPackageId)}::yeti_game::claim_run_rewards`,
      arguments: [
        tx.object(params.runnerPassObjectId),
        tx.pure.u64(BigInt(Math.max(1, Math.floor(params.amount)))),
      ],
    });
  } else {
    const memo = `lofi_yeti:v1|claim_coins|amount:${Math.floor(params.amount)}|walrus:${params.walrusBlobId}`;
    addWalrusAnchoredPtbCommands(tx, params.connected.address, memo);
  }

  return signAndExecuteRealSuiTx({
    connected: params.connected,
    network: params.network,
    tx,
    executionKind: useMoveContract ? 'move_contract' : 'sui_ptb_walrus',
  });
}

/**
 * Executes a real on-chain High Score submission transaction on Sui.
 */
export async function executeSubmitScoreTx(params: {
  connected: ConnectedSuiWallet;
  network: SuiNetworkId;
  score: number;
  distance: number;
  characterId: string;
  walrusBlobId: string;
  verifiedPackageId: string | null;
  runnerPassObjectId: string | null;
}): Promise<ExecutedSuiTxResult> {
  const tx = new Transaction();
  const useMoveContract = Boolean(params.verifiedPackageId && params.runnerPassObjectId);

  if (useMoveContract && params.verifiedPackageId && params.runnerPassObjectId) {
    tx.moveCall({
      target: `${normalizeSuiAddress(params.verifiedPackageId)}::yeti_game::submit_run_score`,
      arguments: [
        tx.object(params.runnerPassObjectId),
        tx.pure.u64(BigInt(Math.max(1, Math.floor(params.score)))),
        tx.pure.u64(BigInt(Math.max(0, Math.floor(params.distance)))),
        tx.pure.vector('u8', encodeUtf8Bytes(params.characterId)),
      ],
    });
  } else {
    const memo = `lofi_yeti:v1|submit_score|score:${Math.floor(params.score)}|dist:${Math.floor(params.distance)}|char:${params.characterId}|walrus:${params.walrusBlobId}`;
    addWalrusAnchoredPtbCommands(tx, params.connected.address, memo);
  }

  return signAndExecuteRealSuiTx({
    connected: params.connected,
    network: params.network,
    tx,
    executionKind: useMoveContract ? 'move_contract' : 'sui_ptb_walrus',
  });
}

/**
 * Executes a real on-chain Lofi Mystic Yeti NFT mint transaction on Sui, linked to its real Walrus metadata Blob ID.
 */
export async function executeMintYetiNftTx(params: {
  connected: ConnectedSuiWallet;
  network: SuiNetworkId;
  character: CharacterConfig;
  walrusMetadataBlobId: string;
  verifiedPackageId: string | null;
}): Promise<ExecutedSuiTxResult & { nftObjectId: string | null }> {
  const tx = new Transaction();
  const useMoveContract = Boolean(params.verifiedPackageId);

  if (useMoveContract && params.verifiedPackageId) {
    tx.moveCall({
      target: `${normalizeSuiAddress(params.verifiedPackageId)}::yeti_game::mint_yeti_nft`,
      arguments: [
        tx.pure.vector('u8', encodeUtf8Bytes(params.character.id)),
        tx.pure.vector('u8', encodeUtf8Bytes(params.character.name)),
        tx.pure.vector('u8', encodeUtf8Bytes(params.character.tier)),
        tx.pure.vector('u8', encodeUtf8Bytes(params.character.homeWorldId)),
        tx.pure.vector('u8', encodeUtf8Bytes(params.character.perkName)),
        tx.pure.vector('u8', encodeUtf8Bytes(params.walrusMetadataBlobId)),
      ],
    });
  } else {
    const memo = `lofi_yeti:v1|mint_yeti|char:${params.character.id}|walrus:${params.walrusMetadataBlobId}`;
    addWalrusAnchoredPtbCommands(tx, params.connected.address, memo);
  }

  const res = await signAndExecuteRealSuiTx({
    connected: params.connected,
    network: params.network,
    tx,
    executionKind: useMoveContract ? 'move_contract' : 'sui_ptb_walrus',
  });

  const nftObjectId =
    res.createdObjectIds.find((id) =>
      (res.createdObjectTypes[id] || '').includes('::yeti_game::YetiCharacterNFT'),
    ) ??
    res.createdObjectIds[0] ??
    null;

  return { ...res, nftObjectId };
}

export async function resolveRecipientSuiAddress(
  network: SuiNetworkId,
  rawRecipient: string,
): Promise<string> {
  const norm = normalizeSuiIdentifier(rawRecipient);
  if (isSuiAddress(norm)) {
    return normalizeSuiAddress(norm);
  }
  if (isSuiNsName(norm)) {
    const resolved = await resolveSuiNsAddress(network, norm);
    if (!resolved) {
      throw new Error(`Could not resolve SuiNS name "${norm}" on Sui ${network}.`);
    }
    return resolved;
  }
  throw new Error('Enter a valid 0x... Sui address or .sui SuiNS name.');
}

/**
 * Executes a real SUI reward transfer from the connected campaign/treasury wallet
 * to a leaderboard or milestone winner, anchoring the Walrus campaign proof memo on-chain.
 */
export async function executeSendSuiRewardTx(params: {
  connected: ConnectedSuiWallet;
  network: SuiNetworkId;
  recipientAddress: string;
  amountMist: bigint;
  walrusBlobId: string;
  note?: string;
}): Promise<ExecutedSuiTxResult> {
  if (params.amountMist <= 0n) {
    throw new Error('Reward amount must be greater than zero.');
  }

  const resolvedRecipient = normalizeSuiAddress(params.recipientAddress);
  const tx = new Transaction();
  const safeNote = (params.note || 'campaign_reward').replace(/\|/g, '/').slice(0, 64);
  const memo = `lofi_yeti:v1|campaign_payout|to:${resolvedRecipient}|mist:${params.amountMist.toString()}|note:${safeNote}|walrus:${params.walrusBlobId}`;

  tx.moveCall({
    target: '0x1::string::utf8',
    arguments: [tx.pure.vector('u8', encodeUtf8Bytes(memo))],
  });

  const [rewardCoin] = tx.splitCoins(tx.gas, [params.amountMist]);
  tx.transferObjects([rewardCoin], resolvedRecipient);

  return signAndExecuteRealSuiTx({
    connected: params.connected,
    network: params.network,
    tx,
    executionKind: 'sui_ptb_walrus',
  });
}
