<script setup lang="ts">
import { formatDiscount, formatPercent, formatUsd } from '@/hangar/discount-format';
import { i18n, locale } from '@/i18n';
import { computed } from 'vue';
import type { OwnedCcu } from '../warbond';
import { vTooltip } from '@/shared/tooltip/tooltip';
import SortableTh from '@/shared/components/SortableTh.vue';
import { nextSort } from '@/shared/table-sort';
import {
  OWNED_CCU_SORT_COLUMNS,
  sortOwnedCcus,
  type OwnedCcuColumn,
  type OwnedCcuSort,
} from '../owned-ccu-sort';
// Shared, unscoped styles of the store's tables; a plain import, as `<style src>` of the same file
// in several components breaks the build.
import './store-table.css';

/*
 * The hangar's CCUs in a price range, sortable: "Your CCUs between" of a warbond CCU (#395) and
 * the incompatible CCUs of an expanded CCU in My Hangar and the Buy Back (#672).
 */

const props = defineProps<{
  ccus: readonly OwnedCcu[];
  /** The order of the table, the same for every such table (setting `ownedCcuSort`). */
  sort?: OwnedCcuSort | null;
}>();

const emit = defineEmits<{ 'update:sort': [sort: OwnedCcuSort] }>();

/** A click on a column head: sorts by it, a second click reverses the order. */
const sortBy = (column: OwnedCcuColumn) =>
  emit('update:sort', nextSort(props.sort, column, OWNED_CCU_SORT_COLUMNS[column].first));

const usd = (value: number) => formatUsd(value, locale.value);

/** The CCUs in the chosen order, with their discount as amount and percentage (#395). */
const rows = computed(() =>
  sortOwnedCcus(props.ccus, props.sort).map((ccu) => {
    const shown = ccu.discount && formatDiscount(ccu.discount, locale.value);
    const sign = !ccu.discount?.amount ? '' : shown?.isSurcharge ? '+' : '−';
    return {
      ...ccu,
      shown: shown && {
        ...shown,
        amount: `${sign}${usd(Math.abs(ccu.discount!.amount))}`,
        percent: `${sign}${formatPercent(Math.abs(ccu.discount!.percent), locale.value)}`,
      },
    };
  }),
);
</script>

<template>
  <table class="shm-warbond-table is-small">
    <thead>
      <tr>
        <SortableTh column="ccu" :sort="sort" @sort="sortBy">
          {{ i18n.t('store.colCcu') }}
        </SortableTh>
        <SortableTh column="shipPrices" :sort="sort" numeric @sort="sortBy">
          {{ i18n.t('store.colShipPrices') }}
        </SortableTh>
        <SortableTh column="count" :sort="sort" numeric @sort="sortBy">
          {{ i18n.t('store.colCount') }}
        </SortableTh>
        <SortableTh column="value" :sort="sort" numeric class="shm-value" @sort="sortBy">
          {{ i18n.t('store.colValue') }}
        </SortableTh>
        <SortableTh column="discount" :sort="sort" numeric class="shm-value" @sort="sortBy">
          {{ i18n.t('store.colDiscount') }}
        </SortableTh>
        <SortableTh column="percent" :sort="sort" numeric @sort="sortBy">
          <span
            v-tooltip="i18n.t('store.colDiscountPercentHint')"
            :aria-label="i18n.t('store.colDiscountPercentHint')"
            >{{ i18n.t('store.colDiscountPercent') }}</span
          >
        </SortableTh>
      </tr>
    </thead>
    <tbody>
      <tr v-for="ccu in rows" :key="ccu.ids[0]">
        <td>{{ ccu.from.name }} → {{ ccu.to.name }}</td>
        <td class="is-number is-muted">{{ usd(ccu.from.price) }} → {{ usd(ccu.to.price) }}</td>
        <td class="is-number">{{ ccu.ids.length }}×</td>
        <td class="is-number shm-value">{{ usd(ccu.valueUsd) }}</td>
        <td class="is-number shm-value">
          <span
            v-if="ccu.shown"
            v-tooltip="ccu.shown.title"
            class="shm-discount"
            :class="{ 'is-surcharge': ccu.shown.isSurcharge }"
          >
            {{ ccu.shown.amount }}
          </span>
        </td>
        <td class="is-number">
          <span
            v-if="ccu.shown"
            v-tooltip="ccu.shown.title"
            class="shm-discount"
            :class="{ 'is-surcharge': ccu.shown.isSurcharge }"
          >
            {{ ccu.shown.percent }}
          </span>
        </td>
      </tr>
    </tbody>
  </table>
</template>
