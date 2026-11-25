import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { signal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { App } from './app';
import { GoogleAuthService } from './auth/google-auth.service';
import { routes } from './app.routes';
import { BannerComponent } from './banner/banner.component';
import { FmeaSelectionService } from './services/fmea-selection.service';
import { FmeaService } from './services/fmea.service';
import { FailSheetService } from './services/fail-sheet.service';
import { SubsystemService } from './services/subsystem.service';
import { SeasonService } from './services/season.service';
import { TeamService } from './services/team.service';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let selection: FmeaSelectionService;
  const authMock = {
    user: signal({ sub: 'google-sub', email: 'user@example.org', name: 'Test User', picture: '' }),
    accessDenied: signal(false),
    configurationError: signal(false),
    signInError: signal(false),
    isAuthenticated: signal(true),
    handleAuthorizationFailure: vi.fn(),
    signOut: vi.fn(),
    restoreSession: vi.fn(),
    signIn: vi.fn(),
  };

  beforeEach(async () => {
    localStorage.removeItem('fmea.selectedTeamId');
    localStorage.removeItem('fmea.selectedSeasonId');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        { provide: GoogleAuthService, useValue: authMock },
        { provide: FmeaService, useValue: { getFmeaEntriesForTeam: () => of([]), fmeaEntriesChanged$: of() } },
        {
          provide: FailSheetService,
          useValue: {
            getFailSheets: () => of([]),
            getFailSheet: () => of({
              id: 'sheet-1',
              teamId: 'team-1',
              seasonId: 'season-1',
              title: 'Drive motor stopped',
              occurredAt: '2026-11-24T18:00:00.000Z',
              observed: 'Motor stopped.',
              impact: 'stopped',
              status: 'unresolved',
              reportedBy: 'Test Engineer',
              reportedByEmail: 'tester@example.org',
              createdAt: '2026-11-24T18:01:00.000Z',
              lastUpdatedAt: '2026-11-24T18:01:00.000Z',
            }),
            failSheetsChanged$: new Subject<void>(),
          },
        },
        { provide: SubsystemService, useValue: { getSubsystemsForTeam: () => of([]) } },
        { provide: SeasonService, useValue: { getAllSeasons: () => of([]), seasonsChanged$: new Subject<void>() } },
        { provide: TeamService, useValue: { getAllTeams: () => of([]), teamsChanged$: new Subject<void>() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    selection = TestBed.inject(FmeaSelectionService);
  });

  it('redirects the root URL to the main FMEA page', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(router.url).toBe('/fmea');
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
    expect(compiled.querySelector('banner')).toBeTruthy();
    expect(compiled.querySelector('.app-header')).toBeNull();
    expect(compiled.querySelector('banner app-auth-control')).toBeTruthy();
    expect(compiled.querySelector('app-fmea-page')).toBeTruthy();
    expect(compiled.querySelector('app-fmea-page banner')).toBeNull();
    expect(compiled.querySelector('.fmea-grid')).toBeNull();
  });

  it('redirects unknown URLs to the main FMEA page', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/not-a-page');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(router.url).toBe('/fmea');
    expect(fixture.nativeElement.querySelector('app-fmea-page')).toBeTruthy();
  });

  it('opens the action items page with the shared team and season banner', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/action-items');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(router.url).toBe('/action-items');
    expect(fixture.nativeElement.querySelector('app-action-items-page')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-action-items-page .page-header')).toBeNull();
    expect(fixture.nativeElement.querySelector('banner')).toBeTruthy();
  });

  it('opens the fail sheets page with the shared team and season banner', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/fail-sheets');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(router.url).toBe('/fail-sheets');
    expect(fixture.nativeElement.querySelector('app-fail-sheets-page h1')?.textContent).toBe('Fail sheets');
    expect(fixture.nativeElement.querySelector('banner')).toBeTruthy();
  });

  it('opens a fail-sheet detail page', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/fail-sheets/sheet-1');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(router.url).toBe('/fail-sheets/sheet-1');
    expect(fixture.nativeElement.querySelector('app-fail-sheet-detail-page h1')?.textContent)
      .toContain('Drive motor stopped');
  });

  it('opens the FMEA information page', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/about-fmea');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(router.url).toBe('/about-fmea');
    expect(fixture.nativeElement.querySelector('app-fmea-info-page h1')?.textContent).toBe('What is FMEA?');
    expect(fixture.nativeElement.querySelector('app-fmea-info-page')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('banner')).toBeNull();
    expect(fixture.nativeElement.querySelector('.about-account-control app-auth-control')).toBeTruthy();
  });

  it('returns to the page that opened the FMEA information page using app navigation', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/fmea/new');
    await router.navigateByUrl('/about-fmea');
    fixture.detectChanges();
    await fixture.whenStable();

    const backButton = fixture.nativeElement.querySelector('.back-link') as HTMLButtonElement;
    backButton.click();
    await fixture.whenStable();

    expect(router.url).toBe('/fmea/new');
  });

  it('passes team and season changes into shared selection state', () => {
    const teamSpy = vi.spyOn(selection, 'selectTeam');
    const seasonSpy = vi.spyOn(selection, 'selectSeason');
    fixture.detectChanges();
    const banner = fixture.debugElement.query(By.directive(BannerComponent)).componentInstance as BannerComponent;

    banner.onTeamSelected('team-1');
    banner.onSeasonSelected('season-1');

    expect(teamSpy).toHaveBeenCalledWith('team-1');
    expect(seasonSpy).toHaveBeenCalledWith('season-1');
  });
});
