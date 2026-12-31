const knowledgeBase = require('../data/petlinkKnowledge.json');

let pool;
try {
  pool = require('../database/supabase/init').pool;
} catch {
  pool = null;
}

const MEDICAL_KEYWORDS = /\b(sick|vomit|vomiting|diarrhea|fever|bleeding|seizure|seizures|poison|poisoned|toxic|injury|injured|limping|cough|sneezing|rash|itching|infection|swollen|breathing|panting|lethargic|not eating|blood|eye|ear|worm|worms|ticks|fleas|rabies|symptom|symptoms|diagnose|medicine|dosage|antibiotic|pain|emergency|vet|veterinarian|heatstroke|dehydrated)\b/i;
const URGENT_MEDICAL_KEYWORDS = /\b(bleeding|seizure|seizures|poison|poisoned|collapse|collapsed|unconscious|trouble breathing|not breathing|choking|hit by|accident|bloat|heatstroke|pale gums|blood in)\b/i;

const SHELTER_INTENT = /\b(shelter|shelters|boarding|board|hostel|kennel|daycare|pickup|stay|stays|sheltered|drop.?off|night|nights)\b/i;
const STORE_INTENT = /\b(store|shop|product|products|food|kibble|treats|toy|toys|collar|leash|bowl|groom|grooming|shampoo|litter|brush|nail|accessory|accessories|buy\s+food|price|pkr|cart|cod|checkout)\b/i;
const MARKETPLACE_INTENT = /\b(marketplace|adopt|adoption|buy\s+a\s+pet|for\s+sale|puppy|puppies|kitten|kittens|persian|labrador|german\s+shepherd|husky|parrot|rabbit|available\s+pets|breed)\b/i;
const MY_PETS_INTENT = /\b(my\s+pet|my\s+pets|my\s+dog|my\s+cat|vaccine|vaccination|vaccinations|booster|due|upcoming|health\s+vault|medical\s+record)\b/i;
const MY_ORDERS_INTENT = /\b(my\s+order|my\s+orders|track|tracking|order\s+id|order\s+status|delivery|shipped|delivered|cod\s+order)\b/i;
const CLINIC_INTENT = /\b(vet|vets|clinic|clinics|doctor|hospital|emergency|nearby|directions)\b/i;

const PAKISTAN_CITIES = ['lahore', 'karachi', 'islamabad', 'rawalpindi', 'faisalabad', 'multan', 'peshawar', 'quetta', 'gujranwala', 'sialkot'];

const tokenize = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

