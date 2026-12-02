import type { CharacterId, SuiNetworkId, WalrusYetiPin } from '../game/types';

export const WALRUS_TESTNET_AGGREGATOR = 'https://aggregator.walrus-testnet.walrus.space';
export const WALRUSCAN_TESTNET_BLOB_URL = 'https://walruscan.com/testnet/blob/';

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

/**
 * Pins an unlocked Yeti's portrait PNG and Sui NFT Display metadata JSON
 * onto Walrus Testnet via our CORS-safe backend proxy (zero wallet required).
 */
export async function pinYetiToWalrus(
  characterId: CharacterId,
  ownerHint?: string,
): Promise<PinYetiWalrusResponse> {
  const res = await fetch('/api/walrus/pin-yeti', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      characterId,
      ownerHint: ownerHint?.trim().slice(0, 100) || undefined,
    }),
  });

  const data = (await res.json().catch(() => null)) as
    | (PinYetiWalrusResponse & { error?: string })
    | null;

  if (!res.ok || !data || !data.metadataBlobId || !data.portraitBlobId) {
    throw new Error(
      data?.error || `Walrus Testnet upload failed (HTTP ${res.status}). Please retry.`,
    );
  }

  return data;
}

/**
 * Pins a reward-claim or high-score attestation JSON onto Walrus Testnet
 * before anchoring its Blob ID inside a real Sui Programmable Transaction Block.
 */
export async function pinActionProofToWalrus(params: {
  kind: 'claim_coins' | 'submit_score' | 'mint_yeti';
  network: SuiNetworkId;
  walletAddress: string;
  amount?: number;
  score?: number;
  distance?: number;
  characterId?: CharacterId;
}): Promise<PinProofWalrusResponse> {
  const res = await fetch('/api/walrus/pin-proof', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await res.json().catch(() => null)) as
    | (PinProofWalrusResponse & { error?: string })
    | null;

  if (!res.ok || !data || !data.blobId) {
    throw new Error(
      data?.error || `Walrus proof upload failed (HTTP ${res.status}). Please retry.`,
    );
  }

  return data;
}

/**
 * Fetches a pinned Walrus JSON metadata blob via our reliable aggregator proxy.
 */
export async function fetchWalrusMetadataJson(blobId: string): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/walrus/blob/${encodeURIComponent(blobId)}`);
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(err?.error || 'Blob is still propagating on Walrus Testnet.');
  }
  return (await res.json()) as Record<string, unknown>;
}
