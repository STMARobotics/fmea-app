import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

interface DeleteTeamDialogData {
  teamLabel: string;
}

@Component({
  imports: [MatDialogModule],
  selector: 'app-delete-team-dialog',
  styleUrl: '../subsystems-page/delete-subsystem-dialog.component.scss',
  templateUrl: './delete-team-dialog.component.html',
})
export class DeleteTeamDialogComponent {
  readonly data = inject<DeleteTeamDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<DeleteTeamDialogComponent, boolean>>(MatDialogRef);

  close(confirmed: boolean): void {
    this.dialogRef.close(confirmed);
  }
}
