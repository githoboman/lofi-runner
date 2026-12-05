import { useState } from 'react';
import {
  Check,
  ChevronLeft,
  Coins,
  Flame,
  Lock,
  Magnet,
  Rocket,
  Shield,
  Sparkles,
  SprayCan,
  Sword,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  CHARACTERS,
  GRAFFITI_TAGS,
  SCENE_NAMES,
  SKATEBOARDS,
  STORE_BOOSTERS,
  STORE_UPGRADES,
  getUpgradeCost,
} from '../game/config';
import { isCharacterUnlocked } from '../game/storage';
import type {
  BoosterId,
  CharacterId,
  GraffitiTagId,
  SaveData,
  SkateboardId,
  UpgradeId,
} from '../game/types';

type StoreTab = 'upgrades' | 'boosters' | 'boards' | 'yetis' | 'tags';

interface StoreOverlayProps {
  save: SaveData;
  onClose: () => void;
  onBuyUpgrade: (upgradeId: UpgradeId) => void;
  onBuyBooster: (boosterId: BoosterId) => void;
  onToggleBooster: (boosterId: BoosterId) => void;
  onUnlockCharacter: (charId: CharacterId) => void;
  onEquipCharacter: (charId: CharacterId) => void;
  onUnlockTag: (tagId: GraffitiTagId) => void;
  onEquipTag: (tagId: GraffitiTagId) => void;
  onUnlockBoard: (boardId: SkateboardId) => void;
  onEquipBoard: (boardId: SkateboardId | 'none') => void;
}

function UpgradeIcon({ id }: { id: UpgradeId }) {
  switch (id) {
    case 'magnet':
      return <Magnet className="h-5 w-5 text-sky-300" />;
    case 'sword':
      return <Sword className="h-5 w-5 text-orange-300" />;
    case 'star':
      return <Sparkles className="h-5 w-5 text-amber-300" />;
    case 'shield':
      return <Shield className="h-5 w-5 text-violet-300" />;
    case 'yield':
      return <TrendingUp className="h-5 w-5 text-emerald-300" />;
  }
}

function BoosterIcon({ id }: { id: BoosterId }) {
  switch (id) {
    case 'headstart':
      return <Rocket className="h-5 w-5 text-amber-300" />;
    case 'starter_sword':
      return <Flame className="h-5 w-5 text-orange-300" />;
    case 'double_coins':
      return <Zap className="h-5 w-5 text-emerald-300" />;
  }
}

