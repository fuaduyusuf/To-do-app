jest.mock('../../modules/todo/todo.model');
jest.mock('../../modules/notifications/notification.service', () => ({
    notifyTaskOwner: jest.fn()
}));
jest.mock('../../modules/notifications/email.service', () => ({
    sendOverdueEmail: jest.fn().mockResolvedValue(undefined)
}));
const TaskModel = require('../../modules/todo/todo.model');
const { notifyTaskOwner } = require('../../modules/notifications/notification.service');
const { sendOverdueEmail } = require('../../modules/notifications/email.service');
const {
    createTodoForUser,
    updateTodoStatusForUser,
    processOverdueTodos
} = require('../../modules/todo/todo.service');

describe('Todo Service', () => {
    beforeEach(() => {
        jest.resetAllMocks();
        TaskModel.find.mockReturnValue({
            populate: jest.fn().mockResolvedValue([])
        });
    });

    describe('createTodoForUser', () => {
        it('should throw an error when title is missing', async () => {
            await expect(
                createTodoForUser('user123', '', 'Test description')
            ).rejects.toMatchObject({
                message: 'Task title is required',
                statusCode: 400
            });
            expect(TaskModel.create).not.toHaveBeenCalled();
        });

        it('should throw an error when description is missing', async () => {
            await expect(
                createTodoForUser('user123', 'Test Todo', '')
            ).rejects.toMatchObject({
                message: 'Task description is required',
                statusCode: 400
            });
            expect(TaskModel.create).not.toHaveBeenCalled();
        });

        it('should create a todo successfully', async () => {
            const mockTodo = {
                _id: 'todo123',
                title: 'Learn Jest',
                description: 'Write tests',
                user: 'user123',
                status: 'pending'
            };
            TaskModel.create.mockResolvedValue(mockTodo);
            const result = await createTodoForUser(
                'user123',
                '  Learn Jest  ',
                '  Write tests  ',
                '2030-01-01T10:00'
            );

            expect(TaskModel.create).toHaveBeenCalledWith({
                title: 'Learn Jest',
                description: 'Write tests',
                due_date: new Date('2030-01-01T10:00'),
                user: 'user123'
            });
            expect(result).toEqual(mockTodo);
        });

        it('should reject a missing or invalid due date', async () => {
            await expect(
                createTodoForUser('user123', 'Task', 'Description', 'invalid')
            ).rejects.toMatchObject({
                message: 'A valid due date is required',
                statusCode: 400
            });
            expect(TaskModel.create).not.toHaveBeenCalled();
        });
    });

    describe('updateTodoStatusForUser', () => {
        it('should reject an invalid status', async () => {
            await expect(
                updateTodoStatusForUser(
                    'todo123',
                    'user123',
                    'invalid'
                )
            ).rejects.toMatchObject({
                message: 'Invalid status provided',
                statusCode: 400
            });

            expect(TaskModel.findOneAndUpdate).not.toHaveBeenCalled();
        });


        it('should throw 404 when todo does not exist', async () => {
            TaskModel.findOneAndUpdate.mockResolvedValue(null);
            await expect(updateTodoStatusForUser(
                'todo123',
                'user123',
                'completed'
            )).rejects.toMatchObject({
                message: 'Task not found',
                statusCode: 404
            });
        });

        it('should update todo status successfully', async () => {
            const updatedTodo = {
                _id: 'todo123',
                title: 'Learn Jest',
                status: 'completed',
                user: 'user123'
            };
            TaskModel.findOneAndUpdate.mockResolvedValue(updatedTodo);
            const result = await updateTodoStatusForUser(
                'todo123',
                'user123',
                'completed'
            );
            expect(TaskModel.findOneAndUpdate).toHaveBeenCalledWith(
                {
                    _id: 'todo123',
                    user: 'user123'
                },
                {
                    status: 'completed'
                },
                {
                    returnDocument: "after",
                    runValidators: true
                }
            );
            expect(result).toEqual(updatedTodo);
            expect(notifyTaskOwner).toHaveBeenCalledWith('user123', {
                type: 'task_completed',
                task: { id: 'todo123', title: 'Learn Jest' }
            });
        });
    });

    describe('processOverdueTodos', () => {
        it('updates due tasks and notifies only the task owner', async () => {
            const owner = { _id: 'owner123', email: 'owner@example.com' };
            const pendingTodo = {
                _id: 'todo123',
                title: 'Overdue task',
                due_date: new Date('2020-01-01'),
                user: owner
            };
            const overdueTodo = { ...pendingTodo, status: 'overdue' };
            TaskModel.find.mockReturnValue({
                populate: jest.fn().mockResolvedValue([pendingTodo])
            });
            TaskModel.findOneAndUpdate.mockResolvedValue(overdueTodo);

            await processOverdueTodos();

            expect(TaskModel.findOneAndUpdate).toHaveBeenCalledWith(
                {
                    _id: 'todo123',
                    user: 'owner123',
                    status: 'pending',
                    due_date: { $lte: expect.any(Date) }
                },
                { status: 'overdue' },
                { returnDocument: 'after', runValidators: true }
            );
            expect(notifyTaskOwner).toHaveBeenCalledWith('owner123', {
                type: 'task_overdue',
                task: {
                    id: 'todo123',
                    title: 'Overdue task',
                    due_date: pendingTodo.due_date
                }
            });
            expect(sendOverdueEmail).toHaveBeenCalledWith('owner@example.com', overdueTodo);
        });
    });
});