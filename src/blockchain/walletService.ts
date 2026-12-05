import { SuiGraphQLClient } from '@mysten/sui/graphql';
import { isValidSuiAddress, normalizeSuiAddress } from '@mysten/sui/utils';
import type {
  CharacterId,
  OnChainLeaderboardEntry,
  OnChainRunnerPassState,
  OnChainYetiNftObject,
  SuiNetworkId,
} from '../game/types';

export interface SuiNetworkHealth {
  network: SuiNetworkId;
  checkpoint: string | null;
  epoch: string | null;
  referenceGasPrice: string | null;
  graphqlUrl: string;
  reachable: boolean;
}

export interface MovePackageStatus {
  packageId: string;
  network: SuiNetworkId;
  verified: boolean;
  modules: string[];
  hasYetiGameModule: boolean;
  error?: string;
}

export interface OnChainAccountSummary {
  address: string;
  network: SuiNetworkId;
  suiBalanceMist: string;
  suiBalanceFormatted: string;
  runnerPass: OnChainRunnerPassState | null;
  ownedYetiNfts: OnChainYetiNftObject[];
  packageVerified: boolean;
  activePackageId: string | null;
}

export const GRAPHQL_URLS: Record<SuiNetworkId, string> = {
  testnet: 'https://graphql.testnet.sui.io/graphql',
  mainnet: 'https://graphql.mainnet.sui.io/graphql',
};

const EXPLORER_TX_URLS: Record<SuiNetworkId, string> = {
  testnet: 'https://suiscan.xyz/testnet/tx/',
  mainnet: 'https://suiscan.xyz/mainnet/tx/',
};

const EXPLORER_ADDR_URLS: Record<SuiNetworkId, string> = {
  testnet: 'https://suiscan.xyz/testnet/account/',
  mainnet: 'https://suiscan.xyz/mainnet/account/',
};

const EXPLORER_OBJ_URLS: Record<SuiNetworkId, string> = {
  testnet: 'https://suiscan.xyz/testnet/object/',
  mainnet: 'https://suiscan.xyz/mainnet/object/',
};

const CUSTOM_PKG_STORAGE_PREFIX = 'lofi_yeti_move_pkg_v1_';

const ENV_MOVE_PACKAGE_ID = ((import.meta.env.VITE_SUI_PACKAGE_ID as string | undefined) || '').trim();

const clientCache: Partial<Record<SuiNetworkId, SuiGraphQLClient>> = {};

export function getSuiGraphQLClient(network: SuiNetworkId): SuiGraphQLClient {
  let existing = clientCache[network];
  if (!existing) {
    existing = new SuiGraphQLClient({
      url: GRAPHQL_URLS[network],
      network,
    });
    clientCache[network] = existing;
  }
  return existing;
}

export function getSuiChainId(network: SuiNetworkId): `sui:${SuiNetworkId}` {
  return `sui:${network}`;
}

export function isSuiAddress(value: string): boolean {
  const clean = value.trim();
  if (!clean.startsWith('0x')) return false;
  return isValidSuiAddress(clean);
}

export function normalizeSuiIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('@') && trimmed.length > 1) {
    return `${trimmed.slice(1).toLowerCase()}.sui`;
  }
  if (/^0x[0-9a-f]+$/i.test(trimmed)) {
    try {
      return normalizeSuiAddress(trimmed);
    } catch {
      return trimmed.toLowerCase();
    }
  }
  return trimmed.toLowerCase();
}

export function isSuiNsName(value: string): boolean {
  const v = value.trim().toLowerCase();
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.sui$/.test(v);
}

export function isValidSuiIdentifier(raw: string): boolean {
  const norm = normalizeSuiIdentifier(raw);
  return isSuiAddress(norm) || isSuiNsName(norm);
}

export function formatSuiIdentifier(identifier: string): string {
  const v = identifier.trim();
  if (!v) return '';
  if (isSuiNsName(v)) return v;
  if (v.length <= 14) return v;
  return `${v.slice(0, 6)}...${v.slice(-4)}`;
}

export function formatMistToSui(mistStr: string): string {
  try {
    const mist = BigInt(mistStr || '0');
    const whole = mist / 1_000_000_000n;
    const frac = (mist % 1_000_000_000n).toString().padStart(9, '0').slice(0, 4);
    return `${whole.toString()}.${frac} SUI`;
  } catch {
    return '0.0000 SUI';
  }
}

