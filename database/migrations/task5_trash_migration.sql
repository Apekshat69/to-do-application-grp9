
-- Task 5: Add soft-delete support to tasks table

-- Add deleted_at column
ALTER TABLE tasks
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP NULL DEFAULT NULL;

-- Create index for faster filtering of deleted and active tasks
CREATE INDEX IF NOT EXISTS idx_tasks_user_deleted
ON tasks(user_id, deleted_at);
