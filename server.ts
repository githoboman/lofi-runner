import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface YetiAssetMeta {
  id: 'og_lofi' | 'inferno_blaze' | 'neon_slime' | 'half_cyborg' | 'void_shadow';
  name: string;
  tier: string;
  tagline: string;
  perkName: string;
  perkDescription: string;
  homeWorldId: string;
  homeWorldName: string;
  portraitRelativePath: string;
}

const YETI_ASSET_ALLOWLIST: Record<string, YetiAssetMeta> = {
  og_lofi: {
    id: 'og_lofi',
    name: 'OG Lofi',
    tier: 'Tier 1 · OG Yeti',
    tagline: 'Shaggy snowy fur, glacier-blue face, sleepy eyes, and iced SUI medallion.',
    perkName: 'Chill Flow',
    perkDescription: '+30% bonus points on Backflips & Tail-Whip Spins plus smoother air hang-time.',
    homeWorldId: 'frost_sanctuary',
    homeWorldName: 'Glacier Summit',
    portraitRelativePath: 'assets/aistudio/yetihead_-lofi_cutout_logo_9c1b1a23.png',
  },
  inferno_blaze: {
    id: 'inferno_blaze',
    name: 'Inferno Blaze',
    tier: 'Tier 2 · Mystic Flame',
    tagline: 'Blazing golden-crimson fire mane, roaring grin, and ember claws.',
    perkName: 'Flame Surge',
    perkDescription: '+2.5s longer Energy Sword duration and wider forward fiery slash range.',
    homeWorldId: 'inferno_caldera',
    homeWorldName: 'Ember Caldera',
    portraitRelativePath: 'assets/aistudio/LofiMysticYetis_tophero_cutout_0004_Layer-6_e5c2eaa6.png',
  },
  neon_slime: {
    id: 'neon_slime',
    name: 'Neon Slime',
    tier: 'Tier 3 · Ectoplasm',
    tagline: 'Translucent glowing emerald slime housing a luminous skull & ribcage.',
    perkName: 'Elastic Bounce',
    perkDescription: '+14% higher Jump & Backflip clearance with springy slime bounce.',
    homeWorldId: 'slime_catacombs',
    homeWorldName: 'Ectoplasm Lab',
    portraitRelativePath: 'assets/aistudio/LofiMysticYetis_tophero_cutout_0002_Layer-3_70caaf95.png',
  },
  half_cyborg: {
    id: 'half_cyborg',
    name: 'Half-Cyborg',
    tier: 'Tier 3 · Mecha Legend',
    tagline: 'Split organic Lofi & chrome-white clockwork endoskeleton with optic eye.',
    perkName: 'Magnet Core',
    perkDescription: 'Passive magnetic field pulls nearby SUI coins toward you automatically.',
    homeWorldId: 'cyber_foundry',
    homeWorldName: 'Mecha Foundry',
    portraitRelativePath: 'assets/aistudio/LofiMysticYetis_tophero_cutout_0000_Layer-2_67fe537c.png',
  },
  void_shadow: {
    id: 'void_shadow',
    name: 'Void Shadow',
    tier: 'Tier 4 · Mystic Shadow',
    tagline: 'Stitched obsidian & shadow yeti with cyan horns, crystal claws & twin crescents.',
    perkName: 'Phase Step',
    perkDescription: 'Starts every run with +1 Void Shield to absorb a hit & longer invulnerability.',
    homeWorldId: 'void_gallery',
    homeWorldName: 'Astral Gallery',
    portraitRelativePath: 'assets/aistudio/LofiMysticYetis_tophero_cutout_0006_Layer-4_c3afe048.png',
  },
};

const WALRUS_TESTNET_PUBLISHERS = [
  'https://publisher.walrus-testnet.walrus.space',
  'https://wal-publisher-testnet.staketab.org',
  'https://publisher.testnet.walrus.atalma.io',
  'https://walrus-testnet-publisher.nodes.guru',
];

const WALRUS_TESTNET_AGGREGATORS = [
  'https://aggregator.walrus-testnet.walrus.space',
  'https://wal-aggregator-testnet.staketab.org',
];

const DEFAULT_WALRUS_EPOCHS = 5;

interface WalrusUploadResult {
  blobId: string;
  suiObjectId?: string;
  endEpoch?: number;
  publisherUsed: string;
  alreadyCertified: boolean;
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
    event?: { txDigest?: string };
  };
}

