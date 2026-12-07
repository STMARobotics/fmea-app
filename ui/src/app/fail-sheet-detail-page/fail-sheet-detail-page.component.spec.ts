import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FailSheet, FailSheetService, UpdateFailSheetRequest } from '../services/fail-sheet.service';
import { NavigationHistoryService } from '../services/navigation-history.service';
import { SubsystemService } from '../services/subsystem.service';
import { FailSheetDetailPageComponent } from './fail-sheet-detail-page.component';

describe('FailSheetDetailPageComponent', () => {
  let fixture: ComponentFixture<FailSheetDetailPageComponent>;
  let component: FailSheetDetailPageComponent;
  const updateFailSheet = vi.fn();
  const navigateBack = vi.fn();
  const entry: FailSheet = {
    id: 'sheet-1',
    teamId: 'team-1',
    seasonId: 'season-1',
    title: 'Drive motor stopped',
    occurredAt: '2026-11-24T18:00:00.000Z',
    subsystemIds: ['drive-1', 'intake-1'],
    subsystemNames: ['Drivetrain', 'Intake'],
    subsystemId: 'drive-1',
    subsystemName: 'Drivetrain',
    context: 'Match 4',
    observed: 'Motor stopped during a turn.',
    expected: 'Drive should continue moving.',
    conditions: 'During autonomous.',
    impact: 'stopped',
    troubleshooting: 'Reseated the connector.',
    suspectedCause: 'Loose wiring.',
    actionsTaken: 'Secured the connector.',
    status: 'temporary_fix',
    reportedBy: 'Test Engineer',
    reportedByEmail: 'tester@example.org',
    createdAt: '2026-11-24T18:01:00.000Z',
    lastUpdatedAt: '2026-11-24T18:01:00.000Z',
  };

  beforeEach(async () => {
    updateFailSheet.mockReset().mockImplementation((_id: string, request: UpdateFailSheetRequest) =>
      of({ ...entry, ...request, lastUpdatedAt: '2026-11-24T19:00:00.000Z' }),
    );
    navigateBack.mockClear();
    await TestBed.configureTestingModule({
      imports: [FailSheetDetailPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ failSheetId: 'sheet-1' })) },
        },
        {
          provide: FailSheetService,
          useValue: {
            getFailSheet: () => of(entry),
            updateFailSheet,
          },
        },
        { provide: NavigationHistoryService, useValue: { navigateBack } },
        {
          provide: SubsystemService,
          useValue: {
            getSubsystemsForTeam: () => of([
              { id: 'drive-1', teamId: 'team-1', seasonId: 'season-1', name: 'Drivetrain' },
              { id: 'intake-1', teamId: 'team-1', seasonId: 'season-1', name: 'Intake' },
            ]),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FailSheetDetailPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('shows the saved incident and investigation details', () => {
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Drive motor stopped');
    expect(fixture.nativeElement.textContent).toContain('Motor stopped during a turn.');
    expect(fixture.nativeElement.textContent).toContain('Loose wiring.');
    expect(fixture.nativeElement.textContent).toContain('Temporary fix');
  });

  it('edits and saves the same fail sheet', async () => {
    component.startEditing(entry);
    fixture.detectChanges();
    const checkboxes = fixture.nativeElement.querySelectorAll(
      '.subsystem-option input',
    ) as NodeListOf<HTMLInputElement>;
    expect(checkboxes).toHaveLength(2);
    component.form.patchValue({
      title: 'Drive motor repaired',
      subsystemIds: ['drive-1', 'intake-1'],
      status: 'resolved',
      actionsTaken: 'Replaced the connector.',
    });

    await component.saveChanges(entry);

    expect(updateFailSheet).toHaveBeenCalledWith('sheet-1', expect.objectContaining({
      title: 'Drive motor repaired',
      subsystemIds: ['drive-1', 'intake-1'],
      status: 'resolved',
      actionsTaken: 'Replaced the connector.',
    }));
    expect(component.currentEntry(entry).title).toBe('Drive motor repaired');
    expect(component.editing).toBe(false);
  });

  it('returns to the fail-sheet list', () => {
    component.goBack();
    expect(navigateBack).toHaveBeenCalledWith('/fail-sheets');
  });
});
