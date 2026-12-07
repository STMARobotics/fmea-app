import { AsyncPipe, DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { catchError, distinctUntilChanged, firstValueFrom, map, Observable, of, startWith, switchMap } from 'rxjs';
import {
  FailSheet,
  FailSheetImpact,
  FailSheetService,
  FailSheetStatus,
} from '../services/fail-sheet.service';
import { NavigationHistoryService } from '../services/navigation-history.service';
import { Subsystem, SubsystemService } from '../services/subsystem.service';

type DetailState =
  | { kind: 'loading' }
  | { kind: 'loaded'; entry: FailSheet; subsystems: Subsystem[] }
  | { kind: 'error'; message: string };

@Component({
  imports: [AsyncPipe, DatePipe, MatFormFieldModule, MatSelectModule, ReactiveFormsModule],
  selector: 'app-fail-sheet-detail-page',
  styleUrl: './fail-sheet-detail-page.component.scss',
  templateUrl: './fail-sheet-detail-page.component.html',
})
export class FailSheetDetailPageComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly failSheetService = inject(FailSheetService);
  private readonly navigationHistory = inject(NavigationHistoryService);
  private readonly subsystemService = inject(SubsystemService);

  readonly form = this.formBuilder.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(160)]],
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

  editing = false;
  saving = false;
  submissionError = '';
  private updatedEntry: FailSheet | null = null;

  readonly detailState$: Observable<DetailState> = this.route.paramMap.pipe(
    map(params => params.get('failSheetId')),
    distinctUntilChanged(),
    switchMap(id => {
      if (!id) return of<DetailState>({ kind: 'error', message: 'No fail sheet was specified.' });

      return this.failSheetService.getFailSheet(id).pipe(
        switchMap(entry => this.subsystemService.getSubsystemsForTeam(entry.teamId).pipe(
          map(subsystems => ({
            kind: 'loaded',
            entry,
            subsystems: subsystems
              .filter(subsystem => subsystem.seasonId === entry.seasonId)
              .sort((left, right) => left.name.localeCompare(right.name)),
          }) as const),
        )),
        catchError((error: unknown) => of<DetailState>({
          kind: 'error',
          message: error instanceof Error ? error.message : 'Unable to load this fail sheet.',
        })),
        startWith<DetailState>({ kind: 'loading' }),
      );
    }),
  );

  currentEntry(entry: FailSheet): FailSheet {
    return this.updatedEntry?.id === entry.id ? this.updatedEntry : entry;
  }

  impactLabel(impact: FailSheetImpact): string {
    switch (impact) {
      case 'stopped': return 'Stopped operation';
      case 'degraded': return 'Reduced or unreliable operation';
      case 'no_robot_impact': return 'No obvious robot impact';
    }
  }

  statusLabel(status: FailSheetStatus): string {
    switch (status) {
      case 'unresolved': return 'Still unresolved';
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
    return names.length ? names : ['N/A'];
  }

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

  goBack(): void {
    this.navigationHistory.navigateBack('/fail-sheets');
  }

  startEditing(entry: FailSheet): void {
    const current = this.currentEntry(entry);
    const subsystemIds = current.subsystemIds?.length
      ? current.subsystemIds
      : current.subsystemId
        ? [current.subsystemId]
        : [];
    this.form.reset({
      title: current.title,
      subsystemIds,
      context: current.context ?? '',
      observed: current.observed,
      expected: current.expected ?? '',
      conditions: current.conditions ?? '',
      impact: current.impact,
      troubleshooting: current.troubleshooting ?? '',
      suspectedCause: current.suspectedCause ?? '',
      actionsTaken: current.actionsTaken ?? '',
      status: current.status,
    });
    this.submissionError = '';
    this.editing = true;
  }

  cancelEditing(entry: FailSheet): void {
    this.startEditing(entry);
    this.editing = false;
    this.submissionError = '';
  }

  async saveChanges(entry: FailSheet): Promise<void> {
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    if (!value.impact) return;

    this.saving = true;
    this.submissionError = '';
    try {
      this.updatedEntry = await firstValueFrom(this.failSheetService.updateFailSheet(entry.id, {
        title: value.title.trim(),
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
      this.editing = false;
    } catch (error) {
      this.submissionError = error instanceof Error ? error.message : 'Unable to update this fail sheet.';
    } finally {
      this.saving = false;
      this.changeDetectorRef.markForCheck();
    }
  }
}
