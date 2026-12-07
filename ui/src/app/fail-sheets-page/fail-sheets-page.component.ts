import { AsyncPipe, DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, map, Observable, of, shareReplay, startWith, switchMap } from 'rxjs';
import { FailSheet, FailSheetService } from '../services/fail-sheet.service';
import { FmeaSelectionService } from '../services/fmea-selection.service';

type FailSheetsState =
  | { kind: 'selection-required' }
  | { kind: 'loading' }
  | { kind: 'loaded'; entries: FailSheet[] }
  | { kind: 'error'; message: string };

@Component({
  imports: [AsyncPipe, DatePipe, RouterLink],
  selector: 'app-fail-sheets-page',
  styleUrl: './fail-sheets-page.component.scss',
  templateUrl: './fail-sheets-page.component.html',
})
export class FailSheetsPageComponent {
  private readonly failSheetService = inject(FailSheetService);
  private readonly fmeaSelection = inject(FmeaSelectionService);

  readonly selectedTeamId$ = this.fmeaSelection.selectedTeamId$;
  readonly selectedSeasonId$ = this.fmeaSelection.selectedSeasonId$;

  readonly state$: Observable<FailSheetsState> = combineLatest([
    this.selectedTeamId$,
    this.selectedSeasonId$,
    this.failSheetService.failSheetsChanged$.pipe(startWith(undefined)),
  ]).pipe(
    switchMap(([teamId, seasonId]) => {
      if (!teamId || !seasonId) return of<FailSheetsState>({ kind: 'selection-required' });

      return this.failSheetService.getFailSheets(teamId, seasonId).pipe(
        map(entries => ({ kind: 'loaded', entries }) as const),
        catchError((error: unknown) => of<FailSheetsState>({
          kind: 'error',
          message: error instanceof Error ? error.message : 'Unable to load fail sheets.',
        })),
        startWith<FailSheetsState>({ kind: 'loading' }),
      );
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  impactLabel(impact: FailSheet['impact']): string {
    switch (impact) {
      case 'stopped': return 'Stopped operation';
      case 'degraded': return 'Reduced / unreliable';
      case 'no_robot_impact': return 'No obvious impact';
    }
  }

  statusLabel(status: FailSheet['status']): string {
    switch (status) {
      case 'unresolved': return 'Unresolved';
      case 'temporary_fix': return 'Temporary fix';
      case 'resolved': return 'Resolved';
    }
  }

  subsystemLabels(entry: FailSheet): string[] {
    const names = entry.subsystemNames?.length
      ? entry.subsystemNames
      : entry.subsystemName
        ? [entry.subsystemName]
        : entry.otherArea
          ? [entry.otherArea]
          : [];
    return names.length ? names : ['Component not identified'];
  }
}
