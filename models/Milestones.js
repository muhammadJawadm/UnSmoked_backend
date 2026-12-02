const mongoose = require("mongoose");

const milestoneSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true
    },
    description: {
        type: String,
        default: null
    },
    smoke_free_days: {
        type: Number,
        required: true
    },
    // Primary badge to display in milestone history cards
    badgeTemplate: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "BadgeTemplate",
        default: null
    }
}, { timestamps: true });

module.exports = mongoose.model("Milestone", milestoneSchema);