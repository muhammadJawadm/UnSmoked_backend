const mongoose = require("mongoose");

const badgeTemplateSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
        },
        description: {
            type: String,
            default: null,
        },
        imageUrl: {
            type: String,
            required: true,
        },

        type: {
            type: String,
            enum: ["streak", "completion", "competition", "milestone"],
            required: true
        },

        conditionValue: {
            type: Number,
            required: true
        },

        isActive: {
            type: Boolean,
            default: true
        },
        badgeNumber: {
            type: Number,
            default: null,
            sparse: true,
        },
        special_card: {
            type: String,
            default: null   // stores an image URL for the special card
        },
        color: {
            type: String,
            default: null
        }

    },
    { timestamps: true }
);

module.exports = mongoose.model("BadgeTemplate", badgeTemplateSchema);