export function parseSuiAmountToMist(rawSui: string): bigint | null {
  const cleaned = rawSui.trim();
  if (!/^\d+(?:\.\d{1,9})?$/.test(cleaned)) return null;
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const paddedFrac = fracPart.padEnd(9, '0');
  const mist = BigInt(wholePart) * 1_000_000_000n + BigInt(paddedFrac);
  return mist > 0n ? mist : null;
}

export function getExplorerTxUrl(network: SuiNetworkId, digest: string): string {
  return `${EXPLORER_TX_URLS[network]}${encodeURIComponent(digest)}`;
}

export function getExplorerAddressUrl(network: SuiNetworkId, address: string): string {
  return `${EXPLORER_ADDR_URLS[network]}${encodeURIComponent(address)}`;
}

export function getExplorerObjectUrl(network: SuiNetworkId, objectId: string): string {
  return `${EXPLORER_OBJ_URLS[network]}${encodeURIComponent(objectId)}`;
}

export function getTestnetFaucetUrl(address?: string): string {
  if (address && isSuiAddress(address)) {
    return `https://faucet.sui.io/?address=${encodeURIComponent(address)}`;
  }
  return 'https://faucet.sui.io/';
}

export function getConfiguredMovePackageId(network: SuiNetworkId): string | null {
  try {
    const saved = window.localStorage.getItem(`${CUSTOM_PKG_STORAGE_PREFIX}${network}`)?.trim();
    if (saved && isSuiAddress(saved) && !/^0x0+$/.test(saved)) {
      return normalizeSuiAddress(saved);
    }
  } catch {
    // ignore storage errors
  }

  if (ENV_MOVE_PACKAGE_ID && isSuiAddress(ENV_MOVE_PACKAGE_ID) && !/^0x0+$/.test(ENV_MOVE_PACKAGE_ID)) {
    return normalizeSuiAddress(ENV_MOVE_PACKAGE_ID);
  }
  return null;
}

export function setConfiguredMovePackageId(network: SuiNetworkId, packageId: string | null): void {
  try {
    const key = `${CUSTOM_PKG_STORAGE_PREFIX}${network}`;
    if (!packageId || !packageId.trim()) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, normalizeSuiAddress(packageId.trim()));
  } catch {
    // ignore storage errors
  }
}

export function getMoveCallSnippet(packageId?: string | null, characterId?: CharacterId): string {
  const pkg = packageId ? formatSuiIdentifier(packageId) : 'lofi_yeti_runner';
  if (characterId) {
    return `${pkg}::yeti_game::mint_yeti_nft(b"${characterId}", ..., walrus_blob_id, ctx)`;
  }
  return `${pkg}::yeti_game::claim_run_rewards(pass, amount, ctx)`;
}

/**
 * Fetches live Sui Testnet/Mainnet checkpoint, epoch, and reference gas price via Sui GraphQL.
 */
export async function fetchSuiNetworkHealth(network: SuiNetworkId): Promise<SuiNetworkHealth> {
  const graphqlUrl = GRAPHQL_URLS[network];
  const client = getSuiGraphQLClient(network);
  try {
    const res = await client.query<{
      checkpoint?: { sequenceNumber?: number | string } | null;
      epoch?: { epochId?: number | string; referenceGasPrice?: string } | null;
    }>({
      query: `{
        checkpoint { sequenceNumber }
        epoch { epochId referenceGasPrice }
      }`,
    });

    const seq = res.data?.checkpoint?.sequenceNumber;
    const epochId = res.data?.epoch?.epochId;
    const gasPrice = res.data?.epoch?.referenceGasPrice;

    if (seq !== undefined && seq !== null) {
      return {
        network,
        checkpoint: String(seq),
        epoch: epochId !== undefined && epochId !== null ? String(epochId) : null,
        referenceGasPrice: gasPrice ?? null,
        graphqlUrl,
        reachable: true,
      };
    }
    return {
      network,
      checkpoint: null,
      epoch: null,
      referenceGasPrice: null,
      graphqlUrl,
      reachable: false,
    };
  } catch {
    return {
      network,
      checkpoint: null,
      epoch: null,
      referenceGasPrice: null,
      graphqlUrl,
      reachable: false,
    };
  }
}

