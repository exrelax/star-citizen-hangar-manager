<script setup lang="ts">
import type { BuybackView } from '@/buyback/buyback-view';
import { formatUsd } from '@/hangar/discount-format';
import { openListShortcut } from '@/hangar/list-shortcut';
import type { PledgeView } from '@/hangar/pledge-view';
import { i18n, locale } from '@/i18n';
import SvgIcon from '@/icons/SvgIcon.vue';
import { useSettings } from '@/settings/use-settings';
import OwnedCcusTable from '@/store/components/OwnedCcusTable.vue';
import {
  buybackCcuSpan,
  hangarCcuSpan,
  incompatibleCcus,
  incompatibleCcusShortcut,
} from '@/store/incompatible-ccus';
import { createShipLookup } from '@/store/warbond';
import { computed, ref } from 'vue';
import { useProvidedCoverageSources } from '../coverage';

/*
 * The CCUs of the hangar an expanded CCU can't be chained with (#672): their price spans overlap.
 * Collapsed like "Base ship" and "Applied upgrades", with the count; opened, the table of a
 * warbond CCU's "Your CCUs between" (#395) and My Hangar with just these CCUs (#429). From the
 * shown hangar and the upgrade tool's ships, so the demo shows its own CCUs only. Nothing without
 * a known span (a ship not in the upgrade tool).
 */

const props = defineProps<{
  ccu: { list: 'hangar'; pledge: PledgeView } | { list: 'buyback'; pledge: BuybackView };
}>();

const sources = useProvidedCoverageSources();
const lookup = computed(() => createShipLookup(sources.value.ships));

const span = computed(() =>
  props.ccu.list === 'hangar'
    ? hangarCcuSpan(props.ccu.pledge, lookup.value.priceOf)
    : buybackCcuSpan(props.ccu.pledge, sources.value.ships, lookup.value.priceOf),
);

const ccus = computed(() =>
  span.value
    ? incompatibleCcus(
        [...sources.value.hangar.values()],
        lookup.value.priceOf,
        span.value,
        props.ccu.list === 'hangar' ? props.ccu.pledge.id : undefined,
      )
    : [],
);
const count = computed(() => ccus.value.reduce((sum, ccu) => sum + ccu.ids.length, 0));

const open = ref(false);
// The order of every "Your CCUs between" table, also the warbond CCUs' (#395).
const { settings, update } = useSettings();

const usd = (value: number) => formatUsd(value, locale.value);
const hint = computed(
  () =>
    span.value &&
    i18n.t(props.ccu.list === 'hangar' ? 'incompatibleCcus.hint' : 'incompatibleCcus.buybackHint', [
      usd(span.value.from.price),
      usd(span.value.to.price),
    ]),
);

const show = () => span.value && openListShortcut(incompatibleCcusShortcut(span.value, ccus.value));
</script>

<template>
  <section v-if="span" class="shm-upgrade-log shm-incompatible-ccus">
    <button
      type="button"
      class="shm-upgrade-log-toggle"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="shm-upgrade-log-chevron" aria-hidden="true">▸</span>
      {{ i18n.t('store.ownedTitle', [usd(span.from.price), usd(span.to.price)]) }}
      <span class="shm-upgrade-log-count">
        {{ i18n.t('store.collidingBadge', [count]) }}
      </span>
    </button>
    <template v-if="open">
      <p class="shm-upgrade-log-note">{{ hint }}</p>
      <p v-if="!ccus.length" class="shm-upgrade-log-note">{{ i18n.t('store.ownedNone') }}</p>
      <template v-else>
        <OwnedCcusTable
          class="shm-incompatible-ccus-table"
          :ccus="ccus"
          :sort="settings.ownedCcuSort"
          @update:sort="(ownedCcuSort) => update({ ownedCcuSort })"
        />
        <!-- My Hangar with just these CCUs, a List Shortcut (#428). -->
        <button type="button" class="shm-button shm-incompatible-ccus-show" @click="show">
          <SvgIcon name="shuttle-space" />
          {{ i18n.t('listShortcut.warbondCollisionsShow') }}
        </button>
      </template>
    </template>
  </section>
</template>

<style scoped>
/* Laid out like "Applied upgrades" (UpgradeLog.vue) and "Base ship", whose classes it shares. */
.shm-upgrade-log {
  margin-top: 8px;
}

.shm-upgrade-log-toggle {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
  color: var(--shm-accent);
  font: inherit;
  text-align: left;
  background: none;
  border: 0;
  cursor: pointer;
}

.shm-upgrade-log-toggle:hover,
.shm-upgrade-log-toggle:focus-visible {
  color: var(--shm-text-strong);
  outline: none;
}

.shm-upgrade-log-chevron {
  display: inline-block;
  transition: transform 0.15s;
}

[aria-expanded='true'] > .shm-upgrade-log-chevron {
  transform: rotate(90deg);
}

.shm-upgrade-log-count {
  color: var(--shm-text-muted);
}

.shm-upgrade-log-note {
  margin: 4px 0 0;
  color: var(--shm-text-muted);
}

.shm-incompatible-ccus-table {
  margin-top: 6px;
}

.shm-incompatible-ccus-show {
  margin-top: 6px;
}

@media (prefers-reduced-motion: reduce) {
  .shm-upgrade-log-chevron {
    transition: none;
  }
}
</style>
