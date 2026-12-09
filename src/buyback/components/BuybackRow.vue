<script setup lang="ts">
import PackCards from '@/hangar/components/PackCards.vue';
import PackTiles from '@/hangar/components/PackTiles.vue';
import PackTitle from '@/hangar/components/PackTitle.vue';
import { logError, reasonOf } from '@/errors/error-log';
import ExternalLinks from '@/hangar/components/ExternalLinks.vue';
import OrderInfo from '@/orders/OrderInfo.vue';
import { insuranceLabel } from '@/hangar/insurance';
import { kindIcon } from '@/hangar/pledge-kind';
import { isRewardTitle } from '@/hangar/rewards';
import SvgIcon from '@/icons/SvgIcon.vue';
import { buybackHref } from '@/hangar/route';
import { useDemoContext } from '@/demo/use-demo';
import { formatUsd } from '@/hangar/discount-format';
import { i18n, locale } from '@/i18n';
import type { BuybackLinkMode } from '@/settings/settings';
import { computed, inject, ref, watch } from 'vue';
import type { BuybackView } from '../buyback-view';
import { addBuybackToCart, CartError, openRsiCart } from '../cart';
import { loadBuybackDetails } from '../sync-buyback';
import { giftableHint } from '../giftable-hint';
import { GIFTING_FAQ_URL } from '@/config';
import { vTooltip } from '@/shared/tooltip/tooltip';
import { WATCHLIST_ROW } from '@/watchlists/watchlist-row';
import WatchlistBadge from '@/watchlists/components/WatchlistBadge.vue';
import WatchlistPicker from '@/watchlists/components/WatchlistPicker.vue';
import { itemKey } from '@/watchlists/watchlists';
import PriceIncreaseBadge from '@/price-increases/components/PriceIncreaseBadge.vue';
import IncompatibleCcus from '@/ccu-consultant/components/IncompatibleCcus.vue';

const props = defineProps<{
  pledge: BuybackView;
  /** Set while this is the only pledge in the list: it then opens on its own. */
  autoExpand?: boolean;
  /** What "Show in Buy Back" opens (see the settings). */
  linkMode: BuybackLinkMode;
}>();
/** In a watchlist (#467): its details offer to remove the pledge from it. */
const watchlistRow = inject(WATCHLIST_ROW, null);
const watchSelect = watchlistRow?.select;
const watchRef = computed(() => ({ kind: 'buyback' as const, pledgeId: props.pledge.id }));
const selected = computed(() => !!watchSelect?.has(watchRef.value));
/** The pledge on watchlists (#468): its key, and what an entry of it remembers. */
const watchItem = computed(() => ({
  kind: 'buyback' as const,
  pledgeId: props.pledge.id,
  name: props.pledge.title,
  ...(props.pledge.price && { value: props.pledge.price.amount }),
}));
const watchKeys = computed(() => [itemKey(watchItem.value)]);

