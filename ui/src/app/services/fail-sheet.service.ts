import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, Subject, tap } from 'rxjs';
import { withApiError } from './api-error';

export type FailSheetImpact = 'stopped' | 'degraded' | 'no_robot_impact';
export type FailSheetStatus = 'unresolved' | 'temporary_fix' | 'resolved';

export type FailSheet = {
  id: string;
  teamId: string;
  seasonId: string;
  title: string;
  occurredAt: string;
  subsystemIds?: string[];
  subsystemNames?: string[];
  subsystemId?: string;
  subsystemName?: string;
  otherArea?: string;
  context?: string;
  observed: string;
  expected?: string;
  conditions?: string;
  impact: FailSheetImpact;
  troubleshooting?: string;
  suspectedCause?: string;
  actionsTaken?: string;
  status: FailSheetStatus;
  reportedBy: string;
  reportedByEmail: string;
  createdAt: string;
  lastUpdatedAt: string;
};

export type CreateFailSheetRequest = Omit<
  FailSheet,
  'id' | 'subsystemNames' | 'subsystemName' | 'reportedBy' | 'reportedByEmail' | 'createdAt' | 'lastUpdatedAt'
>;

export type UpdateFailSheetRequest = Omit<CreateFailSheetRequest, 'teamId' | 'seasonId' | 'occurredAt'>;

@Injectable({ providedIn: 'root' })
export class FailSheetService {
  private readonly http = inject(HttpClient);
  private readonly failSheetsChangedSubject = new Subject<void>();
  readonly failSheetsChanged$ = this.failSheetsChangedSubject.asObservable();

  getFailSheets(teamId: string, seasonId: string): Observable<FailSheet[]> {
    return this.http.get<FailSheet[]>(
      `/api/fail-sheets/${encodeURIComponent(teamId)}/${encodeURIComponent(seasonId)}`,
    ).pipe(withApiError('Unable to load fail sheets'));
  }

  getFailSheet(id: string): Observable<FailSheet> {
    return this.http.get<FailSheet>(`/api/fail-sheets/${encodeURIComponent(id)}`).pipe(
      withApiError('Unable to load fail sheet'),
    );
  }

  createFailSheet(request: CreateFailSheetRequest): Observable<FailSheet> {
    return this.http.post<FailSheet>('/api/fail-sheets', request).pipe(
      withApiError('Unable to save fail sheet'),
      tap(() => this.failSheetsChangedSubject.next()),
    );
  }

  updateFailSheet(id: string, request: UpdateFailSheetRequest): Observable<FailSheet> {
    return this.http.patch<FailSheet>(`/api/fail-sheets/${encodeURIComponent(id)}`, request).pipe(
      withApiError('Unable to update fail sheet'),
      tap(() => this.failSheetsChangedSubject.next()),
    );
  }
}
