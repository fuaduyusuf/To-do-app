const TaskModel = require('./todo.model');
const createError = require('../../utils/createError')
const logger = require('../../utils/logger');
const { notifyTaskOwner } = require('../notifications/notification.service');
const { sendOverdueEmail } = require('../notifications/email.service');

const getTodosByUser = async (userId, status) => {
    await processOverdueTodos(userId);
    let query = { user: userId, status: { $ne: 'deleted' } };
    if (['pending', 'completed', 'overdue'].includes(status)) {
        query.status = status;
    }
    return TaskModel.find(query).sort({ createdAt: -1 });
};

const createTodoForUser = async (userId, title, description, dueDate) => {
    if (!title || !title.trim()) {
        throw createError('Task title is required', 400);
    }
    if (!description || !description.trim()) {
        throw createError('Task description is required', 400);
    }
    const parsedDueDate = new Date(dueDate);
    if (!dueDate || Number.isNaN(parsedDueDate.getTime())) {
        throw createError('A valid due date is required', 400);
    }
    return await TaskModel.create({
        title: title.trim(),
        description: description.trim(),
        due_date: parsedDueDate,
        user: userId
    });
};

const updateTodoStatusForUser = async (taskId, userId, status) => {
    const validStatuses = ['pending', 'completed', 'deleted'];
    if (!validStatuses.includes(status)) {
        throw createError('Invalid status provided', 400);
    }

    if (status === 'completed') await processOverdueTodos(userId);
    const task = await TaskModel.findOneAndUpdate(
        { _id: taskId, user: userId },
        { status },
        { returnDocument: "after", runValidators: true }
    );

    if (!task) {
        throw createError('Task not found', 404);
    }

    if (status === 'completed') {
        notifyTaskOwner(userId, {
            type: 'task_completed',
            task: { id: task._id, title: task.title }
        });
    }

    return task;
};

const processOverdueTodos = async (userId) => {
    const query = {
        status: 'pending',
        due_date: { $lte: new Date() }
    };
    if (userId) query.user = userId;

    const dueTodos = await TaskModel.find(query).populate('user');
    for (const dueTodo of dueTodos) {
        const owner = dueTodo.user;
        const ownerId = owner?._id || dueTodo.user;
        const overdueTodo = await TaskModel.findOneAndUpdate(
            {
                _id: dueTodo._id,
                user: ownerId,
                status: 'pending',
                due_date: { $lte: new Date() }
            },
            { status: 'overdue' },
            { returnDocument: 'after', runValidators: true }
        );
        if (!overdueTodo) continue;

        const notification = {
            type: 'task_overdue',
            task: {
                id: overdueTodo._id,
                title: overdueTodo.title,
                due_date: overdueTodo.due_date
            }
        };
        notifyTaskOwner(ownerId, notification);
        if (!owner?.email) {
            logger.error(`Cannot email overdue task ${overdueTodo._id}: task owner doesnt have an email address`);
            continue;
        }
        try {
            await sendOverdueEmail(owner.email, overdueTodo);
        } catch (error) {
            logger.error(`Failed to email overdue task ${overdueTodo._id}: ${error.message}`);
        }
    }
};

module.exports = {
    getTodosByUser,
    createTodoForUser,
    updateTodoStatusForUser,
    processOverdueTodos
};