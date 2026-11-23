import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { Season, SeasonService } from '../services/season.service';
import { Team, TeamService } from '../services/team.service';
import { DeleteSeasonDialogComponent } from './delete-season-dialog.component';
import { DeleteTeamDialogComponent } from './delete-team-dialog.component';

@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-teams-seasons-page',
  styleUrl: './teams-seasons-page.component.scss',
  templateUrl: './teams-seasons-page.component.html',
})
export class TeamsSeasonsPageComponent implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly teamService = inject(TeamService);
  private readonly seasonService = inject(SeasonService);
  private readonly dialog = inject(MatDialog);

  readonly teams = signal<Team[]>([]);
  readonly seasons = signal<Season[]>([]);
  readonly editingTeamId = signal<string | null>(null);
  readonly editingSeasonId = signal<string | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly confirmingDelete = signal(false);
  readonly deleting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly teamForm = this.formBuilder.nonNullable.group({
    program: this.formBuilder.nonNullable.control<Team['program']>('frc'),
    teamNumber: this.formBuilder.nonNullable.control<number | null>(null, [
      Validators.required,
      Validators.min(1),
      Validators.pattern(/^[1-9]\d*$/),
    ]),
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
  });

  readonly seasonForm = this.formBuilder.nonNullable.group({
    program: this.formBuilder.nonNullable.control<Season['program']>('frc'),
    name: ['', [Validators.required, Validators.pattern(/\S/)]],
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      const [teams, seasons] = await Promise.all([
        firstValueFrom(this.teamService.getAllTeams()),
        firstValueFrom(this.seasonService.getAllSeasons()),
      ]);
      this.teams.set(this.sortTeams(teams));
      this.seasons.set(this.sortSeasons(seasons));
    } catch (error) {
      this.errorMessage.set(this.errorText(error, 'Unable to load teams and seasons.'));
    } finally {
      this.loading.set(false);
    }
  }

  editTeam(team: Team): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.editingTeamId.set(team.id);
    this.teamForm.setValue({
      program: team.program,
      teamNumber: team.num,
      name: team.name,
    });
  }

  cancelTeamEdit(): void {
    this.editingTeamId.set(null);
    this.teamForm.reset({ program: 'frc', teamNumber: null, name: '' });
  }

  async saveTeam(): Promise<void> {
    if (this.teamForm.invalid || this.saving()) {
      this.teamForm.markAllAsTouched();
      return;
    }
    const formValue = this.teamForm.getRawValue();
    if (formValue.teamNumber === null) {
      this.teamForm.controls.teamNumber.markAsTouched();
      return;
    }
    this.saving.set(true);
    this.clearMessages();
    try {
      const editingId = this.editingTeamId();
      const team = editingId
        ? await firstValueFrom(this.teamService.updateTeam(editingId, {
            program: formValue.program,
            teamNumber: formValue.teamNumber,
            name: formValue.name.trim(),
          }))
        : await firstValueFrom(this.teamService.createTeam({
            program: formValue.program,
            teamNumber: formValue.teamNumber,
            name: formValue.name.trim(),
          }));
      this.teams.update(teams => this.sortTeams([
        ...teams.filter(existing => existing.id !== team.id),
        team,
      ]));
      this.successMessage.set(editingId ? 'Team updated.' : 'Team created.');
      if (editingId) {
        this.cancelTeamEdit();
      } else {
        this.teamForm.reset({ program: formValue.program, teamNumber: null, name: '' });
      }
    } catch (error) {
      this.errorMessage.set(this.errorText(error, 'Unable to save team.'));
    } finally {
      this.saving.set(false);
    }
  }

  async deleteTeam(team: Team): Promise<void> {
    if (this.saving() || this.confirmingDelete() || this.deleting()) {
      return;
    }
    this.confirmingDelete.set(true);
    this.clearMessages();
    try {
      const confirmed = await firstValueFrom(this.dialog.open(DeleteTeamDialogComponent, {
        data: { teamLabel: `${team.program.toUpperCase()} ${team.num} - ${team.name}` },
        panelClass: 'fmea-confirmation-dialog',
        backdropClass: 'fmea-confirmation-backdrop',
        width: '440px',
        maxWidth: 'calc(100vw - 32px)',
      }).afterClosed());
      if (!confirmed) {
        return;
      }
      this.deleting.set(true);
      await firstValueFrom(this.teamService.deleteTeam(team.id));
      this.teams.update(teams => teams.filter(existing => existing.id !== team.id));
      if (this.editingTeamId() === team.id) {
        this.cancelTeamEdit();
      }
      this.successMessage.set('Team deleted.');
    } catch (error) {
      this.errorMessage.set(this.errorText(error, 'Unable to delete team.'));
    } finally {
      this.confirmingDelete.set(false);
      this.deleting.set(false);
    }
  }

  editSeason(season: Season): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.editingSeasonId.set(season.id);
    this.seasonForm.setValue({ program: season.program, name: season.name });
  }

  cancelSeasonEdit(): void {
    this.editingSeasonId.set(null);
    this.seasonForm.reset({ program: 'frc', name: '' });
  }

  async saveSeason(): Promise<void> {
    if (this.seasonForm.invalid || this.saving()) {
      this.seasonForm.markAllAsTouched();
      return;
    }
    const formValue = this.seasonForm.getRawValue();
    this.saving.set(true);
    this.clearMessages();
    try {
      const editingId = this.editingSeasonId();
      const season = editingId
        ? await firstValueFrom(this.seasonService.updateSeason(editingId, {
            program: formValue.program,
            name: formValue.name.trim(),
          }))
        : await firstValueFrom(this.seasonService.createSeason({
            program: formValue.program,
            name: formValue.name.trim(),
          }));
      this.seasons.update(seasons => this.sortSeasons([
        ...seasons.filter(existing => existing.id !== season.id),
        season,
      ]));
      this.successMessage.set(editingId ? 'Season updated.' : 'Season created.');
      if (editingId) {
        this.cancelSeasonEdit();
      } else {
        this.seasonForm.reset({ program: formValue.program, name: '' });
      }
    } catch (error) {
      this.errorMessage.set(this.errorText(error, 'Unable to save season.'));
    } finally {
      this.saving.set(false);
    }
  }

  async deleteSeason(season: Season): Promise<void> {
    if (this.saving() || this.confirmingDelete() || this.deleting()) {
      return;
    }
    this.confirmingDelete.set(true);
    this.clearMessages();
    try {
      const confirmed = await firstValueFrom(this.dialog.open(DeleteSeasonDialogComponent, {
        data: { seasonName: season.name },
        panelClass: 'fmea-confirmation-dialog',
        backdropClass: 'fmea-confirmation-backdrop',
        width: '440px',
        maxWidth: 'calc(100vw - 32px)',
      }).afterClosed());
      if (!confirmed) {
        return;
      }
      this.deleting.set(true);
      await firstValueFrom(this.seasonService.deleteSeason(season.id));
      this.seasons.update(seasons => seasons.filter(existing => existing.id !== season.id));
      if (this.editingSeasonId() === season.id) {
        this.cancelSeasonEdit();
      }
      this.successMessage.set('Season deleted.');
    } catch (error) {
      this.errorMessage.set(this.errorText(error, 'Unable to delete season.'));
    } finally {
      this.confirmingDelete.set(false);
      this.deleting.set(false);
    }
  }

  private clearMessages(): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
  }

  private sortTeams(teams: Team[]): Team[] {
    return [...teams].sort((left, right) =>
      left.program.localeCompare(right.program) || left.num - right.num,
    );
  }

  private sortSeasons(seasons: Season[]): Season[] {
    return [...seasons].sort((left, right) =>
      left.program.localeCompare(right.program) || left.name.localeCompare(right.name),
    );
  }

  private errorText(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
  }
}
