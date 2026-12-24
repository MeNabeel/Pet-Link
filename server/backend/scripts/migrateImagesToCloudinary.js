/**
 * One-time migration script: Moves existing Base64 Data URI images & documents
 * stored in Supabase PostgreSQL columns to Cloudinary and replaces them with
 * optimized HTTPS CDN URLs.
 *
 * Usage:
 *   node scripts/migrateImagesToCloudinary.js --dry-run   (preview only)
 *   node scripts/migrateImagesToCloudinary.js             (perform migration)
 */
const { Buffer } = require('buffer');
const { Pool } = require('pg');
const dotenv = require('dotenv');
const {
  isCloudinaryConfigured,
  isBase64DataUri,
  uploadToCloudinary
} = require('../utils/cloudinary');

dotenv.config();

const isDryRun = process.argv.includes('--dry-run');

if (!isDryRun && !isCloudinaryConfigured()) {
  console.error(
    'ERROR: Missing Cloudinary credentials. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in server/backend/.env first.'
  );
  process.exit(1);
}

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
  console.error('ERROR: Missing DATABASE_URL / DIRECT_URL in server/backend/.env.');
  process.exit(1);
}

const isSupabaseOrProd =
  process.env.NODE_ENV === 'production' ||
  connectionString.includes('supabase') ||
  connectionString.includes('pooler.supabase.com');

const pool = new Pool({
  connectionString,
  ssl: isSupabaseOrProd ? { rejectUnauthorized: false } : false
});

const stats = {
  scannedRows: 0,
  migratedFiles: 0,
  failedFiles: 0,
  savedBytes: 0
};

async function migrateSingleValue(value, folder, label) {
  if (!isBase64DataUri(value)) {
    return { changed: false, value };
  }

  const byteLen = Buffer.byteLength(value, 'utf8');
  if (isDryRun) {
    console.log(`[DRY-RUN] Would upload ${label} (${(byteLen / 1024).toFixed(1)} KB) -> ${folder}`);
    stats.migratedFiles += 1;
    stats.savedBytes += byteLen;
    return { changed: false, value };
  }

  try {
    const uploaded = await uploadToCloudinary(value, folder);
    stats.migratedFiles += 1;
    stats.savedBytes += Math.max(0, byteLen - Buffer.byteLength(uploaded.url, 'utf8'));
    console.log(`[OK] Migrated ${label} (${(byteLen / 1024).toFixed(1)} KB) -> ${uploaded.url}`);
    return { changed: true, value: uploaded.url };
  } catch (err) {
    stats.failedFiles += 1;
    console.error(`[FAIL] ${label}: ${err.message}`);
    return { changed: false, value };
  }
}

async function migrateUsers() {
  console.log('\n--- Scanning users ---');
  const { rows } = await pool.query(`
    SELECT id, "profilePic", "coverPhoto"
    FROM users
    WHERE "profilePic" LIKE 'data:%' OR "coverPhoto" LIKE 'data:%'
  `);

  for (const row of rows) {
    stats.scannedRows += 1;
    const picRes = await migrateSingleValue(row.profilePic, 'petlink/profiles', `users(${row.id}).profilePic`);
    const coverRes = await migrateSingleValue(row.coverPhoto, 'petlink/covers', `users(${row.id}).coverPhoto`);

    if (!isDryRun && (picRes.changed || coverRes.changed)) {
      await pool.query(
        `UPDATE users SET "profilePic" = $1, "coverPhoto" = $2, "updatedAt" = NOW() WHERE id = $3`,
        [picRes.value, coverRes.value, row.id]
      );
    }
  }
}

async function migratePets() {
  console.log('\n--- Scanning pets ---');
  const { rows } = await pool.query(`SELECT id, image, documents, "medicalRecords" FROM pets`);

  for (const row of rows) {
    let rowChanged = false;
    let nextImage = row.image;
    let nextDocuments = row.documents;
    let nextMedicalRecords = row.medicalRecords;

    if (isBase64DataUri(row.image)) {
      stats.scannedRows += 1;
      const imgRes = await migrateSingleValue(row.image, 'petlink/pets', `pets(${row.id}).image`);
      if (imgRes.changed) {
        nextImage = imgRes.value;
        rowChanged = true;
      }
    }

    if (Array.isArray(row.documents) && row.documents.length > 0) {
      let docsChanged = false;
      const updatedDocs = [];
      for (let i = 0; i < row.documents.length; i += 1) {
        const doc = row.documents[i];
        if (doc && isBase64DataUri(doc.data)) {
          const docRes = await migrateSingleValue(doc.data, 'petlink/documents', `pets(${row.id}).documents[${i}]`);
          if (docRes.changed) {
            updatedDocs.push({ ...doc, data: docRes.value });
            docsChanged = true;
          } else {
            updatedDocs.push(doc);
          }
        } else {
          updatedDocs.push(doc);
        }
      }
      if (docsChanged) {
        nextDocuments = updatedDocs;
        rowChanged = true;
      }
    }

    if (Array.isArray(row.medicalRecords) && row.medicalRecords.length > 0) {
      let medChanged = false;
      const updatedRecords = [];
      for (let i = 0; i < row.medicalRecords.length; i += 1) {
        const rec = row.medicalRecords[i];
        if (rec && Array.isArray(rec.attachments) && rec.attachments.some(isBase64DataUri)) {
          const updatedAtts = [];
          for (let j = 0; j < rec.attachments.length; j += 1) {
            const attRes = await migrateSingleValue(
              rec.attachments[j],
              'petlink/medical-records',
              `pets(${row.id}).medicalRecords[${i}].attachments[${j}]`
            );
            updatedAtts.push(attRes.value);
            if (attRes.changed) medChanged = true;
          }
          updatedRecords.push({ ...rec, attachments: updatedAtts });
        } else {
          updatedRecords.push(rec);
        }
      }
      if (medChanged) {
        nextMedicalRecords = updatedRecords;
        rowChanged = true;
      }
    }

    if (!isDryRun && rowChanged) {
      await pool.query(
        `UPDATE pets SET image = $1, documents = $2, "medicalRecords" = $3, "updatedAt" = NOW() WHERE id = $4`,
        [nextImage, JSON.stringify(nextDocuments || []), JSON.stringify(nextMedicalRecords || []), row.id]
      );
    }
  }
}