export function StoreOverlay({
  save,
  onClose,
  onBuyUpgrade,
  onBuyBooster,
  onToggleBooster,
  onUnlockCharacter,
  onEquipCharacter,
  onUnlockTag,
  onEquipTag,
  onUnlockBoard,
  onEquipBoard,
}: StoreOverlayProps) {
  const [tab, setTab] = useState<StoreTab>('upgrades');

  const armedCount = save.equippedBoosters.length;

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#040812]/80 backdrop-blur-[2px] p-3.5 sm:p-6">
      <div className="arcade-panel flex max-h-[80dvh] sm:max-h-[90dvh] w-full max-w-[356px] sm:max-w-3xl flex-col overflow-hidden rounded-2xl">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#040711] bg-[#131f38] px-3 py-2.5 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="arcade-btn-sm arcade-btn-slate flex items-center gap-1 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 touch-manipulation min-h-[36px]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <div className="min-w-0">
              <h2 className="arcade-title font-[var(--font-display)] text-sm sm:text-xl font-extrabold text-white leading-tight truncate">
                Yeti Runner Store
              </h2>
              <p className="hidden sm:block text-[11px] text-slate-300/80">
                Permanent upgrades, single-run boosters, and Yeti unlocks
              </p>
            </div>
          </div>

          <div className="arcade-well flex items-center gap-1.5 sm:gap-2 rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-extrabold text-amber-300 tabular-nums shrink-0">
            <Coins className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-400" />
            <span>{save.coinBalance.toLocaleString()}</span>
            <span className="hidden sm:inline text-amber-200/80 font-semibold">SUI Coins</span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#040711] bg-[#0a1224] px-3 py-2 sm:px-6 sm:py-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto touch-pan-x no-scrollbar">
            {(
              [
                { id: 'upgrades', label: 'Upgrades' },
                {
                  id: 'boosters',
                  label: armedCount > 0 ? `Boosters (${armedCount})` : 'Boosters',
                },
                { id: 'boards', label: 'Skateboards' },
                { id: 'yetis', label: 'Yeti Unlocks' },
                { id: 'tags', label: 'Graffiti Tags' },
              ] as { id: StoreTab; label: string }[]
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`rounded-xl px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap shrink-0 touch-manipulation ${
                    active
                      ? 'arcade-btn-sm arcade-btn-sky'
                      : 'border-2 border-transparent text-slate-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <span className="hidden sm:inline text-[11px] font-medium text-slate-400 tabular-nums shrink-0">
            Lifetime Earned · {save.lifetimeCoins.toLocaleString()} SUI
          </span>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-6">
          {tab === 'upgrades' && (
            <div className="space-y-3">
              {STORE_UPGRADES.map((upg) => {
                const level = save.upgrades[upg.id] ?? 0;
                const isMax = level >= upg.maxLevel;
                const cost = getUpgradeCost(upg, level);
                const canAfford = save.coinBalance >= cost;

                return (
                  <div
                    key={upg.id}
                    className="arcade-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl p-3 sm:p-4"
                  >
                    <div className="flex items-start gap-3">
                      <div className="arcade-well flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                        <UpgradeIcon id={upg.id} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <h3 className="font-[var(--font-display)] text-sm font-extrabold text-white">
                            {upg.name}
                          </h3>
                          <span aria-hidden="true" className="text-slate-500">·</span>
                          <span className="font-[var(--font-mono)] font-bold text-sky-300 tabular-nums">
                            Lv {level}/{upg.maxLevel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-300">{upg.description}</p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {/* Physical segmented arcade upgrade pip bar */}
                          <div className="flex items-center gap-1">
                            {Array.from({ length: upg.maxLevel }).map((_, idx) => (
                              <span
                                key={idx}
                                className={`h-2.5 w-5 sm:w-6 rounded-sm border border-[#040711] ${
                                  idx < level
                                    ? 'bg-gradient-to-b from-sky-300 to-sky-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]'
                                    : 'bg-[#070d1b]'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-slate-400">{upg.statLabel}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-end shrink-0">
                      {isMax ? (
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-300 whitespace-nowrap px-2 py-1">
                          <Check className="h-4 w-4" />
                          Max Level
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuyUpgrade(upg.id)}
                          className={`arcade-btn-sm flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold whitespace-nowrap shrink-0 tabular-nums cursor-pointer touch-manipulation min-h-[38px] ${
                            canAfford ? 'arcade-btn-sky' : 'arcade-btn-slate'
                          }`}
                        >
                          <Coins className="h-3.5 w-3.5" />
                          Upgrade · {cost}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'boosters' && (
            <div className="space-y-3">
              <div className="arcade-well rounded-xl px-3.5 py-2.5 text-xs text-sky-200/95">
                Arm any owned booster below to launch with it automatically when you press Play Run. One charge is consumed at run start.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STORE_BOOSTERS.map((booster) => {
                  const owned = save.boosters[booster.id] ?? 0;
                  const armed = save.equippedBoosters.includes(booster.id);
                  const canBuy = owned < booster.maxStack && save.coinBalance >= booster.cost;

                  return (
                    <div
                      key={booster.id}
                      className={`arcade-card flex flex-col justify-between rounded-xl p-3.5 sm:p-4 transition-colors ${
                        armed ? 'ring-2 ring-sky-400/75' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="arcade-well flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                          <BoosterIcon id={booster.id} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-[var(--font-display)] text-sm font-extrabold text-white truncate">
                              {booster.name}
                            </h3>
                            <span className="font-[var(--font-mono)] text-[11px] font-bold text-slate-300 tabular-nums shrink-0">
                              {owned}/{booster.maxStack}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                            {booster.description}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3.5 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!canBuy}
                          onClick={() => onBuyBooster(booster.id)}
                          className={`arcade-btn-sm flex-1 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold whitespace-nowrap tabular-nums cursor-pointer touch-manipulation min-h-[38px] ${
                            canBuy ? 'arcade-btn-gold' : 'arcade-btn-slate'
                          }`}
                        >
                          <Coins className="h-3.5 w-3.5" />
                          {owned >= booster.maxStack ? 'Stack Full' : `Buy · ${booster.cost}`}
                        </button>

                        <button
                          type="button"
                          disabled={owned === 0}
                          onClick={() => onToggleBooster(booster.id)}
                          className={`arcade-btn-sm flex-1 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold whitespace-nowrap cursor-pointer touch-manipulation min-h-[38px] ${
                            owned === 0
                              ? 'arcade-btn-slate'
                              : armed
                                ? 'arcade-btn-sky'
                                : 'arcade-btn-slate'
                          }`}
                        >
                          {armed ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Armed
                            </>
                          ) : (
                            'Equip Next'
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'boards' && (
            <div className="space-y-3">
              <div className="arcade-well flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs text-sky-200/95">
                <span>
                  Claim &amp; equip a skateboard below to start your run riding it on a 15s timer with a 1-hit crash shield until it disappears.
                </span>
                {save.equippedBoard !== 'none' && (
                  <button
                    type="button"
                    onClick={() => onEquipBoard('none')}
                    className="arcade-btn-sm arcade-btn-slate rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap touch-manipulation"
                  >
                    Ride On Foot
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SKATEBOARDS.map((board) => {
                  const unlocked = save.unlockedBoards.includes(board.id);
                  const equipped = save.equippedBoard === board.id;
                  const canAfford = save.coinBalance >= board.cost;

                  return (
                    <div
                      key={board.id}
                      className={`arcade-card flex flex-col justify-between gap-3 rounded-xl p-3.5 ${
                        equipped ? 'ring-2 ring-sky-400/75' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {/* Stylized miniature 3D deck graphic swatch */}
                        <div className="arcade-well relative flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-xl p-1.5">
                          <div
                            className="relative flex h-11 w-7 items-center justify-center rounded-[10px] border-2 border-[#040711] shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                            style={{
                              background: `linear-gradient(155deg, ${board.primaryHex} 0%, ${board.secondaryHex} 100%)`,
                            }}
                          >
                            <div
                              className="h-7 w-1.5 rounded-sm"
                              style={{ backgroundColor: board.accentHex }}
                            />
                            {board.boardType === 'wheeled' ? (
                              <>
                                <span
                                  className="absolute -left-1 top-1.5 h-2 w-1 rounded-xs border border-[#040711]"
                                  style={{ backgroundColor: board.accentHex }}
                                />
                                <span
                                  className="absolute -right-1 top-1.5 h-2 w-1 rounded-xs border border-[#040711]"
                                  style={{ backgroundColor: board.accentHex }}
                                />
                                <span
                                  className="absolute -left-1 bottom-1.5 h-2 w-1 rounded-xs border border-[#040711]"
                                  style={{ backgroundColor: board.accentHex }}
                                />
                                <span
                                  className="absolute -right-1 bottom-1.5 h-2 w-1 rounded-xs border border-[#040711]"
                                  style={{ backgroundColor: board.accentHex }}
                                />
                              </>
                            ) : (
                              <span
                                className="absolute -bottom-1 h-1.5 w-4 rounded-xs opacity-90"
                                style={{
                                  backgroundColor: board.accentHex,
                                  boxShadow: `0 0 8px ${board.accentHex}`,
                                }}
                              />
                            )}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-[var(--font-display)] text-sm font-extrabold text-white truncate">
                              {board.name}
                            </h3>
                            <span className="rounded-md border border-white/15 bg-[#080f1e] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-slate-300 shrink-0">
                              {board.boardType === 'hover' ? 'Hover' : 'Wheels'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold" style={{ color: board.accentHex }}>
                            <span>{board.styleTag}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-300/90 font-semibold">{board.matchedYeti}</span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-300 leading-snug line-clamp-2">
                            {board.tagline}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-end">
                        {equipped ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-extrabold text-sky-300 whitespace-nowrap">
                            <Check className="h-3.5 w-3.5" />
                            Equipped
                          </span>
                        ) : unlocked ? (
                          <button
                            type="button"
                            onClick={() => onEquipBoard(board.id)}
                            className="arcade-btn-sm arcade-btn-slate rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap touch-manipulation min-h-[38px]"
                          >
                            Equip Board
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onUnlockBoard(board.id)}
                            className={`arcade-btn-sm flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold whitespace-nowrap tabular-nums cursor-pointer touch-manipulation min-h-[38px] ${
                              canAfford ? 'arcade-btn-gold' : 'arcade-btn-slate'
                            }`}
                          >
                            <Coins className="h-3.5 w-3.5" />
                            Unlock · {board.cost}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'yetis' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CHARACTERS.map((char) => {
                const unlocked = isCharacterUnlocked(save, char.id);
                const equipped = save.selectedCharacter === char.id;
                const canAfford = save.coinBalance >= char.unlockCoins;

                return (
                  <div
                    key={char.id}
                    className={`arcade-card flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-xl p-3.5 ${
                      equipped ? 'ring-2 ring-sky-400/75' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <img
                        src={char.portraitUrl}
                        alt={char.name}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl object-contain bg-[#080f1e] p-1 border-2 border-[#040711] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-[var(--font-display)] text-sm font-extrabold text-white truncate">
                          {char.name}
                        </div>
                        <div className="text-[11px] font-bold" style={{ color: char.accentHex }}>
                          Home World · {SCENE_NAMES[char.homeWorldId]}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">
                          {char.tagline}
                        </div>
                      </div>
                    </div>

                    <div className="w-full sm:w-auto flex justify-end shrink-0">
                      {equipped ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-extrabold text-sky-300 whitespace-nowrap">
                          <Check className="h-3.5 w-3.5" />
                          Equipped
                        </span>
                      ) : unlocked ? (
                        <button
                          type="button"
                          onClick={() => onEquipCharacter(char.id)}
                          className="arcade-btn-sm arcade-btn-slate rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap touch-manipulation min-h-[38px]"
                        >
                          Equip
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onUnlockCharacter(char.id)}
                          className={`arcade-btn-sm flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold whitespace-nowrap tabular-nums cursor-pointer touch-manipulation min-h-[38px] ${
                            canAfford ? 'arcade-btn-sky' : 'arcade-btn-slate'
                          }`}
                        >
                          <Lock className="h-3 w-3" />
                          Unlock · {char.unlockCoins}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'tags' && (
            <div className="space-y-3">
              <div className="arcade-well flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs text-sky-200/95">
                <SprayCan className="h-4 w-4 shrink-0 text-sky-300" />
                <span>
                  Paint your equipped tag on the 3D start wall and flash it mid-run with <strong className="text-white">E</strong> or the Emote button for style score!
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {GRAFFITI_TAGS.map((tag) => {
                  const unlocked = tag.cost === 0 || save.unlockedTags.includes(tag.id);
                  const equipped = save.equippedTag === tag.id;
                  const canAfford = save.coinBalance >= tag.cost;

                  return (
                    <div
                      key={tag.id}
                      className={`arcade-card flex flex-col justify-between gap-3 rounded-xl p-3.5 ${
                        equipped ? 'ring-2 ring-sky-400/75' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="flex h-14 w-20 shrink-0 flex-col items-center justify-center rounded-xl border-2 border-[#040711] bg-[#080f1e] px-1.5 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                          style={{
                            boxShadow: `inset 0 0 18px ${tag.primaryHex}26`,
                          }}
                        >
                          <span
                            className="font-[var(--font-display)] text-sm font-extrabold leading-none tracking-tight"
                            style={{ color: tag.primaryHex }}
                          >
                            {tag.headline}
                          </span>
                          <span
                            className="mt-1 text-[8px] font-extrabold uppercase tracking-wider leading-none"
                            style={{ color: tag.secondaryHex }}
                          >
                            {tag.subline}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="font-[var(--font-display)] text-sm font-extrabold text-white truncate">
                            {tag.name}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-300">
                            {tag.cost === 0 ? 'Starter Spray Stencil' : 'Custom Wall Stencil + Emote'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end">
                        {equipped ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-extrabold text-sky-300 whitespace-nowrap">
                            <Check className="h-3.5 w-3.5" />
                            Equipped
                          </span>
                        ) : unlocked ? (
                          <button
                            type="button"
                            onClick={() => onEquipTag(tag.id)}
                            className="arcade-btn-sm arcade-btn-slate rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap touch-manipulation min-h-[38px]"
                          >
                            Equip Tag
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onUnlockTag(tag.id)}
                            className={`arcade-btn-sm flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold whitespace-nowrap tabular-nums cursor-pointer touch-manipulation min-h-[38px] ${
                              canAfford ? 'arcade-btn-gold' : 'arcade-btn-slate'
                            }`}
                          >
                            <Coins className="h-3.5 w-3.5" />
                            Unlock · {tag.cost}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
