// Database side of mistake memory: save classified failures and read the profile back.
const Mistake = require("../models/Mistake");
const ProblemInfo = require("../models/ProblemInfo");
const { fetchProblem } = require("./leetcodeProblem");
const { isValidSlug } = require("./hintLadder");
const { CATEGORIES } = require("./failureExplainer");
const { TRIGGERS, codeHash, buildProfile } = require("./mistakeMemory");

const findMistake = (username, slug, code) =>
  Mistake.findOne({ username, problemSlug: slug || "", codeHash: codeHash(code) }).lean();

// Insert or update one mistake. An "explain" label replaces an "auto" or "fallback" one;
// an "auto" label never replaces anything that is already there.
async function saveMistake({ username, slug, title, verdict, lang, code, classification, classifiedBy }) {
  const key = { username, problemSlug: slug || "", codeHash: codeHash(code) };
  const label = {
    category: classification.category,
    trigger: classification.trigger || "none",
    triggerChecked: Boolean(classification.triggerChecked),
    reason: classification.reason || "",
    classifiedBy
  };
  const base = { problemTitle: title || "", verdict, lang: lang || "", failedAt: new Date() };

  let update;
  if (classifiedBy === "explain") {
    // Explain gives only a category: keep the trigger and reason the auto classifier found, if any.
    const { trigger, triggerChecked, reason, ...rest } = label;
    update = { $set: rest, $setOnInsert: { ...base, trigger, triggerChecked, reason } };
  } else {
    update = { $setOnInsert: { ...base, ...label } };
  }
  const upsert = () => Mistake.findOneAndUpdate(key, update, { upsert: true, new: true, lean: true });
  // Two upserts at once can both try to insert; the loser retries and updates the winner's row.
  const doc = await upsert().catch((err) => (err?.code === 11000 ? upsert() : Promise.reject(err)));
  if (slug && !doc.tags?.length) addTags(doc._id, slug).catch((err) => console.warn(`Could not tag mistake: ${err.message}`));
  return doc;
}

// Topic tags come from the problem cache that "solved this pattern before" also uses.
async function addTags(id, slug) {
  if (!isValidSlug(slug)) return;
  let info = await ProblemInfo.findOne({ slug }).lean();
  if (!info?.tags?.length) {
    const problem = await fetchProblem(slug);
    info = problem;
    await ProblemInfo.updateOne(
      { slug },
      { $set: { title: problem.title, difficulty: problem.difficulty, tags: problem.tags, text: problem.text } },
      { upsert: true }
    );
  }
  if (info?.tags?.length) await Mistake.updateOne({ _id: id }, { $set: { tags: info.tags } });
}

async function categoryCount(username, category) {
  return Mistake.countDocuments({ username, category });
}

// What the extension shows right after a failure is filed.
async function filedView(doc) {
  return {
    category: doc.category,
    categoryLabel: CATEGORIES[doc.category] || doc.category,
    trigger: doc.trigger,
    triggerLabel: doc.trigger && doc.trigger !== "none" ? TRIGGERS[doc.trigger] : "",
    reason: doc.reason || "",
    classifiedBy: doc.classifiedBy,
    categoryCount: await categoryCount(doc.username, doc.category)
  };
}

async function getProfile(username, { days, now = new Date(), until } = {}) {
  const profileDays = Number.isFinite(days) ? days : undefined;
  const end = until || now;
  const since = new Date(end.getTime() - (profileDays || 90) * 86400000);
  const mistakes = await Mistake.find({ username, failedAt: { $gte: since, $lt: new Date(end.getTime() + 1) } })
    .select("category trigger failedAt tags problemSlug problemTitle reason verdict classifiedBy")
    .sort({ failedAt: -1 })
    .lean();
  const profile = buildProfile(mistakes, { now: end, days: profileDays });
  profile.recent = mistakes.slice(0, 5).map((m) => ({
    title: m.problemTitle || m.problemSlug,
    slug: m.problemSlug,
    verdict: m.verdict,
    category: m.category,
    categoryLabel: CATEGORIES[m.category] || m.category,
    triggerLabel: m.trigger && m.trigger !== "none" ? TRIGGERS[m.trigger] : "",
    reason: m.reason,
    failedAt: m.failedAt
  }));
  return profile;
}

module.exports = { findMistake, saveMistake, filedView, getProfile };
