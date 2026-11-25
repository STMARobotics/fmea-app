import { Routes } from '@angular/router';
import { FmeaEntryDetailComponent } from './fmea-entry-detail/fmea-entry-detail.component';
import { FmeaPageComponent } from './fmea-page/fmea-page.component';
import { FmeaInfoPageComponent } from './fmea-info-page/fmea-info-page.component';
import { FmeaEntryCreatePageComponent } from './fmea-entry-create-page/fmea-entry-create-page.component';
import { ActionItemsPageComponent } from './action-items-page/action-items-page.component';
import { TeamsSeasonsPageComponent } from './teams-seasons-page/teams-seasons-page.component';
import { SubsystemsPageComponent } from './subsystems-page/subsystems-page.component';
import { FailSheetsPageComponent } from './fail-sheets-page/fail-sheets-page.component';
import { FailSheetCreatePageComponent } from './fail-sheet-create-page/fail-sheet-create-page.component';
import { FailSheetDetailPageComponent } from './fail-sheet-detail-page/fail-sheet-detail-page.component';

export const routes: Routes = [
  { path: 'fail-sheets/new', component: FailSheetCreatePageComponent },
  { path: 'fail-sheets/:failSheetId', component: FailSheetDetailPageComponent },
  { path: 'fail-sheets', component: FailSheetsPageComponent },
  { path: 'action-items', component: ActionItemsPageComponent },
  { path: 'manage/teams-seasons', component: TeamsSeasonsPageComponent },
  { path: 'manage/subsystems', component: SubsystemsPageComponent },
  { path: 'about-fmea', component: FmeaInfoPageComponent },
  { path: 'fmea/new', component: FmeaEntryCreatePageComponent },
  { path: 'fmea/:fmeaEntryId', component: FmeaEntryDetailComponent },
  { path: 'fmea', component: FmeaPageComponent },
  { path: '', redirectTo: 'fmea', pathMatch: 'full' },
  { path: '**', redirectTo: 'fmea' },
];