/** RSI's way of writing a value, as "My Hangar" shows it: "$1,234.50 USD". */
const RSI_USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** What buying it back costs, with where the price comes from (#185). */
const price = computed(() => {
  const value = props.pledge.price;
  if (!value) return undefined;
  return {
    text: `${RSI_USD.format(value.amount)} USD`,
    hint: i18n.t(`buyback.price.${value.source}`),
  };
});

/** Why RSI can't sell it again (#207): its CCU's ships at today's prices. */
const unavailableHint = computed(() => {
  const reason = props.pledge.unavailable;
  if (!reason) return undefined;
  const usd = (value: number) => formatUsd(value, locale.value);
  return i18n.t('buyback.unavailableHint', [
    reason.from.name,
    usd(reason.from.msrp),
    reason.to.name,
    usd(reason.to.msrp),
  ]);
});

const expanded = ref(!!props.autoExpand);
// Only rows opened automatically close again automatically; a manual toggle is kept.
let openedAutomatically = expanded.value;
watch(
  () => props.autoExpand,
  (autoExpand) => {
    if (autoExpand && !expanded.value) {
      expanded.value = true;
      openedAutomatically = true;
    } else if (!autoExpand && openedAutomatically) {
      expanded.value = false;
      openedAutomatically = false;
    }
  },
);
const toggle = () => {
  expanded.value = !expanded.value;
  openedAutomatically = false;
};

// No price from the catalog (an item the store doesn't sell any more): its buy back page has it,
// read once when the row is opened (#185). The same for a pledge whose page couldn't be read
// during the sync (#334). Not for made-up demo pledges.
const loadingPrice = ref(false);
watch(
  expanded,
  async (open) => {
    const { pledge } = props;
    const needsPrice = !pledge.price && !pledge.priceRead && !pledge.isCcu;
    if (!open || pledge.displayId || !(needsPrice || pledge.detailsFailed)) return;
    loadingPrice.value = true;
    await loadBuybackDetails(pledge.id);
    loadingPrice.value = false;
  },
  { immediate: true },
);

// The manager lives on the hangar page; buyback links keep its locale prefix.
const pathname = location.pathname;
const demo = useDemoContext();
const buybackLink = computed(() =>
  props.linkMode === 'single'
    ? {
        // One pledge per page: its page number is its position in the list.
        href: buybackHref(pathname, props.pledge.position + 1, props.pledge.id, 1),
        text: i18n.t('buyback.showSingleInBuyback'),
      }
    : {
        href: buybackHref(pathname, props.pledge.page, props.pledge.id),
        text: i18n.t('buyback.showInBuyback', [props.pledge.page]),
      },
);

const addingToCart = ref(false);
const cartError = ref<string>();
async function addToCart() {
  // The demo is for screenshots: nothing goes into the real cart.
  if (addingToCart.value || demo.value) return;
  addingToCart.value = true;
  cartError.value = undefined;
  try {
    await addBuybackToCart(props.pledge);
    // Still within the click's user activation for the popup blocker; if blocked, open it here.
    openRsiCart();
  } catch (error) {
    console.error('[star-citizen-hangar-manager] Adding to cart failed', error);
    void logError(
      'BB-CART-FAIL',
      `Buy back pledge #${props.pledge.id} "${props.pledge.title}" (contains ` +
        `"${props.pledge.contained}") into the cart: ${reasonOf(error)}`,
      { error },
    );
    cartError.value =
      error instanceof CartError && error.reason === 'notFound'
        ? i18n.t('buyback.cartNotFound')
        : i18n.t('buyback.cartFailed', [error instanceof Error ? error.message : String(error)]);
  } finally {
    addingToCart.value = false;
  }
}

/** The icon of the pledge's kind, on the row's image; the buy back recognizes rewards by name. */
const kind = computed(() =>
  kindIcon({ ...props.pledge, isReward: isRewardTitle(props.pledge.title) }),
);
</script>

<template>
  <div class="shm-row" :class="{ 'is-expanded': expanded, 'is-selected': selected }">
    <!-- On a watchlist: selected there, e.g. to remove it from the list (#620). -->
    <button
      v-if="watchSelect"
      type="button"
      role="checkbox"
      class="shm-select-toggle"
      :aria-checked="selected"
      :aria-label="i18n.t('pledge.select', [pledge.title])"
      @click="watchSelect.set([watchRef], !selected)"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M4.5 8.2l2.3 2.3 4.7-4.9" />
      </svg>
    </button>
    <!-- Clicking anywhere toggles the details; the chevron button makes it keyboard accessible. -->
    <div class="shm-row-summary" @click="toggle">
      <span class="shm-thumb">
        <!-- A pack's ships fanned out like cards (#515). -->
        <PackCards v-if="pledge.pack" :ships="pledge.pack" />
        <img
          v-else-if="pledge.image"
          :src="pledge.image"
          alt=""
          loading="lazy"
          decoding="async"
          width="128"
          height="72"
        />
        <!-- The kind of item (ship, CCU, paint, …) as a badge on the image. -->
        <span v-if="kind" class="shm-row-kind"><SvgIcon :name="kind" /></span>
      </span>

      <span class="shm-main">
        <!-- A pack (#515): its ships as the title, with their count; the pledge's name below. -->
        <template v-if="pledge.pack">
          <PackTitle :ships="pledge.pack" />
          <span class="shm-original">{{ pledge.title }}</span>
        </template>
        <span v-else class="shm-title">{{ pledge.title }}</span>
        <span v-if="pledge.ships.length && !pledge.pack" class="shm-ships">
          {{ i18n.t('pledge.shipsLabel') }}
          <template v-for="(ship, index) in pledge.ships" :key="ship.name">
            <span class="shm-ship">{{ ship.name }}</span
            ><template v-if="index < pledge.ships.length - 1">, </template>
          </template>
        </span>
        <span v-else-if="pledge.contained && !pledge.pack" class="shm-original">
          {{ i18n.t('buyback.contains', [pledge.contained]) }}
        </span>
        <span class="shm-meta">
          <span class="shm-pledge-id">#{{ pledge.displayId ?? pledge.id }}</span>
          <span v-if="price" v-tooltip="price.hint" class="shm-value">{{ price.text }}</span>
          <span v-else-if="loadingPrice" class="shm-value is-loading">
            {{ i18n.t('buyback.priceLoading') }}
          </span>
          <span v-if="pledge.reclaimedAt">
            {{ i18n.t('buyback.reclaimed', [pledge.reclaimedAt]) }}
          </span>
        </span>
        <span v-if="cartError" class="shm-cart-error" role="alert">{{ cartError }}</span>
      </span>

      <span class="shm-badges">
        <WatchlistBadge :item-keys="watchKeys" />
        <PriceIncreaseBadge
          v-if="pledge.priceIncrease || pledge.ccuPriceChange"
          :match="pledge.priceIncrease"
          :ccu="pledge.ccuPriceChange"
          place="buyback"
        />
        <span
          v-if="pledge.insurance"
          v-tooltip="i18n.t('insurance.badgeTitle')"
          class="shm-badge is-insurance"
          :class="{ 'is-lti': pledge.insurance.lifetime }"
        >
          {{ insuranceLabel(pledge.insurance) }}
        </span>
        <span
          v-if="unavailableHint"
          v-tooltip="unavailableHint"
          class="shm-badge is-unavailable"
          tabindex="0"
        >
          {{ i18n.t('buyback.unavailable') }}
        </span>
        <span
          v-if="pledge.isProbablyGiftable"
          v-tooltip="giftableHint"
          class="shm-badge is-giftable"
        >
          {{ i18n.t('filter.probablyGiftable') }}
        </span>
      </span>

      <button
        v-tooltip="i18n.t('pledge.toggleDetails')"
        type="button"
        class="shm-chevron"
        :aria-expanded="expanded"
        :aria-label="i18n.t('pledge.toggleDetails')"
        @click.stop="toggle"
      >
        <SvgIcon name="chevron-right" />
      </button>
    </div>

    <!-- Two columns like the row above: RSI's original and the cart under the image, then the rest. -->
    <div v-if="expanded" class="shm-details">
      <!-- In the demo the link would reveal the real pledge id: it stays inert. -->
      <div class="shm-details-side">
        <a
          class="shm-button shm-origin-button"
          :href="demo ? '#' : buybackLink.href"
          @click="demo && $event.preventDefault()"
        >
          {{ buybackLink.text }}
        </a>
        <button
          v-tooltip="unavailableHint ?? i18n.t('buyback.addToCart')"
          type="button"
          class="shm-button shm-origin-button shm-cart-button"
          :class="{ 'is-busy': addingToCart }"
          :disabled="addingToCart || !!unavailableHint"
          @click="addToCart"
        >
          <SvgIcon name="basket-shopping" />
          {{ i18n.t('buyback.toCart') }}
        </button>
        <button
          v-if="watchlistRow"
          type="button"
          class="shm-button shm-origin-button shm-watchlist-remove"
          @click="watchlistRow.remove({ kind: 'buyback', pledgeId: pledge.id })"
        >
          <SvgIcon name="xmark" />
          {{ i18n.t('watchlists.remove') }}
        </button>
      </div>
      <div class="shm-details-main">
        <OrderInfo v-if="pledge.order" :order="pledge.order" />
        <p v-if="pledge.isProbablyGiftable" class="shm-hint">
          {{ giftableHint }}
          <a
            class="shm-hint-link"
            :href="GIFTING_FAQ_URL"
            target="_blank"
            rel="noopener noreferrer"
            @click.stop
          >
            {{ i18n.t('gift.faqLink') }}
          </a>
        </p>
        <p v-if="pledge.detailsFailed" class="shm-hint">{{ i18n.t('buyback.detailsFailed') }}</p>
        <PackTiles v-if="pledge.pack" :ships="pledge.pack" />
        <ul v-if="pledge.items.length" class="shm-items">
          <li v-for="(item, index) in pledge.items" :key="index">
            <span class="shm-item-title">{{ item }}</span>
          </li>
        </ul>
        <p v-else class="shm-hint">{{ i18n.t('buyback.contains', [pledge.contained]) }}</p>
        <!-- The hangar's CCUs it couldn't be chained with once bought back (#672). -->
        <IncompatibleCcus v-if="pledge.isCcu" :ccu="{ list: 'buyback', pledge }" />
        <ExternalLinks :ships="pledge.ships" />
        <WatchlistPicker :item="watchItem" />
      </div>
    </div>
  </div>
</template>

<style src="@/hangar/components/row.css"></style>