/**
 * Resolves a `.sui` SuiNS name to its 0x Sui address via live Sui GraphQL `nameRecord`.
 */
export async function resolveSuiNsAddress(
  network: SuiNetworkId,
  suiName: string,
): Promise<string | null> {
  const client = getSuiGraphQLClient(network);
  try {
    const res = await client.query<{
      nameRecord?: { target?: { address?: string | null } | null } | null;
    }>({
      query: `query ResolveName($name: String!) {
        nameRecord(name: $name) {
          target { address }
        }
      }`,
      variables: { name: suiName.trim().toLowerCase() },
    });
    const addr = res.data?.nameRecord?.target?.address;
    return addr && isSuiAddress(addr) ? normalizeSuiAddress(addr) : null;
  } catch {
    return null;
  }
}

/**
 * Queries real on-chain SUI balance (in MIST) via Sui GraphQL.
 */
export async function fetchSuiBalanceMist(
  network: SuiNetworkId,
  identifier: string,
): Promise<string> {
  const norm = normalizeSuiIdentifier(identifier);
  let targetAddress = isSuiAddress(norm) ? norm : null;
  if (!targetAddress && isSuiNsName(norm)) {
    targetAddress = await resolveSuiNsAddress(network, norm);
  }
  if (!targetAddress) return '0';

  const client = getSuiGraphQLClient(network);
  try {
    const { balance } = await client.getBalance({
      owner: targetAddress,
      coinType: '0x2::sui::SUI',
    });
    return balance.balance ?? '0';
  } catch {
    return '0';
  }
}

/**
 * Verifies live on Sui GraphQL whether a published Move package exists on the target network
 * and exposes the `yeti_game` module.
 */
export async function verifyMovePackageOnChain(
  network: SuiNetworkId,
  rawPackageId: string,
): Promise<MovePackageStatus> {
  const trimmed = rawPackageId.trim();
  if (!isSuiAddress(trimmed) || /^0x0+$/.test(trimmed)) {
    return {
      packageId: trimmed,
      network,
      verified: false,
      modules: [],
      hasYetiGameModule: false,
      error: 'Enter a valid published Sui package address (0x...).',
    };
  }

  const normalized = normalizeSuiAddress(trimmed);
  const client = getSuiGraphQLClient(network);
  try {
    const res = await client.query<{
      package?: {
        address?: string;
        modules?: { nodes?: Array<{ name?: string }> };
      } | null;
    }>({
      query: `query VerifyPkg($addr: SuiAddress!) {
        package(address: $addr) {
          address
          modules {
            nodes {
              name
            }
          }
        }
      }`,
      variables: { addr: normalized },
    });

    const pkg = res.data?.package;
    if (!pkg) {
      return {
        packageId: normalized,
        network,
        verified: false,
        modules: [],
        hasYetiGameModule: false,
        error: `Package not found on Sui ${network}. Make sure you published it to ${network}.`,
      };
    }

    const modules = (pkg.modules?.nodes ?? [])
      .map((n) => n.name)
      .filter((n): n is string => typeof n === 'string');
    const hasYetiGameModule = modules.includes('yeti_game');

    return {
      packageId: normalized,
      network,
      verified: hasYetiGameModule,
      modules,
      hasYetiGameModule,
      error: hasYetiGameModule
        ? undefined
        : `Package exists on Sui ${network}, but does not contain module 'yeti_game' (found: ${modules.join(', ') || 'none'}).`,
    };
  } catch (err) {
    return {
      packageId: normalized,
      network,
      verified: false,
      modules: [],
      hasYetiGameModule: false,
      error: err instanceof Error ? err.message : 'Unable to query package on Sui GraphQL.',
    };
  }
}

/**
 * Fetches live on-chain account summary for a connected Sui wallet address:
 * real SUI balance, owned YetiRunnerPass, and owned YetiCharacterNFT objects.
 */
