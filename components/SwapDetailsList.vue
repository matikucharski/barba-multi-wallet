<script setup lang="ts">
import { secondsToHms } from '~/util/fileUtils';

interface Props {
  estimateExpirationDate?: string | Date,
  outboundFee?: number,
  outboundFeeAssetUnit?: string,
  affiliateFee?: number,
  affiliateFeeAssetUnit?: string,
  percentageOff?: number,
  swapDuration?: number
}
defineProps<Props>();
</script>

<template>
  <div class="flex flex-col w-full">
    <div class="justify-between flex-shrink-0 font-medium rounded-none text-sm gap-x-1.5 p-3 text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-gray-800 focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-primary-500 dark:focus-visible:ring-primary-400 inline-flex items-center border-b border-gray-200 dark:border-gray-700">
      <div class="w-6 h-6 rounded-full bg-primary-500 dark:bg-primary-400 flex items-center justify-center -my-1">
        <UTooltip :text="$t('estimationValidUntil')" :popper="{ placement: 'right' }">
          <UIcon name="i-heroicons-clock" class="w-4 h-4 text-white dark:text-gray-900" />
        </UTooltip>
      </div>
      <span class="truncate hidden sm:inline">{{ $t('estimationValidUntil') }}:</span>
      <span class="truncate">{{ estimateExpirationDate }}</span>
    </div>

    <div class="justify-between flex-shrink-0 font-medium rounded-none text-sm gap-x-1.5 p-3 text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-gray-800 focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-primary-500 dark:focus-visible:ring-primary-400 inline-flex items-center border-b border-gray-200 dark:border-gray-700">
      <div class="w-6 h-6 rounded-full bg-primary-500 dark:bg-primary-400 flex items-center justify-center -my-1">
        <UTooltip :text="$t('outboundFee')" :popper="{ placement: 'right' }">
          <UIcon name="i-heroicons-bolt" class="w-4 h-4 text-white dark:text-gray-900" />
        </UTooltip>
      </div>
      <span class="truncate hidden sm:inline">{{ $t('outboundFee') }}:</span>
      <span class="truncate">{{ outboundFee }} {{ outboundFeeAssetUnit }}</span>
    </div>

    <div class="justify-between flex-shrink-0 font-medium rounded-none text-sm gap-x-1.5 p-3 text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-gray-800 focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-primary-500 dark:focus-visible:ring-primary-400 inline-flex items-center border-b border-gray-200 dark:border-gray-700">
      <div class="w-6 h-6 rounded-full bg-primary-500 dark:bg-primary-400 flex items-center justify-center -my-1">
        <UTooltip :text="$t('affiliateFee')" :popper="{ placement: 'right' }">
          <UIcon name="i-heroicons-currency-dollar" class="w-4 h-4 text-white dark:text-gray-900" />
        </UTooltip>
      </div>
      <span class="truncate hidden sm:inline">{{ $t('affiliateFee') }}:</span>
      <span class="truncate">{{ affiliateFee }} {{ affiliateFeeAssetUnit }}</span>
      <UBadge v-if="percentageOff > 0" color="blue" size="xs">
        {{ percentageOff }}% off
      </UBadge>
    </div>

    <div class="justify-between flex-shrink-0 font-medium rounded-none text-sm gap-x-1.5 p-3 text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-gray-800 focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-primary-500 dark:focus-visible:ring-primary-400 inline-flex items-center border-gray-200 dark:border-gray-700">
      <div class="w-6 h-6 rounded-full bg-primary-500 dark:bg-primary-400 flex items-center justify-center -my-1">
        <UTooltip :text="$t('estimatedSwapDuration')" :popper="{ placement: 'right' }">
          <UIcon name="i-heroicons-clock-solid" class="w-4 h-4 text-white dark:text-gray-900" />
        </UTooltip>
      </div>
      <span class="truncate hidden sm:inline">{{ $t('estimatedSwapDuration') }}:</span>
      <span class="truncate">~ {{ secondsToHms(swapDuration) }}</span>
    </div>
  </div>
</template>

<style scoped>

</style>