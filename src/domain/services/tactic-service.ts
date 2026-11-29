import { TacticRepository } from "../adapters/m4-repositories";
import { TeamRepository } from "../adapters/repositories";
import { LIBRARY_TACTIC_PLAY_BY_KEY } from "../data/handball-library";
import { DomainError } from "../errors";
import {
  canManageTacticsAndTraining,
  canViewTeam,
  isTeamCoachingStaff,
  ViewerContext,
} from "../policies/rbac";
import {
  CreateTacticPlaySchema,
  TacticPlayDTO,
  UpdateTacticPlaySchema,
} from "../schemas/tactic";
import { AdoptLibraryTacticPlaySchema } from "../schemas/training-library";

export class TacticService {
  constructor(
    private readonly teams: TeamRepository,
    private readonly tactics: TacticRepository
  ) {}

  async listPlays(
    viewer: ViewerContext,
    teamId: string
  ): Promise<TacticPlayDTO[]> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canViewTeam(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf das Playbook.");
    }

    const coachingStaff = isTeamCoachingStaff(viewer, team.id, team.clubId);
    // Spieler, Eltern, Betreuer und Helfer sehen ausschließlich freigegebene Spielzüge
    return this.tactics.listByTeam(team.id, !coachingStaff);
  }

  async getPlay(
    viewer: ViewerContext,
    teamId: string,
    playId: string
  ): Promise<TacticPlayDTO> {
    const play = await this.tactics.findById(playId);
    if (!play || play.teamId !== teamId) {
      throw DomainError.notFound("Spielzug nicht gefunden.");
    }
    if (!canViewTeam(viewer, play.teamId, play.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diesen Spielzug.");
    }
    const coachingStaff = isTeamCoachingStaff(viewer, play.teamId, play.clubId);
    if (!coachingStaff && !play.isSharedWithTeam) {
      throw DomainError.forbidden(
        "Dieser Spielzug ist noch nicht für die Mannschaft freigegeben."
      );
    }
    return play;
  }

  async createPlay(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<TacticPlayDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Spielzüge anlegen."
      );
    }

    const parsed = CreateTacticPlaySchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Spielzug-Daten.",
        parsed.error.flatten().fieldErrors
      );
    }

    return this.tactics.create(team.clubId, team.id, viewer.userId, parsed.data);
  }

  async updatePlay(
    viewer: ViewerContext,
    teamId: string,
    playId: string,
    rawInput: unknown
  ): Promise<TacticPlayDTO> {
    const play = await this.tactics.findById(playId);
    if (!play || play.teamId !== teamId) {
      throw DomainError.notFound("Spielzug nicht gefunden.");
    }
    if (!canManageTacticsAndTraining(viewer, play.teamId, play.clubId)) {
      throw DomainError.forbidden("Keine Berechtigung zum Bearbeiten.");
    }

    const parsed = UpdateTacticPlaySchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Spielzug-Daten.",
        parsed.error.flatten().fieldErrors
      );
    }

    return this.tactics.update(playId, parsed.data);
  }

  async deletePlay(
    viewer: ViewerContext,
    teamId: string,
    playId: string
  ): Promise<void> {
    const play = await this.tactics.findById(playId);
    if (!play || play.teamId !== teamId) {
      throw DomainError.notFound("Spielzug nicht gefunden.");
    }
    if (!canManageTacticsAndTraining(viewer, play.teamId, play.clubId)) {
      throw DomainError.forbidden("Keine Berechtigung zum Löschen.");
    }
    await this.tactics.delete(playId);
  }

  /**
   * Übernimmt eine kuratierte Handball-Playbook-Vorlage per 1 Klick als
   * editierbaren Spielzug ins Team-Playbook (idempotent über `catalogKey`,
   * optional erzwingbar mit `forceCopy: true`).
   */
  async adoptLibraryPlay(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<{ play: TacticPlayDTO; alreadyExisted: boolean }> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Playbook-Vorlagen übernehmen."
      );
    }

    const parsed = AdoptLibraryTacticPlaySchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Playbook-Vorlagenanfrage.",
        parsed.error.flatten().fieldErrors
      );
    }

    const template = LIBRARY_TACTIC_PLAY_BY_KEY.get(parsed.data.catalogKey);
    if (!template) {
      throw DomainError.notFound("Playbook-Vorlage nicht gefunden.");
    }

    const existing = await this.tactics.listByTeam(team.id, false);
    const match = existing.find(
      (p) =>
        p.catalogKey === template.catalogKey ||
        p.title.trim().toLowerCase() === template.title.trim().toLowerCase()
    );

    if (match && !parsed.data.forceCopy) {
      return { play: match, alreadyExisted: true };
    }

    const title =
      match && parsed.data.forceCopy
        ? `${template.title} (Kopie)`.slice(0, 120)
        : template.title;

    const description = [
      template.description,
      template.coachingPoints
        ? `Coaching-Hinweise: ${template.coachingPoints}`
        : null,
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 1000);

    const created = await this.tactics.create(
      team.clubId,
      team.id,
      viewer.userId,
      {
        title,
        description,
        category: template.category,
        courtMode: template.courtMode,
        boardData: template.boardData,
        tags: [...template.tags],
        isSharedWithTeam: false,
        catalogKey: template.catalogKey,
      }
    );

    return { play: created, alreadyExisted: false };
  }
}
