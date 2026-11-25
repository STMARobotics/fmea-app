import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import {
  CreateFailSheetRequest,
  FailSheet,
  FailSheetService,
  UpdateFailSheetRequest,
} from './fail-sheet.service';

describe('FailSheetService', () => {
  let service: FailSheetService;
  let http: HttpTestingController;

  const request: CreateFailSheetRequest = {
    teamId: 'team-1',
    seasonId: 'season-1',
    title: 'Drive motor stopped',
    occurredAt: '2026-11-24T18:00:00.000Z',
    observed: 'Motor stopped during a turn.',
    impact: 'stopped',
    status: 'unresolved',
  };
  const entry: FailSheet = {
    ...request,
    id: 'sheet-1',
    subsystemName: 'Drivetrain',
    reportedBy: 'Test Engineer',
    reportedByEmail: 'tester@example.org',
    createdAt: '2026-11-24T18:01:00.000Z',
    lastUpdatedAt: '2026-11-24T18:01:00.000Z',
  };
  const updateRequest: UpdateFailSheetRequest = {
    title: 'Drive motor repaired',
    observed: 'Motor stopped during a turn.',
    impact: 'stopped',
    status: 'resolved',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FailSheetService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads fail sheets for the selected team and season', async () => {
    const result = firstValueFrom(service.getFailSheets('team 1', 'season 1'));
    const apiRequest = http.expectOne('/api/fail-sheets/team%201/season%201');
    expect(apiRequest.request.method).toBe('GET');
    apiRequest.flush([entry]);
    await expect(result).resolves.toEqual([entry]);
  });

  it('creates a fail sheet and notifies the list to refresh', async () => {
    const changed = vi.fn();
    service.failSheetsChanged$.subscribe(changed);
    const result = firstValueFrom(service.createFailSheet(request));
    const apiRequest = http.expectOne('/api/fail-sheets');
    expect(apiRequest.request.method).toBe('POST');
    expect(apiRequest.request.body).toEqual(request);
    apiRequest.flush(entry);
    await expect(result).resolves.toEqual(entry);
    expect(changed).toHaveBeenCalledOnce();
  });

  it('loads one fail sheet by its ID', async () => {
    const result = firstValueFrom(service.getFailSheet('sheet 1'));
    const apiRequest = http.expectOne('/api/fail-sheets/sheet%201');
    expect(apiRequest.request.method).toBe('GET');
    apiRequest.flush(entry);
    await expect(result).resolves.toEqual(entry);
  });

  it('updates one fail sheet and notifies the list to refresh', async () => {
    const changed = vi.fn();
    service.failSheetsChanged$.subscribe(changed);
    const result = firstValueFrom(service.updateFailSheet('sheet-1', updateRequest));
    const apiRequest = http.expectOne('/api/fail-sheets/sheet-1');
    expect(apiRequest.request.method).toBe('PATCH');
    expect(apiRequest.request.body).toEqual(updateRequest);
    apiRequest.flush({ ...entry, ...updateRequest });
    await expect(result).resolves.toMatchObject({ status: 'resolved' });
    expect(changed).toHaveBeenCalledOnce();
  });
});