const retrieveStaticKnowledge = (query, limit = 4) => {
  const tokens = tokenize(query);
  const qLower = String(query || '').toLowerCase();

  const scored = knowledgeBase.map((doc) => {
    let score = 0;
    for (const tag of doc.tags || []) {
      if (qLower.includes(tag)) score += 3;
    }
    const contentLower = `${doc.title} ${doc.content}`.toLowerCase();
    for (const tok of tokens) {
      if (contentLower.includes(tok)) score += 1;
    }
    return { doc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const hits = scored.filter((s) => s.score > 0).slice(0, limit).map((s) => s.doc);
  if (hits.length === 0) {
    // Always include platform overview as baseline context
    return [knowledgeBase[0]];
  }
  return hits;
};

const extractCityFromQuery = (query) => {
  const qLower = String(query || '').toLowerCase();
  return PAKISTAN_CITIES.find((c) => qLower.includes(c)) || '';
};

const safeParseJson = (val, fallback) => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
};

/**
 * Builds grounded RAG context by combining PetLink static documentation
 * with live, parameterized PostgreSQL queries scoped strictly to public data
 * and (when authenticated) the requesting user's own records.
 */
async function buildRagContext(userMessage, userId = null) {
  const query = String(userMessage || '').trim();
  const isMedicalQuery = MEDICAL_KEYWORDS.test(query);
  const isUrgentMedical = URGENT_MEDICAL_KEYWORDS.test(query);
  const mentionedCity = extractCityFromQuery(query);

  const staticDocs = retrieveStaticKnowledge(query, 4);
  const sources = [];
  const suggestedActions = [];
  const liveBlocks = [];

  if (staticDocs.length > 0) {
    sources.push('PetLink Guide');
  }

  const addAction = (id, label, target) => {
    if (!suggestedActions.some((a) => a.id === id)) {
      suggestedActions.push({ id, label, target });
    }
  };

  if (isUrgentMedical || isMedicalQuery || CLINIC_INTENT.test(query)) {
    addAction('clinics', isUrgentMedical ? 'Find Emergency Vet Now' : 'Find Nearby Vets', 'clinics');
  }

  if (pool) {
    const dbTasks = [];

    // 1. Live Active Shelters (when asking about shelters/boarding/pickup/city)
    if (SHELTER_INTENT.test(query)) {
      dbTasks.push(
        (async () => {
          try {
            const params = [];
            let sql = `
              SELECT sp.name, sp.city, sp.address, sp."dailyRate", sp.capacity, sp."occupiedSpaces",
                     sp."providesPickup", sp."pickupFee", sp."acceptedSpecies",
                     COALESCE(ROUND(AVG(sr.rating)::numeric, 1), 0)::float AS "avgRating",
                     COUNT(sr.id)::int AS "reviewCount"
              FROM shelter_profiles sp
              LEFT JOIN shelter_reviews sr ON sr."shelterId" = sp.id
              WHERE sp.status IN ('Active', 'Published')
            `;
            if (mentionedCity) {
              params.push(`%${mentionedCity}%`);
              sql += ` AND sp.city ILIKE $${params.length}`;
            }
            sql += ` GROUP BY sp.id ORDER BY "avgRating" DESC, sp."createdAt" DESC LIMIT 6`;

            const { rows } = await pool.query(sql, params);
            if (rows.length > 0) {
              sources.push('Live Shelters');
              addAction('shelter', 'Explore Boarding Shelters', 'shelter');
              const lines = rows.map((s) => {
                const openSpaces = Math.max(0, (Number(s.capacity) || 0) - (Number(s.occupiedSpaces) || 0));
                const species = Array.isArray(s.acceptedSpecies) ? s.acceptedSpecies.join(', ') : 'Pets';
                const ratingStr = s.reviewCount > 0 ? `${s.avgRating}/5 (${s.reviewCount} reviews)` : 'New (no reviews yet)';
                const pickupStr = s.providesPickup
                  ? `Home Pickup available${s.pickupFee ? ` (${Number(s.pickupFee).toLocaleString()} PKR)` : ''}`
                  : 'Self drop-off only';
                return `- ${s.name} (${s.city || 'Pakistan'}, ${s.address || 'verified host'}): ${Number(s.dailyRate || 0).toLocaleString()} PKR/night | ${openSpaces}/${s.capacity || 0} spaces open | Accepts: ${species} | ${pickupStr} | Rating: ${ratingStr}`;
              });
              liveBlocks.push(`LIVE ACTIVE PETLINK SHELTERS (${rows.length} found${mentionedCity ? ` in ${mentionedCity}` : ''}):\n${lines.join('\n')}`);
            } else {
              liveBlocks.push(`LIVE ACTIVE PETLINK SHELTERS: No active shelters currently match${mentionedCity ? ` "${mentionedCity}"` : ''} in the database.`);
              addAction('shelter', 'Browse All Shelters', 'shelter');
            }
          } catch (err) {
            console.warn('[RAG] Shelters query warning:', err.message);
          }
        })()
      );
    }

    // 2. Live Store Products (when asking about food, toys, grooming, prices, products)
    if (STORE_INTENT.test(query)) {
      dbTasks.push(
        (async () => {
          try {
            const stopWords = new Set(['what', 'which', 'best', 'good', 'have', 'show', 'find', 'store', 'shop', 'product', 'products', 'pet', 'pets', 'for', 'the', 'and', 'with', 'under', 'price', 'pkr', 'recommend', 'suggest', 'buy', 'want', 'need', 'some', 'any', 'items']);
            const searchTerms = tokenize(query).filter((w) => w.length >= 3 && !stopWords.has(w)).slice(0, 4);

            let rows = [];
            if (searchTerms.length > 0) {
              const conds = searchTerms.map((_, idx) => `(name ILIKE $${idx + 1} OR brand ILIKE $${idx + 1} OR description ILIKE $${idx + 1})`);
              const params = searchTerms.map((t) => `%${t}%`);
              const res = await pool.query(
                `SELECT name, brand, "salePrice", "regularPrice", price, stock, "stockStatus"
                 FROM products
                 WHERE ${conds.join(' OR ')}
                 ORDER BY "createdAt" DESC
                 LIMIT 6`,
                params
              );
              rows = res.rows || [];
            }

            if (rows.length === 0) {
              const fallbackRes = await pool.query(
                `SELECT name, brand, "salePrice", "regularPrice", price, stock, "stockStatus"
                 FROM products
                 ORDER BY "createdAt" DESC
                 LIMIT 6`
              );
              rows = fallbackRes.rows || [];
            }

            if (rows.length > 0) {
              sources.push('Live Pet Store');
              addAction('shop', 'Open Pet Store', 'shop');
              const lines = rows.map((p) => {
                const effectivePrice = Number(p.salePrice || p.regularPrice || p.price || 0);
                const stockLabel = p.stockStatus || (Number(p.stock) > 0 ? `${p.stock} in stock` : 'Available');
                return `- ${p.name}${p.brand ? ` (${p.brand})` : ''}: PKR ${effectivePrice.toLocaleString()} | Status: ${stockLabel}`;
              });
              liveBlocks.push(`LIVE PETLINK STORE CATALOG (${rows.length} items):\n${lines.join('\n')}`);
            }
          } catch (err) {
            console.warn('[RAG] Products query warning:', err.message);
          }
        })()
      );
    }

    // 3. Live Marketplace Pets (when asking about adopting/buying pets)
    if (MARKETPLACE_INTENT.test(query)) {
      dbTasks.push(
        (async () => {
          try {
            const params = [];
            let sql = `
              SELECT name, species, breed, age, gender, "activeStatus", price, city, "isVaccinated"
              FROM pets
              WHERE "activeStatus" IN ('FOR_SALE', 'FOR_ADOPTION')
            `;
            if (mentionedCity) {
              params.push(`%${mentionedCity}%`);
              sql += ` AND city ILIKE $${params.length}`;
            }
            sql += ` ORDER BY "createdAt" DESC LIMIT 6`;

            const { rows } = await pool.query(sql, params);
            if (rows.length > 0) {
              sources.push('Live Marketplace');
              addAction('marketplace', 'Browse Pet Marketplace', 'marketplace');
              const lines = rows.map((p) => {
                const typeLabel = p.activeStatus === 'FOR_ADOPTION'
                  ? 'Free Adoption'
                  : (p.price ? `For Sale — PKR ${Number(p.price).toLocaleString()}` : 'For Sale (Contact owner)');
                return `- ${p.name} (${p.breed || p.species}, ${p.age || 'age N/A'}, ${p.gender || 'N/A'}): ${typeLabel} | City: ${p.city || 'Pakistan'} | ${p.isVaccinated ? 'Vaccinated' : 'Vaccination not listed'}`;
              });
              liveBlocks.push(`LIVE PETLINK MARKETPLACE LISTINGS (${rows.length} pets):\n${lines.join('\n')}`);
            } else {
              addAction('marketplace', 'Open Pet Marketplace', 'marketplace');
            }
          } catch (err) {
            console.warn('[RAG] Marketplace query warning:', err.message);
          }
        })()
      );
    }

    // 4. Authenticated User's Own Pets & Vaccinations (strictly scoped by userId!)
    if (userId && (MY_PETS_INTENT.test(query) || isMedicalQuery || SHELTER_INTENT.test(query))) {
      dbTasks.push(
        (async () => {
          try {
            const { rows } = await pool.query(
              `SELECT name, species, breed, age, gender, "activeStatus", "isVaccinated", "vaccinationRecords"
               FROM pets
               WHERE "ownerId"::text = $1::text
               ORDER BY "createdAt" DESC
               LIMIT 6`,
              [String(userId)]
            );
            if (rows.length > 0) {
              sources.push('Your Pet Profiles');
              addAction('pets', 'Open My Pets', 'pets');
              const lines = rows.map((p) => {
                const vaxArr = safeParseJson(p.vaccinationRecords, []);
                const vaxSummary = Array.isArray(vaxArr) && vaxArr.length > 0
                  ? vaxArr.slice(0, 3).map((v) => `${v.vaccineName || v.name || 'Vaccine'} (Next due: ${v.nextDueDate || v.dueDate || 'N/A'})`).join('; ')
                  : (p.isVaccinated ? 'Marked vaccinated (no dated logs)' : 'No vaccination logs recorded');
                return `- ${p.name} (${p.breed || p.species}, Age: ${p.age || 'N/A'}, Status: ${p.activeStatus || 'ACTIVE'}): ${vaxSummary}`;
              });
              liveBlocks.push(`USER'S OWN REGISTERED PETS:\n${lines.join('\n')}`);
            }
          } catch (err) {
            console.warn('[RAG] User pets query warning:', err.message);
          }
        })()
      );
    }

    // 5. Authenticated User's Confirmed Store Orders (COD + Paid only)
    if (userId && MY_ORDERS_INTENT.test(query)) {
      dbTasks.push(
        (async () => {
          try {
            const { rows } = await pool.query(
              `SELECT id, amount, currency, status, "paymentMethod", "stripeSessionId", items, "createdAt"
               FROM orders
               WHERE "userId"::text = $1::text
                 AND ("paymentMethod" = 'cod' OR status IN ('paid', 'confirmed_cod', 'confirmed', 'processing', 'shipped', 'dispatched', 'delivered', 'completed'))
               ORDER BY "createdAt" DESC
               LIMIT 5`,
              [String(userId)]
            );
            if (rows.length > 0) {
              sources.push('Your Orders');
              addAction('profile', 'Track My Orders', 'profile');
              const lines = rows.map((o) => {
                const ref = /^PL-/i.test(String(o.stripeSessionId || ''))
                  ? String(o.stripeSessionId).toUpperCase()
                  : `PL-${String(o.id).replace(/-/g, '').slice(0, 8).toUpperCase()}`;
                const itemsArr = safeParseJson(o.items, []);
                const itemNames = Array.isArray(itemsArr) ? itemsArr.map((it) => `${it.name} x${it.quantity || 1}`).join(', ') : 'Store items';
                return `- Order ${ref}: ${o.status} (${o.paymentMethod === 'cod' ? 'COD' : 'Card'}) | PKR ${Number(o.amount || 0).toLocaleString()} | Items: ${itemNames}`;
              });
              liveBlocks.push(`USER'S RECENT CONFIRMED ORDERS:\n${lines.join('\n')}`);
            } else {
              addAction('profile', 'View My Profile & Orders', 'profile');
            }
          } catch (err) {
            console.warn('[RAG] User orders query warning:', err.message);
          }
        })()
      );
    }

    // 6. Authenticated User's Active Shelter Bookings
    if (userId && SHELTER_INTENT.test(query)) {
      dbTasks.push(
        (async () => {
          try {
            const { rows } = await pool.query(
              `SELECT b.status, b."startDate", b."endDate", b."totalAmount", b."paymentStatus",
                      b."pickupOption", b."pickupStatus", b."lastMealNote", s.name AS "shelterName", p.name AS "petName"
               FROM shelter_bookings b
               LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
               LEFT JOIN pets p ON b."petId" = p.id
               WHERE b."ownerId"::text = $1::text
               ORDER BY b."createdAt" DESC
               LIMIT 4`,
              [String(userId)]
            );
            if (rows.length > 0) {
              sources.push('Your Shelter Stays');
              addAction('shelter-stays', 'My Sheltered Pets', 'shelter-stays');
              const lines = rows.map(
                (b) =>
                  `- ${b.petName || 'Pet'} at ${b.shelterName || 'Shelter'}: Status=${b.status}, Payment=${b.paymentStatus || 'Pending'}, Total=PKR ${Number(b.totalAmount || 0).toLocaleString()}, Pickup=${b.pickupStatus || b.pickupOption || 'N/A'}${b.lastMealNote ? `, Last Meal: ${b.lastMealNote}` : ''}`
              );
              liveBlocks.push(`USER'S SHELTER BOOKINGS:\n${lines.join('\n')}`);
            }
          } catch (err) {
            console.warn('[RAG] User bookings query warning:', err.message);
          }
        })()
      );
    }

    await Promise.all(dbTasks);
  }

  const staticContextText = staticDocs
    .map((d) => `### ${d.title}\n${d.content}`)
    .join('\n\n');

  const liveContextText = liveBlocks.length > 0
    ? liveBlocks.join('\n\n')
    : 'No additional live database records were needed for this question.';

  const systemPrompt = [
    'You are the PetLink AI Assistant, a friendly, concise, and trustworthy pet-care and platform guide for PetLink (Pakistan).',
    'STRICT GROUNDING RULES:',
    '1. Answer PetLink platform questions, shelter listings, store products, marketplace listings, pet records, and order statuses STRICTLY using the retrieved PETLINK KNOWLEDGE and LIVE PETLINK DATA provided below.',
    '2. NEVER fabricate shelter availability, prices, stock quantities, phone numbers, clinic hours, or order IDs. If live data does not contain a specific item or shelter, honestly tell the user and guide them to the right PetLink screen.',
    '3. Keep responses well-structured, concise (short paragraphs or bullet points), and use PKR for Pakistani Rupee prices.',
    '4. VETERINARY SAFETY: You provide general informational guidance ONLY — NEVER give a definitive medical diagnosis or prescribe drug dosages. For any health symptoms, clearly note that this is informational guidance and recommend consulting a licensed veterinarian. If symptoms sound urgent (bleeding, seizures, poisoning, collapse, breathing difficulty, severe heatstroke), immediately advise visiting an emergency veterinary clinic using PetLink Find Nearby Vets.',
    '',
    '=== PETLINK KNOWLEDGE BASE ===',
    staticContextText,
    '',
    '=== LIVE PETLINK DATA ===',
    liveContextText
  ].join('\n');

  return {
    systemPrompt,
    sources: Array.from(new Set(sources)),
    suggestedActions: suggestedActions.slice(0, 3),
    isMedicalQuery,
    isUrgentMedical
  };
}

module.exports = {
  buildRagContext
};
