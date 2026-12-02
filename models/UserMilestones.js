const mongoose = require("mongoose");

const userMilestoneSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    milestone: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Milestone",
        required: true
    }
}, { timestamps: true });

module.exports = mongoose.model("UserMilestone", userMilestoneSchema);