export async function fetchOnChainAccountSummary(
  network: SuiNetworkId,
  ownerAddress: string,
  verifiedPackageId: string | null,
): Promise<OnChainAccountSummary> {
  const address = normalizeSuiAddress(ownerAddress);
  const client = getSuiGraphQLClient(network);
  const suiBalanceMist = await fetchSuiBalanceMist(network, address);

  let runnerPass: OnChainRunnerPassState | null = null;
  const ownedYetiNfts: OnChainYetiNftObject[] = [];

  if (verifiedPackageId && isSuiAddress(verifiedPackageId)) {
    const pkg = normalizeSuiAddress(verifiedPackageId);
    const passType = `${pkg}::yeti_game::YetiRunnerPass`;
    const nftType = `${pkg}::yeti_game::YetiCharacterNFT`;

    try {
      const [passRes, nftRes] = await Promise.all([
        client.listOwnedObjects({
          owner: address,
          type: passType,
          limit: 5,
          include: { json: true },
        }),
        client.listOwnedObjects({
          owner: address,
          type: nftType,
          limit: 20,
          include: { json: true },
        }),
      ]);

      const firstPass = passRes.objects[0];
      if (firstPass) {
        const fields = (firstPass.json ?? {}) as Record<string, unknown>;
        runnerPass = {
          objectId: firstPass.objectId,
          claimedLofiCoins: Number(fields.claimed_lofi_coins ?? 0) || 0,
          bestScore: Number(fields.best_score ?? 0) || 0,
          bestDistanceM: Number(fields.best_distance_m ?? 0) || 0,
          totalRunsVerified: Number(fields.total_runs_verified ?? 0) || 0,
        };
      }

      for (const obj of nftRes.objects) {
        const fields = (obj.json ?? {}) as Record<string, unknown>;
        ownedYetiNfts.push({
          objectId: obj.objectId,
          characterId: String(fields.character_id ?? ''),
          name: String(fields.name ?? 'Lofi Yeti'),
          tier: String(fields.tier ?? ''),
          walrusMetadataBlobId: String(fields.walrus_metadata_blob_id ?? ''),
        });
      }
    } catch {
      // Keep balance intact if object indexing is temporarily busy
    }
  }

  return {
    address,
    network,
    suiBalanceMist,
    suiBalanceFormatted: formatMistToSui(suiBalanceMist),
    runnerPass,
    ownedYetiNfts,
    packageVerified: Boolean(verifiedPackageId),
    activePackageId: verifiedPackageId,
  };
}

/**
 * Fetches live on-chain HighScoreSubmitted events for a linked lofi_yeti_runner Move package
 * and ranks each player's highest verified score descending.
 */
export async function fetchOnChainLeaderboardEntries(
  network: SuiNetworkId,
  verifiedPackageId: string | null,
): Promise<OnChainLeaderboardEntry[]> {
  if (!verifiedPackageId || !isSuiAddress(verifiedPackageId)) return [];
  const pkg = normalizeSuiAddress(verifiedPackageId);
  const client = getSuiGraphQLClient(network);

  try {
    const res = await client.listEvents({
      filter: {
        eventType: `${pkg}::yeti_game::HighScoreSubmitted`,
      },
      limit: 50,
    });

    const bestByPlayer = new Map<string, OnChainLeaderboardEntry>();
    for (const ev of res.events) {
      const json = (ev.json ?? {}) as Record<string, unknown>;
      const rawPlayer = typeof json.player === 'string' ? json.player : ev.sender;
      if (!rawPlayer || !isSuiAddress(rawPlayer)) continue;
      const player = normalizeSuiAddress(rawPlayer);
      const score = Number(json.score ?? 0) || 0;
      const distanceM = Number(json.distance_m ?? 0) || 0;
      const characterId = String(json.character_id ?? 'og_lofi');
      if (score <= 0) continue;

      const existing = bestByPlayer.get(player);
      if (
        !existing ||
        score > existing.score ||
        (score === existing.score && distanceM > existing.distanceM)
      ) {
        bestByPlayer.set(player, {
          player,
          characterId,
          score,
          distanceM,
          txDigest: ev.transactionDigest,
        });
      }
    }

    return Array.from(bestByPlayer.values())
      .sort((a, b) => (b.score !== a.score ? b.score - a.score : b.distanceM - a.distanceM))
      .slice(0, 10);
  } catch {
    return [];
  }
}
