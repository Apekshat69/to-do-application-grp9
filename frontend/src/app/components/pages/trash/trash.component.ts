
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { TaskService } from '../../../services/task.service';
import { ToastService } from '../../../services/toast.service';
import { TrashTask } from '../../../models/task.model';

type RestoreResult =
  | { id: string; success: true; message: string }
  | { id: string; success: false; message: string };

@Component({
  selector: 'app-trash',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './trash.component.html',
  styleUrls: ['./trash.component.css']
})
export class TrashComponent implements OnInit {
  private taskService = inject(TaskService);
  private toastService = inject(ToastService);

  searchText = '';
  trashedTasks: TrashTask[] = [];
  selectedIds: string[] = [];
  isLoading = false;
  isMutating = false;
  loadError = '';

  ngOnInit(): void {
    this.fetchTrash();
  }

  get filteredTasks(): TrashTask[] {
    return this.trashedTasks.filter(task =>
      task.title.toLowerCase().includes(this.searchText.toLowerCase())
    );
  }

  get allVisibleSelected(): boolean {
    return this.filteredTasks.length > 0 &&
      this.filteredTasks.every(task => this.selectedIds.includes(task.id));
  }

  fetchTrash(): void {
    this.isLoading = true;
    this.loadError = '';

    this.taskService.fetchTrash().subscribe({
      next: (res) => {
        if (!res.success || !Array.isArray(res.tasks)) {
          this.loadError = 'The server returned an invalid Trash response. Please try again.';
          this.toastService.show(this.loadError, 'error');
        } else {
          this.trashedTasks = res.tasks;
          this.selectedIds = [];
        }
        this.isLoading = false;
      },
      error: (error: unknown) => {
        this.loadError = this.getErrorMessage(error, 'Failed to load deleted tasks.');
        this.toastService.show(this.loadError, 'error');
        this.isLoading = false;
      },
    });
  }

  toggleSelection(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;

    if (checked) {
      if (!this.selectedIds.includes(id)) {
        this.selectedIds = [...this.selectedIds, id];
      }
    } else {
      this.selectedIds = this.selectedIds.filter(item => item !== id);
    }
  }

  toggleAll(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;

    this.selectedIds = checked
      ? this.filteredTasks.map(task => task.id)
      : [];
  }

  restoreTask(id: string): void {
    if (this.isMutating) return;
    this.isMutating = true;

    this.taskService.restoreTrashedTask(id).subscribe({
      next: (res) => {
        if (!res.success) {
          this.toastService.show(res.message || 'Failed to restore task.', 'error');
        } else {
          this.removeTasks([id]);
          this.toastService.show(res.message || 'Task restored successfully.', 'success');
        }
        this.isMutating = false;
      },
      error: (error: unknown) => {
        this.toastService.show(this.getErrorMessage(error, 'Failed to restore task.'), 'error');
        this.isMutating = false;
      },
    });
  }

  deleteTask(id: string): void {
    if (this.isMutating) return;
    const confirmed = confirm(
      'Are you sure you want to permanently delete this task?'
    );

    if (confirmed) {
      this.isMutating = true;
      this.taskService.permanentlyDeleteTrashedTask(id).subscribe({
        next: (res) => {
          if (!res.success) {
            this.toastService.show(res.message || 'Failed to permanently delete task.', 'error');
          } else {
            this.removeTasks([id]);
            this.toastService.show(res.message || 'Task permanently deleted.', 'success');
          }
          this.isMutating = false;
        },
        error: (error: unknown) => {
          this.toastService.show(
            this.getErrorMessage(error, 'Failed to permanently delete task.'),
            'error'
          );
          this.isMutating = false;
        },
      });
    }
  }

  restoreSelected(): void {
    if (this.selectedIds.length === 0) {
      alert('Please select at least one task.');
      return;
    }

    const confirmed = confirm('Restore all selected tasks?');

    if (confirmed) {
      this.isMutating = true;
      const selectedIds = [...this.selectedIds];
      forkJoin(
        selectedIds.map(id =>
          this.taskService.restoreTrashedTask(id).pipe(
            map((res): RestoreResult => res.success
              ? { id, success: true, message: res.message || 'Task restored successfully.' }
              : { id, success: false, message: res.message || 'Failed to restore task.' }
            ),
            catchError((error: unknown) => of({
              id,
              success: false as const,
              message: this.getErrorMessage(error, 'Failed to restore task.'),
            }))
          )
        )
      ).subscribe((results) => {
        const restoredIds = results.filter(result => result.success).map(result => result.id);
        this.removeTasks(restoredIds);

        const failedResults = results.filter(result => !result.success);
        if (failedResults.length > 0) {
          this.toastService.show(
            `${restoredIds.length} task(s) restored; ${failedResults.length} could not be restored. ${failedResults[0].message}`,
            'error'
          );
        } else {
          this.toastService.show(
            results.length === 1 ? results[0].message : `${restoredIds.length} tasks restored successfully.`,
            'success'
          );
        }
        this.isMutating = false;
      });
    }
  }

  emptyTrash(): void {
    if (this.trashedTasks.length === 0 || this.isMutating) {
      return;
    }

    const confirmed = confirm(
      'Are you sure you want to permanently delete all trashed tasks?'
    );

    if (confirmed) {
      this.isMutating = true;
      this.taskService.emptyTrash().subscribe({
        next: (res) => {
          if (!res.success) {
            this.toastService.show(res.message || 'Failed to empty Trash.', 'error');
          } else {
            this.trashedTasks = [];
            this.selectedIds = [];
            this.toastService.show(res.message || 'Trash emptied.', 'success');
          }
          this.isMutating = false;
        },
        error: (error: unknown) => {
          this.toastService.show(this.getErrorMessage(error, 'Failed to empty Trash.'), 'error');
          this.isMutating = false;
        },
      });
    }
  }

  private removeTasks(ids: string[]): void {
    this.trashedTasks = this.trashedTasks.filter(task => !ids.includes(task.id));
    this.selectedIds = this.selectedIds.filter(id => !ids.includes(id));
  }

  private getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      return error.error?.message || fallback;
    }
    return error instanceof Error ? error.message : fallback;
  }
}
