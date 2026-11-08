const mongoose = require("mongoose")

const todoSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true,
        maxlength: [200, 'Title should not exceed 200 characters']
    },
    description: {
        type: String,
        trim: true,
        required: true,
        maxlength: [1000, "Description should not exceed 1000 characters"]

    },
    due_date: {
        type: Date,
        required: [true, "Due date is required"]
    },
    status: {
        type: String,
        enum: ['pending', 'completed', 'overdue', 'deleted'],
        default: 'pending'
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    }
}, { timestamps: true });

const TodoModel = mongoose.model("Todo", todoSchema);
module.exports = TodoModel;