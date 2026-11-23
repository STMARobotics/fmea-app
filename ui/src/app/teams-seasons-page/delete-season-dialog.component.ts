import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

interface DeleteSeasonDialogData {
  seasonName: string;
}

@Component({
  imports: [MatDialogModule],
  selector: 'app-delete-season-dialog',
  styleUrl: '../subsystems-page/delete-subsystem-dialog.component.scss',
  templateUrl: './delete-season-dialog.component.html',
})
export class DeleteSeasonDialogComponent {
  readonly data = inject<DeleteSeasonDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<DeleteSeasonDialogComponent, boolean>>(MatDialogRef);

  close(confirmed: boolean): void {
    this.dialogRef.close(confirmed);
  }
}
