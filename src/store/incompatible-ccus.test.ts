import { describe, expect, it } from 'vitest';
import type { BuybackView } from '@/buyback/buyback-view';
import type { Pledge } from '@/hangar/pledge';
import { toPledgeView } from '@/hangar/pledge-view';
import type { Ship } from '@/ships/ships';
import { buybackCcuSpan, hangarCcuSpan, incompatibleCcus } from './incompatible-ccus';
import { createShipLookup } from './warbond';

const ship = (id: number, name: string, msrp: number): Ship => ({ id, name, msrp });

const SHIPS = [
  ship(1, 'Aurora Mk I ES', 20),
  ship(3, 'Prospector', 155),
  ship(2, 'Gladiator', 165),
  ship(5, 'Freelancer', 110),
  ship(6, 'Vulture', 175),
  ship(7, 'Apollo Triage', 260),
];
const { priceOf } = createShipLookup(SHIPS);

/** A CCU of the hangar, as the sync stores it. */
const ccu = (id: number, from: string, to: string, valueUsd: number) =>
  toPledgeView({
    id,
    name: `Upgrade - ${from} to ${to}`,
    title: `Upgrade - ${from} to ${to}`,
    value: `${valueUsd} USD`,
    valueUsd,
    items: [],
    isUpgraded: false,
    upgrade: { matchItems: [{ id: 1, name: from }], targetItems: [{ id: 2, name: to }], type: 'R' },
  } as unknown as Pledge);

describe('hangarCcuSpan', () => {
  it('takes the ships RSI names', () => {
    expect(hangarCcuSpan(ccu(1, 'Freelancer', 'Vulture', 50), priceOf)).toEqual({
      from: { name: 'Freelancer', price: 110 },
      to: { name: 'Vulture', price: 175 },
    });
  });

  it('has no span with an unknown ship or for a pledge that is no CCU', () => {
    expect(hangarCcuSpan(ccu(1, 'Unknown', 'Vulture', 50), priceOf)).toBeUndefined();
    const notCcu = { ...ccu(1, 'Freelancer', 'Vulture', 50), isCcu: false };
    expect(hangarCcuSpan(notCcu, priceOf)).toBeUndefined();
  });
});

describe('buybackCcuSpan', () => {
  const buyback = (upgrade?: BuybackView['upgrade']) =>
    ({ isCcu: true, title: 'Upgrade - Freelancer to Vulture', upgrade }) as BuybackView;

  it('takes the upgrade tool ships of its button, else its title', () => {
    expect(
      buybackCcuSpan(buyback({ fromShipId: 3, toShipId: 7, toSkuId: 0 }), SHIPS, priceOf),
    ).toEqual({
      from: { name: 'Prospector', price: 155 },
      to: { name: 'Apollo Triage', price: 260 },
    });
    expect(buybackCcuSpan(buyback(), SHIPS, priceOf)?.from.name).toBe('Freelancer');
  });
});

describe('incompatibleCcus', () => {
  const hangar = [
    ccu(10, 'Freelancer', 'Vulture', 50),
    ccu(11, 'Freelancer', 'Vulture', 50),
    ccu(12, 'Prospector', 'Gladiator', 5),
    // Ends where the span starts, starts where it ends: they chain.
    ccu(13, 'Aurora Mk I ES', 'Freelancer', 80),
    ccu(14, 'Vulture', 'Apollo Triage', 85),
  ];
  const span = hangarCcuSpan(hangar[0]!, priceOf)!;

  it('lists the overlapping CCUs, other pledges of the same CCU too, without the CCU itself', () => {
    const found = incompatibleCcus(hangar, priceOf, span, 10);
    expect(found.map((entry) => [entry.to.name, entry.ids])).toEqual([
      ['Gladiator', [12]],
      ['Vulture', [11]],
    ]);
  });

  it('drops a group left without pledges', () => {
    const found = incompatibleCcus(hangar.slice(0, 1), priceOf, span, 10);
    expect(found).toEqual([]);
  });

  it('keeps every pledge for a CCU of the buy back', () => {
    const found = incompatibleCcus(hangar, priceOf, span);
    expect(found.find((entry) => entry.to.name === 'Vulture')?.ids).toEqual([10, 11]);
  });
});
