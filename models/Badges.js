const mongoose = require("mongoose")

const badgeSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    badge: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "BadgeTemplate",
        required: true
    },
    earnedAt: {
        type: Date,
        default: Date.now
    },
    // true when auto-assigned; app calls PATCH /badges/:id/seen to dismiss
    isNew: {
        type: Boolean,
        default: false,
        index: true
    }
},
    { timestamps: true }
);

module.exports = mongoose.model("Badges", badgeSchema);