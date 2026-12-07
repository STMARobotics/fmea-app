import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { FailSheetService } from '../services/fail-sheet.service';
import { FmeaSelectionService } from '../services/fmea-selection.service';
import { FailSheetsPageComponent } from './fail-sheets-page.component';

describe('FailSheetsPageComponent', () => {
  let fixture: ComponentFixture<FailSheetsPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FailSheetsPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: FmeaSelectionService,
          useValue: { selectedTeamId$: of('team-1'), selectedSeasonId$: of('season-1') },
        },
        {
          provide: FailSheetService,
          useValue: {
            getFailSheets: () => of([{
              id: 'sheet-1',
              teamId: 'team-1',
              seasonId: 'season-1',
              title: 'Drive motor stopped',
              occurredAt: '2026-11-24T18:00:00.000Z',
              subsystemNames: ['Drivetrain', 'Intake'],
              observed: 'Motor stopped during a turn.',
              impact: 'stopped',
              status: 'unresolved',
              reportedBy: 'Test Engineer',
              reportedByEmail: 'tester@example.org',
              createdAt: '2026-11-24T18:01:00.000Z',
              lastUpdatedAt: '2026-11-24T18:01:00.000Z',
            }]),
            failSheetsChanged$: new Subject<void>(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FailSheetsPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('makes each incident card open its fail-sheet detail page', () => {
    const card = fixture.nativeElement.querySelector('.fail-sheet-card-link') as HTMLAnchorElement;
    expect(card.getAttribute('href')).toBe('/fail-sheets/sheet-1');
    expect(card.getAttribute('aria-label')).toBe('View fail sheet: Drive motor stopped');
    expect(fixture.nativeElement.querySelectorAll('.component')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('.component-tags')?.textContent).toContain('Drivetrain');
    expect(fixture.nativeElement.querySelector('.component-tags')?.textContent).toContain('Intake');
  });
});
