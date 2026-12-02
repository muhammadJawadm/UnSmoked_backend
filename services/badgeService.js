const BadgeTemplate = require("../models/BadgeTemplate");
const Badges = require("../models/Badges");
const User = require("../models/User");
const { getLocalToday } = require("../utils/timezone");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Shared populate fields for badge templates
const BADGE_POPULATE_FIELDS =
    "title description imageUrl type conditionValue badgeNumber color special_card";

/**
 * Check and auto-assign badges for NON-STREAK milestone types
 * (completion, competition, milestone).
 * These are one-time-per-template — once earned, never re-awarded.
 *
 * @param {String} userId
 * @param {String} milestoneType - "completion" | "competition" | "milestone"
 * @param {Number} currentValue
 * @returns {Array} newly assigned badge documents
 */
const checkAndAssignBadge = async (userId, milestoneType, currentValue) => {
    try {
        const eligibleTemplates = await BadgeTemplate.find({
            type: milestoneType,
            conditionValue: { $lte: currentValue },
            isActive: true,
        });

        if (!eligibleTemplates.length) return [];

        const existingBadges = await Badges.find({
            userId,
            badge: { $in: eligibleTemplates.map((t) => t._id) },
        }).select("badge");

        const existingBadgeIds = new Set(
            existingBadges.map((b) => b.badge.toString())
        );

        const newTemplates = eligibleTemplates.filter(
            (t) => !existingBadgeIds.has(t._id.toString())
        );

        if (!newTemplates.length) return [];

        const badgeDocs = newTemplates.map((t) => ({
            userId,
            badge: t._id,
            earnedAt: new Date(),
            isNew: true,
        }));

        const assignedBadges = await Badges.insertMany(badgeDocs);

        await User.findByIdAndUpdate(userId, {
            $addToSet: { badges: { $each: newTemplates.map((t) => t._id) } },
        });

        const populated = await Badges.find({
            _id: { $in: assignedBadges.map((b) => b._id) },
        }).populate("badge", BADGE_POPULATE_FIELDS);

        return populated;
    } catch (error) {
        console.error("Badge auto-assignment error:", error.message);
        return [];
    }
};

/**
 * Check and auto-assign STREAK badges.
 * Re-earn logic: a streak badge can be earned again after a streak reset.
 * We skip it only if it was already earned within the CURRENT streak window
 * (earnedAt >= streak start date). This means breaking and rebuilding a 30-day
 * streak awards the badge a second time.
 *
 * @param {String} userId
 * @param {Number} currentStreak - smoke-free day count
 * @param {String} timezone      - user's IANA timezone
 * @returns {Array} newly assigned badge documents
 */
const checkAndAssignStreakBadge = async (userId, currentStreak, timezone) => {
    if (!currentStreak || currentStreak <= 0) return [];

    try {
        const eligibleTemplates = await BadgeTemplate.find({
            type: "streak",
            conditionValue: { $lte: currentStreak },
            isActive: true,
        });

        if (!eligibleTemplates.length) return [];

        // Streak window: today going back streak days
        const today = getLocalToday(timezone);
        const streakStart = new Date(today.getTime() - currentStreak * MS_PER_DAY);

        // Already earned within the current streak window — skip those
        const earnedInStreak = await Badges.find({
            userId,
            badge: { $in: eligibleTemplates.map((t) => t._id) },
            earnedAt: { $gte: streakStart },
        }).select("badge").lean();

        const earnedIds = new Set(earnedInStreak.map((b) => b.badge.toString()));

        const newTemplates = eligibleTemplates.filter(
            (t) => !earnedIds.has(t._id.toString())
        );

        if (!newTemplates.length) return [];

        const badgeDocs = newTemplates.map((t) => ({
            userId,
            badge: t._id,
            earnedAt: new Date(),
            isNew: true,
        }));

        const assignedBadges = await Badges.insertMany(badgeDocs);

        // Keep User.badges array in sync (addToSet so the ref exists for quick checks)
        await User.findByIdAndUpdate(userId, {
            $addToSet: { badges: { $each: newTemplates.map((t) => t._id) } },
        });

        const populated = await Badges.find({
            _id: { $in: assignedBadges.map((b) => b._id) },
        }).populate("badge", BADGE_POPULATE_FIELDS);

        return populated;
    } catch (error) {
        console.error("Streak badge auto-assignment error:", error.message);
        return [];
    }
};

/**
 * Get all badges earned by a user, deduplicated by template.
 * If the same badge was earned multiple times (re-earned after streak reset),
 * it appears once with a `count` field (e.g. 2×).
 *
 * @param {String} userId
 * @returns {Array} [{ badge, count, firstEarnedAt, lastEarnedAt }, ...]
 */
const getUserBadges = async (userId) => {
    const all = await Badges.find({ userId })
        .populate("badge", BADGE_POPULATE_FIELDS)
        .sort({ earnedAt: -1 })
        .lean();

    // Group by badge template _id
    const grouped = new Map();
    for (const b of all) {
        if (!b.badge) continue; // orphaned record — skip
        const key = b.badge._id.toString();
        if (!grouped.has(key)) {
            grouped.set(key, {
                badge: b.badge,
                count: 0,
                firstEarnedAt: b.earnedAt,
                lastEarnedAt: b.earnedAt,
                isNew: false,
                newAssignmentIds: [],  // assignment _ids still unread (isNew: true)
            });
        }
        const entry = grouped.get(key);
        entry.count += 1;
        if (b.earnedAt < entry.firstEarnedAt) entry.firstEarnedAt = b.earnedAt;
        // lastEarnedAt is already the most recent (sorted desc above)
        if (b.isNew) {
            entry.isNew = true;
            entry.newAssignmentIds.push(b._id);
        }
    }

    // Sort by lastEarnedAt descending
    return [...grouped.values()].sort(
        (a, b) => new Date(b.lastEarnedAt) - new Date(a.lastEarnedAt)
    );
};

module.exports = {
    checkAndAssignBadge,
    checkAndAssignStreakBadge,
    getUserBadges,
};
