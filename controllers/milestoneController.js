const Milestone = require("../models/Milestones");
const UserMilestone = require("../models/UserMilestone");

// ─── Admin: Milestone Template CRUD ─────────────────────────────────────────

exports.createMilestone = async (req, res) => {
    try {
        const { title, description, smoke_free_days, badgeTemplate } = req.body;

        if (!title || smoke_free_days === undefined) {
            return res.status(400).json({
                success: false,
                message: "title and smoke_free_days are required",
            });
        }

        const milestone = await Milestone.create({
            title,
            description: description ?? null,
            smoke_free_days,
            badgeTemplate: badgeTemplate ?? null,
        });

        res.status(201).json({ success: true, message: "Milestone created successfully", milestone });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getAllMilestones = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 100);
        const skip = (page - 1) * limit;

        const totalItems = await Milestone.countDocuments();
        const totalPages = Math.ceil(totalItems / limit);

        const milestones = await Milestone.find()
            .populate("badgeTemplate", "title imageUrl color special_card badgeNumber")
            .sort({ smoke_free_days: 1 })
            .skip(skip)
            .limit(limit);

        res.status(200).json({
            success: true,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems,
                pageSize: limit,
                itemsCount: milestones.length,
                results: milestones,
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getMilestoneById = async (req, res) => {
    try {
        const milestone = await Milestone.findById(req.params.id)
            .populate("badgeTemplate", "title imageUrl color special_card badgeNumber");
        if (!milestone) {
            return res.status(404).json({ success: false, message: "Milestone not found" });
        }
        res.status(200).json({ success: true, milestone });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.updateMilestone = async (req, res) => {
    try {
        const { title, description, smoke_free_days, badgeTemplate } = req.body;

        const milestone = await Milestone.findByIdAndUpdate(
            req.params.id,
            { title, description, smoke_free_days, badgeTemplate },
            { new: true, runValidators: true }
        ).populate("badgeTemplate", "title imageUrl color special_card badgeNumber");

        if (!milestone) {
            return res.status(404).json({ success: false, message: "Milestone not found" });
        }
        res.status(200).json({ success: true, message: "Milestone updated successfully", milestone });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.deleteMilestone = async (req, res) => {
    try {
        const milestone = await Milestone.findByIdAndDelete(req.params.id);
        if (!milestone) {
            return res.status(404).json({ success: false, message: "Milestone not found" });
        }
        // Also remove all user achievements for this milestone
        await UserMilestone.deleteMany({ milestoneId: milestone._id });

        res.status(200).json({ success: true, message: "Milestone deleted successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ─── User: Milestone History ─────────────────────────────────────────────────

/**
 * Returns every milestone achievement for the requesting user, separately
 * (so the same milestone earned twice appears twice), sorted most-recent first.
 * Each entry includes the badge, rank name, smoke_free_days, and achievement date.
 */
exports.getUserAchievedMilestones = async (req, res) => {
    try {
        const userId = req.user.id;
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 100);
        const skip = (page - 1) * limit;

        const totalItems = await UserMilestone.countDocuments({ userId });
        const totalPages = Math.ceil(totalItems / limit);

        const userMilestones = await UserMilestone.find({ userId })
            .populate({
                path: "milestoneId",
                populate: {
                    path: "badgeTemplate",
                    select: "title imageUrl color special_card badgeNumber",
                },
            })
            .sort({ achieved_at: -1 })
            .skip(skip)
            .limit(limit);

        res.status(200).json({
            success: true,
            pagination: {
                currentPage: page,
                totalPages,
                totalItems,
                pageSize: limit,
                itemsCount: userMilestones.length,
                results: userMilestones,
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Manually award a milestone to the requesting user.
 * No duplicate guard — the same milestone can be recorded multiple times
 * (matching the auto-assign re-earn behaviour).
 */
exports.createUserMilestone = async (req, res) => {
    try {
        const { milestoneId } = req.body;
        const userId = req.user.id;

        if (!milestoneId) {
            return res.status(400).json({ success: false, message: "Milestone ID is required" });
        }

        const milestone = await Milestone.findById(milestoneId);
        if (!milestone) {
            return res.status(404).json({ success: false, message: "Milestone not found" });
        }

        const userMilestone = await UserMilestone.create({ userId, milestoneId, achieved_at: new Date() });

        const populated = await userMilestone.populate({
            path: "milestoneId",
            populate: {
                path: "badgeTemplate",
                select: "title imageUrl color special_card badgeNumber",
            },
        });

        res.status(201).json({
            success: true,
            message: "User milestone recorded successfully",
            userMilestone: populated,
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
