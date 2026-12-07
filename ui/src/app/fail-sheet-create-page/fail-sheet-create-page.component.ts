import { AsyncPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, firstValueFrom, map, Observable, of, startWith, switchMap, take } from 'rxjs';
import { FailSheetImpact, FailSheetService, FailSheetStatus } from '../services/fail-sheet.service';
import { FmeaSelectionService } from '../services/fmea-selection.service';
import { NavigationHistoryService } from '../services/navigation-history.service';
import { Subsystem, SubsystemService } from '../services/subsystem.service';

type SubsystemState =
  | { kind: 'loading' }
  | { kind: 'unselected' }
  | { kind: 'loaded'; subsystems: Subsystem[] }
  | { kind: 'error'; message: string };

@Component({
  imports: [AsyncPipe, MatFormFieldModule, MatSelectModule, ReactiveFormsModule, RouterLink],
  selector: 'app-fail-sheet-create-page',
  styleUrl: './fail-sheet-create-page.component.scss',
  templateUrl: './fail-sheet-create-page.component.html',
})
export class FailSheetCreatePageComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly failSheetService = inject(FailSheetService);
  private readonly fmeaSelection = inject(FmeaSelectionService);
  private readonly navigationHistory = inject(NavigationHistoryService);
  private readonly subsystemService = inject(SubsystemService);

  readonly selectedTeamId$ = this.fmeaSelection.selectedTeamId$;
  readonly selectedSeasonId$ = this.fmeaSelection.selectedSeasonId$;
  readonly form = this.formBuilder.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(160)]],
    occurredAt: [this.localDateTimeValue(), Validators.required],
    subsystemIds: this.formBuilder.nonNullable.control<string[]>([]),
    context: ['', Validators.maxLength(1000)],
    observed: ['', [Validators.required, Validators.maxLength(4000)]],
    expected: ['', Validators.maxLength(4000)],
    conditions: ['', Validators.maxLength(2000)],
    impact: this.formBuilder.nonNullable.control<FailSheetImpact | ''>('', Validators.required),
    troubleshooting: ['', Validators.maxLength(4000)],
    suspectedCause: ['', Validators.maxLength(2000)],
    actionsTaken: ['', Validators.maxLength(4000)],
    status: this.formBuilder.nonNullable.control<FailSheetStatus>('unresolved', Validators.required),
  });

  readonly subsystemState$: Observable<SubsystemState> = combineLatest([
    this.selectedTeamId$,
    this.selectedSeasonId$,
  ]).pipe(
    switchMap(([teamId, seasonId]) => {
      if (!teamId || !seasonId) return of<SubsystemState>({ kind: 'unselected' });

      return this.subsystemService.getSubsystemsForTeam(teamId).pipe(
        map(subsystems => ({
          kind: 'loaded',
          subsystems: subsystems.filter(subsystem => subsystem.seasonId === seasonId),
        }) as const),
        catchError((error: unknown) => of<SubsystemState>({
          kind: 'error',
          message: error instanceof Error ? error.message : 'Unable to load subsystems.',
        })),
        startWith<SubsystemState>({ kind: 'loading' }),
      );
    }),
  );

  submitting = false;
  submissionError = '';

  toggleSubsystem(subsystemId: string, event: Event): void {
    const checkbox = event.currentTarget;
    if (!(checkbox instanceof HTMLInputElement)) {
      throw new Error('Subsystem selection must be changed with a checkbox.');
    }

    const selectedIds = this.form.controls.subsystemIds.value;
    const nextSelectedIds = checkbox.checked
      ? [...new Set([...selectedIds, subsystemId])]
      : selectedIds.filter(id => id !== subsystemId);
    this.form.controls.subsystemIds.setValue(nextSelectedIds);
  }

  async onSubmit(): Promise<void> {
    if (this.form.invalid || this.submitting) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    if (!value.impact) return;

    this.submitting = true;
    this.submissionError = '';
    try {
      const [teamId, seasonId] = await firstValueFrom(combineLatest([
        this.selectedTeamId$,
        this.selectedSeasonId$,
      ]).pipe(take(1)));
      if (!teamId || !seasonId) {
        this.submissionError = 'Select a team and season before saving a fail sheet.';
        return;
      }

      await firstValueFrom(this.failSheetService.createFailSheet({
        teamId,
        seasonId,
        title: value.title.trim(),
        occurredAt: new Date(value.occurredAt).toISOString(),
        subsystemIds: value.subsystemIds,
        context: value.context.trim(),
        observed: value.observed.trim(),
        expected: value.expected.trim(),
        conditions: value.conditions.trim(),
        impact: value.impact,
        troubleshooting: value.troubleshooting.trim(),
        suspectedCause: value.suspectedCause.trim(),
        actionsTaken: value.actionsTaken.trim(),
        status: value.status,
      }));
      await this.navigationHistory.navigateReplacingCurrent('/fail-sheets');
    } catch (error) {
      this.submissionError = error instanceof Error ? error.message : 'Unable to save this fail sheet.';
    } finally {
      this.submitting = false;
    }
  }

  private localDateTimeValue(): string {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  }
}
