
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

interface TrashedTask {
  id: number;
  title: string;
  category: string;
  priority: string;
  deletedOn: string;
}

@Component({
  selector: 'app-trash',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './trash.component.html',
  styleUrls: ['./trash.component.css']
})
export class TrashComponent {

  searchText = '';

  trashedTasks: TrashedTask[] = [
    {
      id: 1,
      title: 'Complete project report',
      category: 'Work',
      priority: 'High',
      deletedOn: '28 Nov 2026, 04:15 PM'
    },
    {
      id: 2,
      title: 'Study for DSA',
      category: 'Study',
      priority: 'Medium',
      deletedOn: '27 Nov 2026, 06:20 PM'
    },
    {
      id: 3,
      title: 'Plan trip to Manali',
      category: 'Personal',
      priority: 'Low',
      deletedOn: '26 Nov 2026, 01:10 PM'
    },
    {
      id: 4,
      title: 'Buy groceries',
      category: 'Personal',
      priority: 'Medium',
      deletedOn: '25 Nov 2026, 09:45 AM'
    }
  ];

  selectedIds: number[] = [];

  get filteredTasks(): TrashedTask[] {
    return this.trashedTasks.filter(task =>
      task.title.toLowerCase().includes(this.searchText.toLowerCase())
    );
  }
   get allVisibleSelected(): boolean {
  return this.filteredTasks.length > 0 &&
    this.filteredTasks.every(task =>
      this.selectedIds.includes(task.id)
    );
}

  toggleSelection(id: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;

    if (checked) {
      this.selectedIds = [...this.selectedIds, id];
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

  restoreTask(id: number): void {
    this.trashedTasks = this.trashedTasks.filter(task => task.id !== id);
    this.selectedIds = this.selectedIds.filter(item => item !== id);

    alert('Task restored successfully!');
  }

  deleteTask(id: number): void {
    const confirmed = confirm(
      'Are you sure you want to permanently delete this task?'
    );

    if (confirmed) {
      this.trashedTasks = this.trashedTasks.filter(task => task.id !== id);
      this.selectedIds = this.selectedIds.filter(item => item !== id);
    }
  }

  restoreSelected(): void {
    if (this.selectedIds.length === 0) {
      alert('Please select at least one task.');
      return;
    }

    const confirmed = confirm('Restore all selected tasks?');

    if (confirmed) {
      this.trashedTasks = this.trashedTasks.filter(
        task => !this.selectedIds.includes(task.id)
      );

      this.selectedIds = [];
      alert('Selected tasks restored successfully!');
    }
  }

  emptyTrash(): void {
    if (this.trashedTasks.length === 0) {
      return;
    }

    const confirmed = confirm(
      'Are you sure you want to permanently delete all trashed tasks?'
    );

    if (confirmed) {
      this.trashedTasks = [];
      this.selectedIds = [];
    }
  }
}
