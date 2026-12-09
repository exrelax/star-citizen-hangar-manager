import type { BuybackView } from '@/buyback/buyback-view';
import { i18n } from '@/i18n';
import type { ListShortcutDefinition } from '@/hangar/list-shortcut';
import type { PledgeView } from '@/hangar/pledge-view';
import type { ShipPrice } from '@/hangar/ship-prices';
import { ccuShips } from '@/hangar/upgrade-log';
import type { Ship } from '@/ships/ships';
import { ownedCcusInRange, type OwnedCcu } from './warbond';

/*
 * The CCUs of the hangar that can't be chained with a CCU (#672): those whose price span overlaps
 * its own, from its base ship's to its target ship's standard price. The same rule as the warbond
 * CCUs' "Your CCUs between" (#395, `ownedCcusInRange`), for the span of a CCU of My Hangar or the
 * Buy Back. Other pledges of the same CCU count; the CCU itself doesn't.
 */

/** A CCU's ships with their standard prices: the span it covers in a chain. */
export interface CcuSpan {
  from: ShipPrice;
  to: ShipPrice;
}

type PriceOf = (name: string) => ShipPrice | undefined;

/** The span of a CCU from its ship names, if both ships are known and it goes up in price. */
function spanOf(from: ShipPrice | undefined, to: ShipPrice | undefined): CcuSpan | undefined {
  return from && to && from.price < to.price ? { from, to } : undefined;
}

/** The span of a CCU of My Hangar: the ships RSI names (its title's if RSI names none). */
export function hangarCcuSpan(
  pledge: Pick<PledgeView, 'isCcu' | 'title' | 'upgrade'>,
  priceOf: PriceOf,
): CcuSpan | undefined {
  if (!pledge.isCcu) return undefined;
  const names = ccuShips(pledge.title);
  const from = pledge.upgrade?.matchItems[0]?.name ?? names?.from;
  const to = pledge.upgrade?.targetItems[0]?.name ?? names?.to;
  return spanOf(from ? priceOf(from) : undefined, to ? priceOf(to) : undefined);
}

/** The span of a CCU of the Buy Back: the upgrade tool's ships of its button, else its title. */
export function buybackCcuSpan(
  pledge: Pick<BuybackView, 'isCcu' | 'title' | 'upgrade'>,
  ships: readonly Pick<Ship, 'id' | 'name' | 'msrp'>[],
  priceOf: PriceOf,
): CcuSpan | undefined {
  if (!pledge.isCcu) return undefined;
  const byId = (id: number | undefined) => {
    const ship = id === undefined ? undefined : ships.find((entry) => entry.id === id);
    return ship && ship.msrp > 0 ? { name: ship.name, price: ship.msrp } : undefined;
  };
  const names = ccuShips(pledge.title);
  const from = byId(pledge.upgrade?.fromShipId) ?? (names ? priceOf(names.from) : undefined);
  const to = byId(pledge.upgrade?.toShipId) ?? (names ? priceOf(names.to) : undefined);
  return spanOf(from, to);
}

/** The hangar's CCUs overlapping the span, without the pledge `ownId` itself. */
export function incompatibleCcus(
  hangar: readonly PledgeView[],
  priceOf: PriceOf,
  span: CcuSpan,
  ownId?: number,
): OwnedCcu[] {
  return ownedCcusInRange(hangar, priceOf, { low: span.from.price, high: span.to.price })
    .map((ccu) => ({ ...ccu, ids: ccu.ids.filter((id) => id !== ownId) }))
    .filter((ccu) => ccu.ids.length > 0);
}

/** My Hangar with exactly the CCUs incompatible with a CCU (#672), as a List Shortcut (#428). */
export const incompatibleCcusShortcut = (
  span: CcuSpan,
  ccus: readonly OwnedCcu[],
): ListShortcutDefinition<'hangar'> => {
  const name = `${span.from.name} → ${span.to.name}`;
  return {
    list: 'hangar',
    id: `incompatibleCcus:${span.from.name}|${span.to.name}`,
    title: () => i18n.t('listShortcut.incompatibleCcus', [name]),
    icon: 'shuttle-space',
    ids: ccus.flatMap((ccu) => ccu.ids),
    emptyText: () => i18n.t('listShortcut.incompatibleCcusEmpty', [name]),
  };
};
