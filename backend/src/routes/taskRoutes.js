const express = require('express');
const router = express.Router();
const taskController = require('../controllers/taskController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { validateTask, validateTaskId } = require('../middleware/validationMiddleware');

router.use(authenticateToken);

// User Task Endpoints
router.get('/', taskController.getTasks);
router.get('/stats', taskController.getTaskStats);
router.get('/trash', taskController.getTrash);
router.post('/', validateTask, taskController.createTask);
router.delete('/completed', taskController.clearCompleted);
router.delete('/trash', taskController.emptyTrash);
router.post('/reset', taskController.resetTasks);

router.get('/:id', validateTaskId, taskController.getTaskById);
router.put('/:id', validateTaskId, validateTask, taskController.updateTask);
router.patch('/:id/status', validateTaskId, taskController.updateStatus);
router.patch('/:id/toggle', validateTaskId, taskController.toggleComplete);
router.patch('/:id/restore', validateTaskId, taskController.restoreTask);
router.delete('/:id/permanent', validateTaskId, taskController.permanentDeleteTask);
router.delete('/:id', validateTaskId, taskController.deleteTask);

module.exports = router;
