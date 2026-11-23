import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { SeasonService } from '../services/season.service';
import { TeamService } from '../services/team.service';
import { TeamsSeasonsPageComponent } from './teams-seasons-page.component';

describe('TeamsSeasonsPageComponent', () => {
  let fixture: ComponentFixture<TeamsSeasonsPageComponent>;
  let component: TeamsSeasonsPageComponent;
  let createTeam: ReturnType<typeof vi.fn>;
  let updateSeason: ReturnType<typeof vi.fn>;
  let deleteTeam: ReturnType<typeof vi.fn>;
  let deleteSeason: ReturnType<typeof vi.fn>;
  let dialogOpen: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    createTeam = vi.fn(() => of({
      id: 'team-1',
      num: 7028,
      name: 'Robotics',
      program: 'frc' as const,
    }));
    updateSeason = vi.fn(() => of({
      id: 'season-1',
      program: 'frc' as const,
      name: 'New season name',
    }));
    deleteTeam = vi.fn(() => of(undefined));
    deleteSeason = vi.fn(() => of(undefined));
    dialogOpen = vi.fn(() => ({ afterClosed: () => of(true) }));
    await TestBed.configureTestingModule({
      imports: [TeamsSeasonsPageComponent],
      providers: [
        {
          provide: TeamService,
          useValue: { getAllTeams: () => of([]), createTeam, updateTeam: vi.fn(), deleteTeam },
        },
        {
          provide: SeasonService,
          useValue: { getAllSeasons: () => of([]), createSeason: vi.fn(), updateSeason, deleteSeason },
        },
        { provide: MatDialog, useValue: { open: dialogOpen } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TeamsSeasonsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('creates a team with the configured program, number, and name', async () => {
    component.teamForm.setValue({ program: 'ftc', teamNumber: 123, name: 'Robotics' });
    await component.saveTeam();

    expect(createTeam).toHaveBeenCalledWith({
      program: 'ftc',
      teamNumber: 123,
      name: 'Robotics',
    });
    expect(component.teams()).toEqual([{
      id: 'team-1',
      num: 7028,
      name: 'Robotics',
      program: 'frc',
    }]);
    expect(component.successMessage()).toBe('Team created.');
  });

  it('updates a selected season and replaces its displayed record', async () => {
    component.editSeason({ id: 'season-1', program: 'ftc', name: 'Old season name' });
    component.seasonForm.setValue({ program: 'frc', name: 'New season name' });
    await component.saveSeason();

    expect(updateSeason).toHaveBeenCalledWith('season-1', {
      program: 'frc',
      name: 'New season name',
    });
    expect(component.seasons()).toEqual([{
      id: 'season-1',
      program: 'frc',
      name: 'New season name',
    }]);
  });

  it('asks for confirmation before deleting a team', async () => {
    component.teams.set([{ id: 'team-1', num: 7028, name: 'Robotics', program: 'frc' }]);
    await component.deleteTeam(component.teams()[0]);

    expect(dialogOpen).toHaveBeenCalled();
    expect(deleteTeam).toHaveBeenCalledWith('team-1');
    expect(component.teams()).toEqual([]);
    expect(component.successMessage()).toBe('Team deleted.');
  });

  it('asks for confirmation before deleting a season', async () => {
    component.seasons.set([{ id: 'season-1', program: 'frc', name: 'Reefscape' }]);
    await component.deleteSeason(component.seasons()[0]);

    expect(dialogOpen).toHaveBeenCalled();
    expect(deleteSeason).toHaveBeenCalledWith('season-1');
    expect(component.seasons()).toEqual([]);
    expect(component.successMessage()).toBe('Season deleted.');
  });
});
