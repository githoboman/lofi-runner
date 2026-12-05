import { getCharacterById, SCENE_NAMES } from '../game/config';
import type { CharacterId, SuiNetworkId, WalrusYetiPin } from '../game/types';

export const WALRUS_TESTNET_AGGREGATOR = 'https://aggregator.walrus-testnet.walrus.space';
export const WALRUSCAN_TESTNET_BLOB_URL = 'https://walruscan.com/testnet/blob/';

const WALRUS_BROWSER_PUBLISHERS = [
  'https://publisher.walrus-testnet.walrus.space',
  'https://publisher.testnet.walrus.atalma.io',
  'https://walrus-testnet-publisher.nodes.guru',
];

const WALRUS_BROWSER_AGGREGATORS = [
  'https://aggregator.walrus-testnet.walrus.space',
  'https://wal-aggregator-testnet.staketab.org',
];

const DEFAULT_WALRUS_EPOCHS = 5;

export function getWalrusAggregatorUrl(blobId: string): string {
  return `${WALRUS_TESTNET_AGGREGATOR}/v1/blobs/${encodeURIComponent(blobId)}`;
}

export function getWalruscanBlobUrl(blobId: string): string {
  return `${WALRUSCAN_TESTNET_BLOB_URL}${encodeURIComponent(blobId)}`;
}

export function shortenBlobId(blobId: string): string {
  const clean = blobId.trim();
  if (clean.length <= 16) return clean;
  return `${clean.slice(0, 8)}...${clean.slice(-6)}`;
}

export interface PinYetiWalrusResponse extends WalrusYetiPin {
  publisherUsed?: string;
}

export interface PinProofWalrusResponse {
  blobId: string;
  suiObjectId?: string;
  url: string;
  epochs: number;
  publisherUsed?: string;
  pinnedAt: number;
  proof: Record<string, unknown>;
}

interface WalrusPublisherJson {
  newlyCreated?: {
    blobObject?: {
      id?: string;
      blobId?: string;
      storage?: { endEpoch?: number };
    };
  };
  alreadyCertified?: {
    blobId?: string;
    endEpoch?: number;
  };
}

function isStaticMissingApiResponse(res: Response): boolean {
  const contentType = res.headers.get('content-type') || '';
  return res.status === 404 || res.status === 405 || !contentType.toLowerCase().includes('application/json');
}

