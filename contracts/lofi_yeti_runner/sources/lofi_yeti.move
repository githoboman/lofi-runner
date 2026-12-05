module lofi_yeti_runner::yeti_game {
    use std::string::{Self, String};
    use sui::balance::{Self, Balance};
    use sui::coin::{Self, Coin};
    use sui::event;
    use sui::object::{Self, UID};
    use sui::sui::SUI;
    use sui::transfer;
    use sui::tx_context::{Self, TxContext};

    /// Error codes
    const EInvalidAmount: u64 = 1;
    const EInvalidScore: u64 = 2;
    const EInsufficientPool: u64 = 3;

    const MAX_BOARD_ENTRIES: u64 = 10;

    /// Admin capability granted to the package publisher for campaign reward payouts
    public struct CampaignAdminCap has key, store {
        id: UID,
    }

    /// Shared Sui treasury pool funded with SUI for leaderboard & milestone campaign payouts
    public struct CampaignPool has key {
        id: UID,
        organizer: address,
        balance: Balance<SUI>,
        total_distributed_mist: u64,
        payouts_count: u64,
    }

    /// Ranked player record stored on-chain inside SeasonLeaderboard
    public struct LeaderboardEntry has copy, drop, store {
        player: address,
        character_id: String,
        score: u64,
        distance_m: u64,
    }

    /// Shared top-10 seasonal leaderboard object on Sui
    public struct SeasonLeaderboard has key {
        id: UID,
        entries: vector<LeaderboardEntry>,
    }

    /// Player's persistent on-chain runner profile & reward ledger on Sui
    public struct YetiRunnerPass has key, store {
        id: UID,
        owner: address,
        claimed_lofi_coins: u64,
        best_score: u64,
        best_distance_m: u64,
        total_runs_verified: u64,
    }

    /// Playable Lofi Mystic Yeti NFT minted on Sui with Walrus decentralized metadata
    public struct YetiCharacterNFT has key, store {
        id: UID,
        character_id: String,
        name: String,
        tier: String,
        home_world: String,
        perk_name: String,
        walrus_metadata_blob_id: String,
        minted_by: address,
    }

    /// Emitted when earned run coins are claimed on-chain
    public struct RunRewardsClaimed has copy, drop {
        player: address,
        amount: u64,
        total_claimed: u64,
    }

    /// Emitted when a Yeti character is minted as a Sui NFT
    public struct YetiMinted has copy, drop {
        player: address,
        character_id: String,
        name: String,
        tier: String,
        walrus_metadata_blob_id: String,
    }

    /// Emitted when a runner submits a verified high-score proof
    public struct HighScoreSubmitted has copy, drop {
        player: address,
        score: u64,
        distance_m: u64,
        character_id: String,
    }

    /// Emitted when the campaign reward pool is funded with SUI
    public struct CampaignFunded has copy, drop {
        funder: address,
        amount_mist: u64,
        new_balance_mist: u64,
    }

    /// Emitted when a campaign reward payout is distributed to a runner
    public struct CampaignRewardPaid has copy, drop {
        recipient: address,
        amount_mist: u64,
        rank: u64,
    }

    fun init(ctx: &mut TxContext) {
        let deployer = tx_context::sender(ctx);

        let admin_cap = CampaignAdminCap {
            id: object::new(ctx),
        };
        transfer::public_transfer(admin_cap, deployer);

        let pool = CampaignPool {
            id: object::new(ctx),
            organizer: deployer,
            balance: balance::zero<SUI>(),
            total_distributed_mist: 0,
            payouts_count: 0,
        };
        transfer::share_object(pool);

        let board = SeasonLeaderboard {
            id: object::new(ctx),
            entries: vector::empty<LeaderboardEntry>(),
        };
        transfer::share_object(board);
    }

    /// Deposits SUI into the shared rewards campaign pool
    public entry fun fund_campaign_pool(
        pool: &mut CampaignPool,
        payment: Coin<SUI>,
        ctx: &mut TxContext,
    ) {
        let amount_mist = coin::value(&payment);
        assert!(amount_mist > 0, EInvalidAmount);
        balance::join(&mut pool.balance, coin::into_balance(payment));
        event::emit(CampaignFunded {
            funder: tx_context::sender(ctx),
            amount_mist,
            new_balance_mist: balance::value(&pool.balance),
        });
    }

    /// Distributes SUI rewards from the CampaignPool to a leaderboard or milestone winner
    public entry fun distribute_campaign_reward(
        _cap: &CampaignAdminCap,
        pool: &mut CampaignPool,
        recipient: address,
        amount_mist: u64,
        rank: u64,
        ctx: &mut TxContext,
    ) {
        assert!(amount_mist > 0, EInvalidAmount);
        assert!(balance::value(&pool.balance) >= amount_mist, EInsufficientPool);
        let payout_balance = balance::split(&mut pool.balance, amount_mist);
        let payout_coin = coin::from_balance(payout_balance, ctx);
        pool.total_distributed_mist = pool.total_distributed_mist + amount_mist;
        pool.payouts_count = pool.payouts_count + 1;
        transfer::public_transfer(payout_coin, recipient);
        event::emit(CampaignRewardPaid {
            recipient,
            amount_mist,
            rank,
        });
    }

    /// Creates a personal YetiRunnerPass for the caller
    public entry fun create_runner_pass(ctx: &mut TxContext) {
        let sender = tx_context::sender(ctx);
        let pass = YetiRunnerPass {
            id: object::new(ctx),
            owner: sender,
            claimed_lofi_coins: 0,
            best_score: 0,
            best_distance_m: 0,
            total_runs_verified: 0,
        };
        transfer::public_transfer(pass, sender);
    }

    /// Records claimed SUI Runner Coins onto the player's YetiRunnerPass
    public entry fun claim_run_rewards(
        pass: &mut YetiRunnerPass,
        amount: u64,
        ctx: &mut TxContext,
    ) {
        assert!(amount > 0, EInvalidAmount);
        pass.claimed_lofi_coins = pass.claimed_lofi_coins + amount;
        event::emit(RunRewardsClaimed {
            player: tx_context::sender(ctx),
            amount,
            total_claimed: pass.claimed_lofi_coins,
        });
    }

    /// Mints an unlocked Lofi Mystic Yeti as a transferable Sui NFT linked to its Walrus metadata blob
    public entry fun mint_yeti_nft(
        character_id: vector<u8>,
        name: vector<u8>,
        tier: vector<u8>,
        home_world: vector<u8>,
        perk_name: vector<u8>,
        walrus_metadata_blob_id: vector<u8>,
        ctx: &mut TxContext,
    ) {
        let sender = tx_context::sender(ctx);
        let cid = string::utf8(character_id);
        let cname = string::utf8(name);
        let ctier = string::utf8(tier);
        let wblob = string::utf8(walrus_metadata_blob_id);

        event::emit(YetiMinted {
            player: sender,
            character_id: cid,
            name: cname,
            tier: ctier,
            walrus_metadata_blob_id: wblob,
        });

        let nft = YetiCharacterNFT {
            id: object::new(ctx),
            character_id: cid,
            name: cname,
            tier: ctier,
            home_world: string::utf8(home_world),
            perk_name: string::utf8(perk_name),
            walrus_metadata_blob_id: wblob,
            minted_by: sender,
        };
        transfer::public_transfer(nft, sender);
    }

    /// Submits a run score & distance milestone onto the player's on-chain pass
    public entry fun submit_run_score(
        pass: &mut YetiRunnerPass,
        score: u64,
        distance_m: u64,
        character_id: vector<u8>,
        ctx: &mut TxContext,
    ) {
        assert!(score > 0, EInvalidScore);
        if (score > pass.best_score) {
            pass.best_score = score;
        };
        if (distance_m > pass.best_distance_m) {
            pass.best_distance_m = distance_m;
        };
        pass.total_runs_verified = pass.total_runs_verified + 1;

        event::emit(HighScoreSubmitted {
            player: tx_context::sender(ctx),
            score,
            distance_m,
            character_id: string::utf8(character_id),
        });
    }

    /// Submits a score to both the player's YetiRunnerPass and the shared Top-10 SeasonLeaderboard
    public entry fun submit_run_score_to_board(
        pass: &mut YetiRunnerPass,
        board: &mut SeasonLeaderboard,
        score: u64,
        distance_m: u64,
        character_id: vector<u8>,
        ctx: &mut TxContext,
    ) {
        assert!(score > 0, EInvalidScore);
        let sender = tx_context::sender(ctx);
        let cid = string::utf8(character_id);

        if (score > pass.best_score) {
            pass.best_score = score;
        };
        if (distance_m > pass.best_distance_m) {
            pass.best_distance_m = distance_m;
        };
        pass.total_runs_verified = pass.total_runs_verified + 1;

        event::emit(HighScoreSubmitted {
            player: sender,
            score,
            distance_m,
            character_id: cid,
        });

        let len = vector::length(&board.entries);
        let mut i = 0;
        let mut found = false;
        while (i < len) {
            let entry_ref = vector::borrow_mut(&mut board.entries, i);
            if (entry_ref.player == sender) {
                found = true;
                if (score > entry_ref.score) {
                    entry_ref.score = score;
                    entry_ref.distance_m = distance_m;
                    entry_ref.character_id = cid;
                };
                break
            };
            i = i + 1;
        };

        if (!found) {
            vector::push_back(&mut board.entries, LeaderboardEntry {
                player: sender,
                character_id: cid,
                score,
                distance_m,
            });
        };

        // Insertion sort descending by score
        let n = vector::length(&board.entries);
        let mut idx = 1;
        while (idx < n) {
            let mut j = idx;
            while (j > 0) {
                let left = vector::borrow(&board.entries, j - 1);
                let right = vector::borrow(&board.entries, j);
                if (right.score > left.score) {
                    vector::swap(&mut board.entries, j - 1, j);
                    j = j - 1;
                } else {
                    break
                };
            };
            idx = idx + 1;
        };

        while (vector::length(&board.entries) > MAX_BOARD_ENTRIES) {
            vector::pop_back(&mut board.entries);
        };
    }
}
