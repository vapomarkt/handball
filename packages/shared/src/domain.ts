/**
 * Single source of truth: re-exports the framework-free domain layer of the
 * web/core app (pure TypeScript + Zod, guarded by tests/unit/architecture-purity.test.ts).
 *
 * Core development keeps editing `src/domain/**` as usual – web and mobile
 * automatically share the same schemas, enums and DTO types.
 */
export * from "../../../src/domain/avatar";
export * from "../../../src/domain/date-time";
export * from "../../../src/domain/schemas/handball";
export * from "../../../src/domain/schemas/event";
export * from "../../../src/domain/schemas/member";
export * from "../../../src/domain/schemas/invite";
export * from "../../../src/domain/schemas/community";
export * from "../../../src/domain/schemas/carpool";
export * from "../../../src/domain/schemas/duty";
export * from "../../../src/domain/schemas/tactic";
export * from "../../../src/domain/schemas/league-catalog";
export * from "../../../src/domain/schemas/jersey-set";
export * from "../../../src/domain/schemas/onboarding-state";
export * from "../../../src/domain/schemas/phone";
export * from "../../../src/domain/services/onboarding-state-service";
export * from "../../../src/domain/services/player-dashboard";
export * from "../../../src/domain/services/role-dashboard";
export type {
  LeagueSyncChangeLogDTO,
  SyncChangeType,
} from "../../../src/domain/schemas/league";
export { formatCentsEur } from "../../../src/domain/services/cashbox-service";
export * from "../../../src/domain/schemas/buffet";
export * from "../../../src/domain/services/buffet-presets";
export * from "../../../src/domain/schemas/training";
export * from "../../../src/domain/schemas/training-library";
export * from "../../../src/domain/services/training-helpers";
export {
  buildInviteShareText,
  formatShortCode,
  formatTeamClubLabel,
  normalizeInviteLookup,
  type InviteShareTextParams,
} from "../../../src/domain/services/invite-service";
export * from "../../../src/domain/schemas/calendar";
export * from "../../../src/domain/services/matomo-analytics";
export * from "../../../src/domain/services/availability-helpers";
export * from "../../../src/domain/schemas/competition";
export * from "../../../src/domain/schemas/standings";
export {
  computeHeadToHeadHint,
  findStandingRowForOpponent,
  formatClubStandingsClipboardSummary,
  isYouthNoTableAgeGroup,
} from "../../../src/domain/services/standings-service";