async function uploadBlobDirectToWalrusTestnet(
  payload: ArrayBuffer | Uint8Array | string,
  contentType: string,
  epochs = DEFAULT_WALRUS_EPOCHS,
): Promise<{ blobId: string; suiObjectId?: string; publisherUsed: string }> {
  const errors: string[] = [];

  for (const publisher of WALRUS_BROWSER_PUBLISHERS) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 16_000);
    try {
      const body: BodyInit =
        typeof payload === 'string'
          ? payload
          : payload instanceof Uint8Array
            ? new Blob([payload.slice()], { type: contentType })
            : new Blob([payload], { type: contentType });

      const res = await fetch(`${publisher}/v1/blobs?epochs=${epochs}`, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body,
        signal: controller.signal,
      });

      if (!res.ok) {
        errors.push(`${publisher} -> HTTP ${res.status}`);
        continue;
      }

      const data = (await res.json()) as WalrusPublisherJson;
      if (data.newlyCreated?.blobObject?.blobId) {
        return {
          blobId: data.newlyCreated.blobObject.blobId,
          suiObjectId: data.newlyCreated.blobObject.id,
          publisherUsed: publisher,
        };
      }
      if (data.alreadyCertified?.blobId) {
        return {
          blobId: data.alreadyCertified.blobId,
          publisherUsed: publisher,
        };
      }
      errors.push(`${publisher} -> unexpected response`);
    } catch (err) {
      errors.push(`${publisher} -> ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw new Error(
    `All Walrus Testnet publishers are currently busy or unreachable. (${errors[0] || 'timeout'})`,
  );
}

async function pinYetiDirectFromBrowser(
  characterId: CharacterId,
  ownerHint?: string,
): Promise<PinYetiWalrusResponse> {
  const yeti = getCharacterById(characterId);
  const portraitRes = await fetch(yeti.portraitUrl);
  if (!portraitRes.ok) {
    throw new Error(`Unable to load ${yeti.name} portrait asset (${portraitRes.status}).`);
  }
  const portraitBytes = await portraitRes.arrayBuffer();

  const portraitUpload = await uploadBlobDirectToWalrusTestnet(
    portraitBytes,
    'image/png',
    DEFAULT_WALRUS_EPOCHS,
  );

  const portraitUrl = getWalrusAggregatorUrl(portraitUpload.blobId);
  const pinnedAt = Date.now();
  const cleanOwner = ownerHint?.trim().slice(0, 100) || '';

  const metadataPayload: Record<string, unknown> = {
    schema: 'sui-nft-display/v1',
    collection: 'Lofi Mystic Yetis',
    game: 'Lofi Yeti Runner',
    character_id: yeti.id,
    name: yeti.name,
    tier: yeti.tier,
    description: yeti.tagline,
    home_world: SCENE_NAMES[yeti.homeWorldId],
    home_world_id: yeti.homeWorldId,
    perk: {
      name: yeti.perkName,
      description: yeti.perkDescription,
    },
    image_url: portraitUrl,
    walrus_portrait_blob_id: portraitUpload.blobId,
    storage_network: 'walrus-testnet',
    epochs: DEFAULT_WALRUS_EPOCHS,
    ...(cleanOwner ? { owner_hint: cleanOwner } : {}),
    pinned_at: new Date(pinnedAt).toISOString(),
  };

  const metadataUpload = await uploadBlobDirectToWalrusTestnet(
    JSON.stringify(metadataPayload, null, 2),
    'application/json; charset=utf-8',
    DEFAULT_WALRUS_EPOCHS,
  );

  return {
    characterId: yeti.id,
    portraitBlobId: portraitUpload.blobId,
    portraitUrl,
    metadataBlobId: metadataUpload.blobId,
    metadataUrl: getWalrusAggregatorUrl(metadataUpload.blobId),
    suiObjectId: metadataUpload.suiObjectId ?? portraitUpload.suiObjectId,
    epochs: DEFAULT_WALRUS_EPOCHS,
    publisherUsed: metadataUpload.publisherUsed,
    pinnedAt,
  };
}

async function pinProofDirectFromBrowser(params: {
  kind: 'claim_coins' | 'submit_score' | 'mint_yeti' | 'campaign_payout';
  network: SuiNetworkId;
  walletAddress: string;
  amount?: number;
  score?: number;
  distance?: number;
  characterId?: CharacterId;
  recipientAddress?: string;
  note?: string;
}): Promise<PinProofWalrusResponse> {
  const walletAddress = params.walletAddress.trim().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(walletAddress)) {
    throw new Error('Valid 66-character 0x Sui wallet address is required.');
  }

  const amount =
    typeof params.amount === 'number' && Number.isFinite(params.amount)
      ? Math.max(0, Math.min(100_000_000, Number(params.amount)))
      : undefined;
  const score =
    typeof params.score === 'number' && Number.isFinite(params.score)
      ? Math.max(0, Math.min(100_000_000, Math.floor(params.score)))
      : undefined;
  const distance =
    typeof params.distance === 'number' && Number.isFinite(params.distance)
      ? Math.max(0, Math.min(10_000_000, Math.floor(params.distance)))
      : undefined;
  const character = params.characterId ? getCharacterById(params.characterId) : undefined;
  const recipientAddress = params.recipientAddress?.trim().toLowerCase() || '';
  const note = params.note?.trim().slice(0, 120) || '';

  const pinnedAt = Date.now();
  const proofPayload: Record<string, unknown> = {
    schema: 'lofi-yeti-runner/onchain-proof/v1',
    app: 'Lofi Yeti Runner',
    module: 'lofi_yeti_runner::yeti_game',
    kind: params.kind,
    sui_network: params.network,
    wallet_address: walletAddress,
    ...(recipientAddress ? { recipient_address: recipientAddress } : {}),
    ...(note ? { campaign_note: note } : {}),
    ...(amount !== undefined
      ? params.kind === 'campaign_payout'
        ? { payout_sui: amount }
        : { claimed_lofi_coins: Math.floor(amount) }
      : {}),
    ...(score !== undefined ? { high_score: score } : {}),
    ...(distance !== undefined ? { best_distance_m: distance } : {}),
    ...(character
      ? {
          character_id: character.id,
          character_name: character.name,
          character_tier: character.tier,
        }
      : {}),
    storage_network: 'walrus-testnet',
    epochs: DEFAULT_WALRUS_EPOCHS,
    pinned_at: new Date(pinnedAt).toISOString(),
  };

  const upload = await uploadBlobDirectToWalrusTestnet(
    JSON.stringify(proofPayload, null, 2),
    'application/json; charset=utf-8',
    DEFAULT_WALRUS_EPOCHS,
  );

  return {
    blobId: upload.blobId,
    suiObjectId: upload.suiObjectId,
    url: getWalrusAggregatorUrl(upload.blobId),
    epochs: DEFAULT_WALRUS_EPOCHS,
    publisherUsed: upload.publisherUsed,
    pinnedAt,
    proof: proofPayload,
  };
}

/**
 * Pins an unlocked Yeti's portrait PNG and Sui NFT Display metadata JSON
 * onto Walrus Testnet (uses backend proxy when available, or direct CORS-enabled
 * Walrus Testnet publishers on static deployments like Vercel).
 */
export async function pinYetiToWalrus(
  characterId: CharacterId,
  ownerHint?: string,
): Promise<PinYetiWalrusResponse> {
  try {
    const res = await fetch('/api/walrus/pin-yeti', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        characterId,
        ownerHint: ownerHint?.trim().slice(0, 100) || undefined,
      }),
    });

    if (isStaticMissingApiResponse(res)) {
      return await pinYetiDirectFromBrowser(characterId, ownerHint);
    }

    const data = (await res.json().catch(() => null)) as
      | (PinYetiWalrusResponse & { error?: string })
      | null;

    if (!res.ok || !data || !data.metadataBlobId || !data.portraitBlobId) {
      throw new Error(
        data?.error || `Walrus Testnet upload failed (HTTP ${res.status}). Please retry.`,
      );
    }

    return data;
  } catch (err) {
    if (err instanceof TypeError) {
      return await pinYetiDirectFromBrowser(characterId, ownerHint);
    }
    throw err;
  }
}

/**
 * Pins a reward-claim or high-score attestation JSON onto Walrus Testnet
 * before anchoring its Blob ID inside a real Sui Programmable Transaction Block.
 */
export async function pinActionProofToWalrus(params: {
  kind: 'claim_coins' | 'submit_score' | 'mint_yeti' | 'campaign_payout';
  network: SuiNetworkId;
  walletAddress: string;
  amount?: number;
  score?: number;
  distance?: number;
  characterId?: CharacterId;
  recipientAddress?: string;
  note?: string;
}): Promise<PinProofWalrusResponse> {
  try {
    const res = await fetch('/api/walrus/pin-proof', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    if (isStaticMissingApiResponse(res)) {
      return await pinProofDirectFromBrowser(params);
    }

    const data = (await res.json().catch(() => null)) as
      | (PinProofWalrusResponse & { error?: string })
      | null;

    if (!res.ok || !data || !data.blobId) {
      throw new Error(
        data?.error || `Walrus proof upload failed (HTTP ${res.status}). Please retry.`,
      );
    }

    return data;
  } catch (err) {
    if (err instanceof TypeError) {
      return await pinProofDirectFromBrowser(params);
    }
    throw err;
  }
}

/**
 * Fetches a pinned Walrus JSON metadata blob via backend proxy or direct
 * CORS-enabled Walrus Testnet aggregators on static deployments.
 */
export async function fetchWalrusMetadataJson(blobId: string): Promise<Record<string, unknown>> {
  const cleanId = blobId.trim();
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(cleanId)) {
    throw new Error('Invalid Walrus blob ID.');
  }

  try {
    const res = await fetch(`/api/walrus/blob/${encodeURIComponent(cleanId)}`);
    if (!isStaticMissingApiResponse(res)) {
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(err?.error || 'Blob is still propagating on Walrus Testnet.');
      }
      return (await res.json()) as Record<string, unknown>;
    }
  } catch (err) {
    if (!(err instanceof TypeError)) {
      // Only rethrow explicit backend JSON errors; fall back to direct aggregator otherwise
      if (err instanceof Error && err.message.includes('propagating')) {
        throw err;
      }
    }
  }

  for (const aggregator of WALRUS_BROWSER_AGGREGATORS) {
    try {
      const directRes = await fetch(`${aggregator}/v1/blobs/${encodeURIComponent(cleanId)}`);
      if (!directRes.ok) continue;
      return (await directRes.json()) as Record<string, unknown>;
    } catch {
      // try next aggregator
    }
  }

  throw new Error('Blob is still propagating on Walrus Testnet. Retry in a few seconds.');
}