async function uploadBlobToWalrusTestnet(
  payload: Buffer | Uint8Array | string,
  contentType: string,
  epochs = DEFAULT_WALRUS_EPOCHS,
): Promise<WalrusUploadResult> {
  const errors: string[] = [];

  for (const publisher of WALRUS_TESTNET_PUBLISHERS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16_000);

    try {
      const requestBody: BodyInit =
        typeof payload === 'string' ? payload : new Uint8Array(payload);
      const res = await fetch(`${publisher}/v1/blobs?epochs=${epochs}`, {
        method: 'PUT',
        headers: {
          'Content-Type': contentType,
        },
        body: requestBody,
        signal: controller.signal,
      });

      if (!res.ok) {
        const errSnippet = (await res.text().catch(() => '')).slice(0, 140);
        errors.push(`${publisher} -> HTTP ${res.status}${errSnippet ? `: ${errSnippet}` : ''}`);
        continue;
      }

      const data = (await res.json()) as WalrusPublisherJson;

      if (data.newlyCreated?.blobObject?.blobId) {
        return {
          blobId: data.newlyCreated.blobObject.blobId,
          suiObjectId: data.newlyCreated.blobObject.id,
          endEpoch: data.newlyCreated.blobObject.storage?.endEpoch,
          publisherUsed: publisher,
          alreadyCertified: false,
        };
      }

      if (data.alreadyCertified?.blobId) {
        return {
          blobId: data.alreadyCertified.blobId,
          endEpoch: data.alreadyCertified.endEpoch,
          publisherUsed: publisher,
          alreadyCertified: true,
        };
      }

      errors.push(`${publisher} -> unexpected response format`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${publisher} -> ${msg}`);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(
    `All Walrus Testnet publishers are currently busy or unreachable. (${errors[0] || 'timeout'})`,
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'lofi-yeti-runner' });
  });

  // Zero-wallet Walrus Testnet Yeti portrait + Sui Display metadata JSON pinning
  app.post('/api/walrus/pin-yeti', async (req, res) => {
    try {
      const rawCharId = typeof req.body?.characterId === 'string' ? req.body.characterId.trim() : '';
      const yeti = YETI_ASSET_ALLOWLIST[rawCharId];
      if (!yeti) {
        res.status(400).json({ error: 'Invalid Yeti character ID.' });
        return;
      }

      const rawOwner =
        typeof req.body?.ownerHint === 'string' ? req.body.ownerHint.trim().slice(0, 100) : '';

      const publicRoot = path.resolve(process.cwd(), 'public');
      const portraitPath = path.resolve(publicRoot, yeti.portraitRelativePath);
      if (!portraitPath.startsWith(publicRoot)) {
        res.status(400).json({ error: 'Invalid asset path.' });
        return;
      }

      const portraitBytes = await fs.readFile(portraitPath);

      // Step 1: Pin portrait PNG bytes onto Walrus Testnet
      const portraitUpload = await uploadBlobToWalrusTestnet(
        portraitBytes,
        'image/png',
        DEFAULT_WALRUS_EPOCHS,
      );

      const primaryAggregator = WALRUS_TESTNET_AGGREGATORS[0];
      const portraitUrl = `${primaryAggregator}/v1/blobs/${portraitUpload.blobId}`;
      const pinnedAt = Date.now();

      // Step 2: Build standard Sui Display-compatible NFT Metadata JSON referencing the live portrait blob
      const metadataPayload = {
        schema: 'sui-nft-display/v1',
        collection: 'Lofi Mystic Yetis',
        game: 'Lofi Yeti Runner',
        character_id: yeti.id,
        name: yeti.name,
        tier: yeti.tier,
        description: yeti.tagline,
        home_world: yeti.homeWorldName,
        home_world_id: yeti.homeWorldId,
        perk: {
          name: yeti.perkName,
          description: yeti.perkDescription,
        },
        image_url: portraitUrl,
        walrus_portrait_blob_id: portraitUpload.blobId,
        storage_network: 'walrus-testnet',
        epochs: DEFAULT_WALRUS_EPOCHS,
        ...(rawOwner ? { owner_hint: rawOwner } : {}),
        pinned_at: new Date(pinnedAt).toISOString(),
      };

      const metadataBytes = Buffer.from(JSON.stringify(metadataPayload, null, 2), 'utf-8');
      const metadataUpload = await uploadBlobToWalrusTestnet(
        metadataBytes,
        'application/json; charset=utf-8',
        DEFAULT_WALRUS_EPOCHS,
      );

      const metadataUrl = `${primaryAggregator}/v1/blobs/${metadataUpload.blobId}`;

      res.json({
        characterId: yeti.id,
        portraitBlobId: portraitUpload.blobId,
        portraitUrl,
        metadataBlobId: metadataUpload.blobId,
        metadataUrl,
        suiObjectId: metadataUpload.suiObjectId ?? portraitUpload.suiObjectId,
        epochs: DEFAULT_WALRUS_EPOCHS,
        publisherUsed: metadataUpload.publisherUsed,
        pinnedAt,
        metadata: metadataPayload,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to pin Yeti assets to Walrus Testnet right now.';
      res.status(502).json({ error: message });
    }
  });

  // Pins a structured on-chain reward claim or high-score proof JSON to Walrus Testnet
  // before the player signs and anchors it on Sui.
  app.post('/api/walrus/pin-proof', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const kind = typeof body.kind === 'string' ? body.kind.trim() : '';
    const network = typeof body.network === 'string' ? body.network.trim() : '';
    const walletAddress =
      typeof body.walletAddress === 'string' ? body.walletAddress.trim().toLowerCase() : '';
    const recipientAddress =
      typeof body.recipientAddress === 'string' ? body.recipientAddress.trim().toLowerCase() : '';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : '';

    if (
      kind !== 'claim_coins' &&
      kind !== 'submit_score' &&
      kind !== 'mint_yeti' &&
      kind !== 'campaign_payout'
    ) {
      res.status(400).json({ error: 'Invalid on-chain proof kind.' });
      return;
    }
    if (network !== 'testnet' && network !== 'mainnet') {
      res.status(400).json({ error: 'Invalid Sui network.' });
      return;
    }
    if (!/^0x[0-9a-f]{64}$/.test(walletAddress)) {
      res.status(400).json({ error: 'Valid 66-character 0x Sui wallet address is required.' });
      return;
    }
    if (recipientAddress && !/^0x[0-9a-f]{64}$/.test(recipientAddress)) {
      res.status(400).json({ error: 'Valid 66-character 0x recipient address is required.' });
      return;
    }

    const amount =
      typeof body.amount === 'number' && Number.isFinite(body.amount)
        ? Math.max(0, Math.min(100_000_000, Number(body.amount)))
        : undefined;
    const score =
      typeof body.score === 'number' && Number.isFinite(body.score)
        ? Math.max(0, Math.min(100_000_000, Math.floor(body.score)))
        : undefined;
    const distance =
      typeof body.distance === 'number' && Number.isFinite(body.distance)
        ? Math.max(0, Math.min(10_000_000, Math.floor(body.distance)))
        : undefined;
    const rawCharId = typeof body.characterId === 'string' ? body.characterId.trim() : '';
    const character = rawCharId ? YETI_ASSET_ALLOWLIST[rawCharId] : undefined;

    if ((kind === 'claim_coins' || kind === 'campaign_payout') && (!amount || amount <= 0)) {
      res.status(400).json({ error: 'Amount must be greater than zero.' });
      return;
    }
    if (kind === 'submit_score' && (!score || score <= 0)) {
      res.status(400).json({ error: 'Score must be greater than zero.' });
      return;
    }
    if (rawCharId && !character) {
      res.status(400).json({ error: 'Unknown Yeti character ID.' });
      return;
    }

    try {
      const pinnedAt = Date.now();
      const proofPayload = {
        schema: 'lofi-yeti-runner/onchain-proof/v1',
        app: 'Lofi Yeti Runner',
        module: 'lofi_yeti_runner::yeti_game',
        kind,
        sui_network: network,
        wallet_address: walletAddress,
        ...(recipientAddress ? { recipient_address: recipientAddress } : {}),
        ...(note ? { campaign_note: note } : {}),
        ...(amount !== undefined
          ? kind === 'campaign_payout'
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

      const bytes = Buffer.from(JSON.stringify(proofPayload, null, 2), 'utf-8');
      const upload = await uploadBlobToWalrusTestnet(
        bytes,
        'application/json; charset=utf-8',
        DEFAULT_WALRUS_EPOCHS,
      );

      const primaryAggregator = WALRUS_TESTNET_AGGREGATORS[0];
      res.json({
        blobId: upload.blobId,
        suiObjectId: upload.suiObjectId,
        url: `${primaryAggregator}/v1/blobs/${upload.blobId}`,
        epochs: DEFAULT_WALRUS_EPOCHS,
        publisherUsed: upload.publisherUsed,
        pinnedAt,
        proof: proofPayload,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to pin on-chain proof to Walrus Testnet right now.';
      res.status(502).json({ error: message });
    }
  });

  // Reliable aggregator proxy for inspecting pinned Walrus JSON metadata without CORS/CDN stalls
  app.get('/api/walrus/blob/:blobId', async (req, res) => {
    const blobId = (req.params.blobId || '').trim();
    if (!/^[a-zA-Z0-9_-]{16,128}$/.test(blobId)) {
      res.status(400).json({ error: 'Invalid Walrus blob ID.' });
      return;
    }

    for (const aggregator of WALRUS_TESTNET_AGGREGATORS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      try {
        const upstream = await fetch(`${aggregator}/v1/blobs/${blobId}`, {
          signal: controller.signal,
        });
        if (!upstream.ok) continue;

        const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
        const arrayBuf = await upstream.arrayBuffer();
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.send(Buffer.from(arrayBuf));
        return;
      } catch {
        // Try fallback aggregator
      } finally {
        clearTimeout(timer);
      }
    }

    res.status(404).json({
      error: 'Blob is still propagating across Walrus Testnet nodes. Retry in a few seconds.',
    });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lofi Yeti Runner listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
