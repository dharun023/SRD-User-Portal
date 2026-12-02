import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import { v2 as cloudinary } from 'cloudinary';

const sql = neon(process.env.DATABASE_URL);

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

async function cleanup() {
  // Replace "images" and "created_at" with your table and column names
  const oldRows = await sql`
    SELECT id, public_id
    FROM images
    WHERE created_at <= NOW() - INTERVAL '1 days'
  `;

  console.log(`Found ${oldRows.length} old records`);

  for (const row of oldRows) {
    try {
      // Delete from Cloudinary first
      await cloudinary.uploader.destroy(row.public_id, { resource_type: 'image' });

      // Then delete the row from Neon
      await sql`DELETE FROM images WHERE id = ${row.id}`;

      console.log(`Deleted ${row.public_id}`);
    } catch (err) {
      console.error(`Failed for ${row.public_id}:`, err.message);
    }
  }
}

cleanup().catch(console.error);