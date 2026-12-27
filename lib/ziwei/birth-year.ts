/**
 * 出生年份的上下限：表单的下拉与校验共用这一处，避免各写字面量。
 *
 * 上限固定 2050，解决原先表单写死 2026 导致 2027-01-01 起当年出生年份无法选择的问题；
 * 用固定常量而非动态「当前年」，保证 SSR 与客户端水合结果完全一致。
 */
export const BIRTH_YEAR_MIN = 1900;
export const BIRTH_YEAR_MAX = 2050;

/** 年份下拉选项：从上限往回排到下限 */
export function birthYearOptions(): number[] {
  return Array.from({ length: BIRTH_YEAR_MAX - BIRTH_YEAR_MIN + 1 }, (_, i) => BIRTH_YEAR_MAX - i);
}

/** 年份是否在合法可选范围内 */
export function isBirthYearInRange(year: number): boolean {
  return Number.isInteger(year) && year >= BIRTH_YEAR_MIN && year <= BIRTH_YEAR_MAX;
}