async function migrateProducts() {
  console.log('\n--- Scanning products ---');
  const { rows } = await pool.query(`SELECT id, images, "ogImage", variants FROM products`);

  for (const row of rows) {
    let rowChanged = false;
    let nextImages = Array.isArray(row.images) ? [...row.images] : [];
    let nextOgImage = row.ogImage;
    let nextVariants = row.variants;

    if (nextImages.some(isBase64DataUri)) {
      stats.scannedRows += 1;
      for (let i = 0; i < nextImages.length; i += 1) {
        const res = await migrateSingleValue(nextImages[i], 'petlink/products', `products(${row.id}).images[${i}]`);
        if (res.changed) {
          nextImages[i] = res.value;
          rowChanged = true;
        }
      }
    }

    if (isBase64DataUri(row.ogImage)) {
      const res = await migrateSingleValue(row.ogImage, 'petlink/products', `products(${row.id}).ogImage`);
      if (res.changed) {
        nextOgImage = res.value;
        rowChanged = true;
      }
    }

    if (Array.isArray(row.variants) && row.variants.some((v) => v && isBase64DataUri(v.image))) {
      const updatedVars = [];
      for (let i = 0; i < row.variants.length; i += 1) {
        const v = row.variants[i];
        if (v && isBase64DataUri(v.image)) {
          const res = await migrateSingleValue(v.image, 'petlink/products', `products(${row.id}).variants[${i}].image`);
          updatedVars.push({ ...v, image: res.value });
          if (res.changed) rowChanged = true;
        } else {
          updatedVars.push(v);
        }
      }
      nextVariants = updatedVars;
    }

    if (!isDryRun && rowChanged) {
      await pool.query(
        `UPDATE products SET images = $1, "ogImage" = $2, variants = $3, "updatedAt" = NOW() WHERE id = $4`,
        [nextImages, nextOgImage, JSON.stringify(nextVariants || []), row.id]
      );
    }
  }
}

async function migrateCategories() {
  console.log('\n--- Scanning categories ---');
  const { rows } = await pool.query(`SELECT id, image FROM categories WHERE image LIKE 'data:%'`);

  for (const row of rows) {
    stats.scannedRows += 1;
    const res = await migrateSingleValue(row.image, 'petlink/categories', `categories(${row.id}).image`);
    if (!isDryRun && res.changed) {
      await pool.query(`UPDATE categories SET image = $1, "updatedAt" = NOW() WHERE id = $2`, [res.value, row.id]);
    }
  }
}

async function migrateShelters() {
  console.log('\n--- Scanning shelter_profiles & shelter_services ---');
  try {
    const { rows: profiles } = await pool.query(`SELECT id, logo FROM shelter_profiles WHERE logo LIKE 'data:%'`);
    for (const row of profiles) {
      stats.scannedRows += 1;
      const res = await migrateSingleValue(row.logo, 'petlink/shelters', `shelter_profiles(${row.id}).logo`);
      if (!isDryRun && res.changed) {
        await pool.query(`UPDATE shelter_profiles SET logo = $1, "updatedAt" = NOW() WHERE id = $2`, [res.value, row.id]);
      }
    }

    const { rows: services } = await pool.query(`SELECT id, images FROM shelter_services`);
    for (const row of services) {
      if (Array.isArray(row.images) && row.images.some(isBase64DataUri)) {
        stats.scannedRows += 1;
        const nextImages = [...row.images];
        let changed = false;
        for (let i = 0; i < nextImages.length; i += 1) {
          const res = await migrateSingleValue(nextImages[i], 'petlink/shelters', `shelter_services(${row.id}).images[${i}]`);
          if (res.changed) {
            nextImages[i] = res.value;
            changed = true;
          }
        }
        if (!isDryRun && changed) {
          await pool.query(`UPDATE shelter_services SET images = $1, "updatedAt" = NOW() WHERE id = $2`, [nextImages, row.id]);
        }
      }
    }
  } catch (err) {
    console.warn('Shelter tables skipped:', err.message);
  }
}

async function main() {
  console.log(`Starting Base64 -> Cloudinary migration${isDryRun ? ' (DRY RUN)' : ''}...`);
  try {
    await migrateUsers();
    await migratePets();
    await migrateProducts();
    await migrateCategories();
    await migrateShelters();

    console.log('\n========================================');
    console.log(`Migration ${isDryRun ? 'Dry-Run ' : ''}Summary:`);
    console.log(`  Rows with Base64 found: ${stats.scannedRows}`);
    console.log(`  Files ${isDryRun ? 'to migrate' : 'migrated'}:        ${stats.migratedFiles}`);
    console.log(`  Failed uploads:         ${stats.failedFiles}`);
    console.log(`  DB size reduced by:     ${(stats.savedBytes / (1024 * 1024)).toFixed(2)} MB`);
    console.log('========================================\n');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
