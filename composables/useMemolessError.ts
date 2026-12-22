import { MemolessError } from '~/util/memolessSwap';

export function useMemolessError() {
  const { t } = useI18n();

  return {
    getErrorMessage(error: any): string {
      return error instanceof MemolessError ? t(`memoless.errors.${error.code}`, { details: error.details }) : error.message;
    }
  };
}
