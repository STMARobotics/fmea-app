import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FailSheet, FailSheetService } from '../services/fail-sheet.service';
import { FmeaSelectionService } from '../services/fmea-selection.service';
import { NavigationHistoryService } from '../services/navigation-history.service';
import { SubsystemService } from '../services/subsystem.service';
import { FailSheetCreatePageComponent } from './fail-sheet-create-page.component';

describe('FailSheetCreatePageComponent', () => {
  let fixture: ComponentFixture<FailSheetCreatePageComponent>;
  let component: FailSheetCreatePageComponent;
  const createFailSheet = vi.fn();
  const navigateReplacingCurrent = vi.fn(() => Promise.resolve(true));
  const savedSheet: FailSheet = {
    id: 'sheet-1',
    teamId: 'team-1',
    seasonId: 'season-1',
    title: 'Drive motor stopped',
    occurredAt: '2026-11-24T18:00:00.000Z',
    subsystemId: 'drive-1',
    subsystemName: 'Drivetrain',
    observed: 'Motor stopped during a turn.',
    impact: 'stopped',
    status: 'unresolved',
    reportedBy: 'Test Engineer',
    reportedByEmail: 'tester@example.org',
    createdAt: '2026-11-24T18:01:00.000Z',
    lastUpdatedAt: '2026-11-24T18:01:00.000Z',
  };

  beforeEach(async () => {
    createFailSheet.mockReset().mockReturnValue(of(savedSheet));
    navigateReplacingCurrent.mockClear();
    await TestBed.configureTestingModule({
      imports: [FailSheetCreatePageComponent],
      providers: [
        provideRouter([]),
        {
          provide: FmeaSelectionService,
          useValue: { selectedTeamId$: of('team-1'), selectedSeasonId$: of('season-1') },
        },
        { provide: FailSheetService, useValue: { createFailSheet } },
        { provide: NavigationHistoryService, useValue: { navigateReplacingCurrent } },
        {
          provide: SubsystemService,
          useValue: {
            getSubsystemsForTeam: () => of([
              { id: 'drive-1', teamId: 'team-1', seasonId: 'season-1', name: 'Drivetrain' },
            ]),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FailSheetCreatePageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('keeps the short incident facts required and makes investigation notes optional', () => {
    expect(component.form.controls.title.hasError('required')).toBe(true);
    expect(component.form.controls.observed.hasError('required')).toBe(true);
    expect(component.form.controls.impact.hasError('required')).toBe(true);
    expect(component.form.controls.suspectedCause.hasError('required')).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('This is a field report, not an FMEA assessment');
    expect(fixture.nativeElement.textContent).toContain('What happened?');
    expect(fixture.nativeElement.querySelectorAll('input[placeholder], textarea[placeholder]')).toHaveLength(0);
    expect(
      fixture.nativeElement.querySelector('[formControlName="subsystemId"] option')?.textContent?.trim(),
    ).toBe('N/A');
  });

  it('saves incident details independently of FMEA and returns to the fail-sheet list', async () => {
    component.form.patchValue({
      title: '  Drive motor stopped  ',
      occurredAt: '2026-11-24T18:00',
      subsystemId: 'drive-1',
      observed: '  Motor stopped during a turn.  ',
      impact: 'stopped',
      status: 'unresolved',
    });

    await component.onSubmit();

    expect(createFailSheet).toHaveBeenCalledWith(expect.objectContaining({
      teamId: 'team-1',
      seasonId: 'season-1',
      title: 'Drive motor stopped',
      occurredAt: new Date('2026-11-24T18:00').toISOString(),
      subsystemId: 'drive-1',
      observed: 'Motor stopped during a turn.',
      impact: 'stopped',
      status: 'unresolved',
    }));
    expect(navigateReplacingCurrent).toHaveBeenCalledWith('/fail-sheets');
  });
});
