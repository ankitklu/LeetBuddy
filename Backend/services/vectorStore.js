// Nearest-neighbour search over a user's solved problems.
//
//   "atlas":  MongoDB Atlas Vector Search ($vectorSearch) with an approximate index, filtered by user.
//   "memory": any other MongoDB (e.g. a local mongod): load the user's vectors and compute cosine
//             similarity in Node. Exact, and fine for the few hundred problems one person solves.
const SolvedProblem = require("../models/SolvedProblem");
const { cosine, DIMENSIONS } = require("./embeddings");

const INDEX_NAME = "solved_vector_index";

const INDEX_DEFINITION = {
  fields: [
    { type: "vector", path: "embedding", numDimensions: DIMENSIONS, similarity: "cosine" },
    { type: "filter", path: "username" },
    { type: "filter", path: "embeddingModel" },
    { type: "filter", path: "slug" }
  ]
};

let atlasReady = false;
let atlasAvailable = false; // the server supports search indexes (Atlas), even if ours is still building
let lastCheck = 0;

// Creates the Atlas index if missing and records whether it can be queried. Never throws:
// on a non-Atlas server listSearchIndexes fails and we stay in memory mode.
async function ensureVectorIndex(model = SolvedProblem) {
  try {
    const coll = model.collection;
    lastCheck = Date.now();
    let [index] = await coll.listSearchIndexes(INDEX_NAME).toArray();
    atlasAvailable = true;
    if (!index) {
      await model.createCollection().catch(() => {}); // Atlas can't index a collection that doesn't exist yet
      await coll.createSearchIndex({ name: INDEX_NAME, type: "vectorSearch", definition: INDEX_DEFINITION });
      console.log(`Vector search: creating Atlas index "${INDEX_NAME}" (takes about a minute)`);
      [index] = await coll.listSearchIndexes(INDEX_NAME).toArray();
    }
    atlasReady = Boolean(index?.queryable);
    console.log(`Vector search: ${atlasReady ? "Atlas $vectorSearch" : "in-memory cosine until the Atlas index is ready"}`);
  } catch (err) {
    atlasReady = false;
    console.log(`Vector search: in-memory cosine (Atlas Vector Search not available: ${err.message.split("\n")[0]})`);
  }
  return atlasReady;
}

function searchMode() {
  return atlasReady ? "atlas" : "memory";
}

async function searchAtlas({ username, embeddingModel, vector, excludeSlug, limit }) {
  const docs = await SolvedProblem.aggregate([
    {
      $vectorSearch: {
        index: INDEX_NAME,
        path: "embedding",
        queryVector: vector,
        numCandidates: Math.max(100, limit * 20),
        limit,
        filter: { username, embeddingModel, slug: { $ne: excludeSlug } }
      }
    },
    { $project: { embedding: 0, score: { $meta: "vectorSearchScore" } } }
  ]);
  // Atlas reports cosine scores as (1 + cosine) / 2; convert back so both modes speak cosine.
  return docs.map(({ score, ...doc }) => ({ ...doc, similarity: 2 * score - 1 }));
}

async function searchMemory({ username, embeddingModel, vector, excludeSlug, limit }) {
  const docs = await SolvedProblem.find({ username, embeddingModel, slug: { $ne: excludeSlug } })
    .select("+embedding")
    .lean();
  return docs
    .map(({ embedding, ...doc }) => ({ ...doc, similarity: cosine(vector, embedding) }))
    .filter((d) => Number.isFinite(d.similarity))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);
}

// Returns { mode, matches: [{ ...solvedProblem, similarity }] }, most similar first.
async function searchSimilar(query) {
  // A new Atlas index is not queryable for a minute or so; look again now and then.
  if (!atlasReady && atlasAvailable && Date.now() - lastCheck > 60000) await ensureVectorIndex();
  if (atlasReady) {
    try {
      return { mode: "atlas", matches: await searchAtlas(query) };
    } catch (err) {
      console.warn(`Atlas vector search failed, using in-memory cosine: ${err.message}`);
      atlasReady = false;
    }
  }
  return { mode: "memory", matches: await searchMemory(query) };
}

module.exports = { ensureVectorIndex, searchSimilar, searchMode, INDEX_NAME, INDEX_DEFINITION };
