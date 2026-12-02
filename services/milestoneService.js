const Milestone = require("../models/Milestones");
const UserMilestone = require("../models/UserMilestone");
const { getLocalToday } = require("../utils/timezone");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Auto-assign milestones to a user based on their current smoke-free streak.
 *
 * Re-earn logic: a milestone can be earned again after a streak reset.
 * We only skip it if the user already earned it within the CURRENT streak window
 * (i.e., achieved_at >= streak start date). This mirrors the badge re-earn logic.
 *
 * @param {String} userId
 * @param {Number} currentStreak - smoke-free day count (from getSmokeFreeStreak)
 * @param {String} timezone      - user's IANA timezone
 * @returns {Array} newly created UserMilestone documents (populated)
 */
const checkAndAssignMilestone = async (userId, currentStreak, timezone) => {
    if (!currentStreak || currentStreak <= 0) return [];

    try {
        const eligibleMilestones = await Milestone.find({
            smoke_free_days: { $lte: currentStreak },
        }).lean();

        if (!eligibleMilestones.length) return [];

        // Streak window: today back to streak start
        const today = getLocalToday(timezone);
        const streakStart = new Date(today.getTime() - currentStreak * MS_PER_DAY);

        // Already awarded within this streak window — skip those
        const earnedInStreak = await UserMilestone.find({
            userId,
            milestoneId: { $in: eligibleMilestones.map((m) => m._id) },
            achieved_at: { $gte: streakStart },
        }).select("milestoneId").lean();

        const earnedIds = new Set(earnedInStreak.map((m) => m.milestoneId.toString()));

        const toAssign = eligibleMilestones.filter((m) => !earnedIds.has(m._id.toString()));
        if (!toAssign.length) return [];

        const docs = toAssign.map((m) => ({
            userId,
            milestoneId: m._id,
            achieved_at: new Date(),
        }));

        const inserted = await UserMilestone.insertMany(docs);

        const populated = await UserMilestone.find({
            _id: { $in: inserted.map((d) => d._id) },
        }).populate({
            path: "milestoneId",
            populate: {
                path: "badgeTemplate",
                select: "title imageUrl color special_card badgeNumber",
            },
        });

        return populated;
    } catch (error) {
        console.error("[milestoneService] Auto-assign error:", error.message);
        return [];
    }
};

module.exports = { checkAndAssignMilestone };
