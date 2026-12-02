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
  Sword,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  CHARACTERS,
  STORE_BOOSTERS,
  STORE_UPGRADES,
  getUpgradeCost,
} from '../game/config';
import { isCharacterUnlocked } from '../game/storage';
import type { BoosterId, CharacterId, SaveData, UpgradeId } from '../game/types';

type StoreTab = 'upgrades' | 'boosters' | 'yetis';

interface StoreOverlayProps {
  save: SaveData;
  onClose: () => void;
  onBuyUpgrade: (upgradeId: UpgradeId) => void;
  onBuyBooster: (boosterId: BoosterId) => void;
  onToggleBooster: (boosterId: BoosterId) => void;
  onUnlockCharacter: (charId: CharacterId) => void;
  onEquipCharacter: (charId: CharacterId) => void;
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
    case 'extra_shield':
      return <Shield className="h-5 w-5 text-violet-300" />;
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
                { id: 'yetis', label: 'Yeti Unlocks' },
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
                          {char.perkName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">
                          {char.perkDescription}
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
        </div>
      </div>
    </div>
  );
}
