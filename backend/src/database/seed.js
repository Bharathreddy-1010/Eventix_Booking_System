import bcrypt from 'bcryptjs';

function daysFromNowIso(days, hour = 19) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
}

const SAMPLE_EVENTS = [
  {
    event_code: 'CON-2026-ARJ',
    name: 'Arijit Singh Symphony Live',
    description:
      'An unforgettable open-air orchestral concert featuring timeless hits, live strings, and immersive stage lighting.',
    venue: 'NICE Grounds, Bengaluru',
    category: 'concert',
    event_date: daysFromNowIso(12, 14),
    ticket_price_cents: 199900,
    seats_available: 180,
    total_seats: 180,
    image_url:
      'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=80',
  },
  {
    event_code: 'SPT-2026-IND',
    name: 'India vs Australia T20 Clash',
    description:
      'Floodlit international cricket showdown under the stadium lights with electrifying atmosphere and fan zones.',
    venue: 'Narendra Modi Stadium, Ahmedabad',
    category: 'sports',
    event_date: daysFromNowIso(18, 13),
    ticket_price_cents: 299900,
    seats_available: 320,
    total_seats: 320,
    image_url:
      'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=1200&q=80',
  },
  {
    event_code: 'THT-2026-MGL',
    name: 'The Velvet Curtain: Modern Classic',
    description:
      'Award-winning theatrical production blending contemporary choreography, live score, and intimate dramatic staging.',
    venue: 'NCPA Jamshed Bhabha Theatre, Mumbai',
    category: 'theatre',
    event_date: daysFromNowIso(22, 13),
    ticket_price_cents: 125000,
    seats_available: 95,
    total_seats: 95,
    image_url:
      'https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?auto=format&fit=crop&w=1200&q=80',
  },
  {
    event_code: 'CNF-2026-SYS',
    name: 'CraftConf: AI & Distributed Systems',
    description:
      'Full-day engineering conference with keynote talks, live architecture teardowns, and hands-on workshops.',
    venue: 'HICC Novotel, Hyderabad',
    category: 'conference',
    event_date: daysFromNowIso(28, 4),
    ticket_price_cents: 249900,
    seats_available: 210,
    total_seats: 210,
    image_url:
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
  },
  {
    event_code: 'CON-2026-NEON',
    name: 'Neon Pulse Electronic Festival',
    description:
      'Headlining electronic artists, 360-degree kinetic light rigs, and sunset rooftop sets.',
    venue: 'Jio World Garden, Mumbai',
    category: 'concert',
    event_date: daysFromNowIso(34, 15),
    ticket_price_cents: 149900,
    seats_available: 140,
    total_seats: 140,
    image_url:
      'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80',
  },
  {
    event_code: 'SPT-2026-ISL',
    name: 'Super League Derby Night',
    description:
      'Rivalry night under the floodlights with 90 minutes of high-tempo football and supporter choreography.',
    venue: 'Kanteerava Stadium, Bengaluru',
    category: 'sports',
    event_date: daysFromNowIso(40, 14),
    ticket_price_cents: 89900,
    seats_available: 260,
    total_seats: 260,
    image_url:
      'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&q=80',
  },
  {
    event_code: 'THT-2026-SHK',
    name: 'Midnight Sonnets & Stagecraft',
    description:
      'A reimagined chamber theatre evening with live cello accompaniment and minimalist stage design.',
    venue: 'Kamani Auditorium, New Delhi',
    category: 'theatre',
    event_date: daysFromNowIso(45, 13),
    ticket_price_cents: 95000,
    seats_available: 12,
    total_seats: 80,
    image_url:
      'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1200&q=80',
  },
  {
    event_code: 'CNF-2026-DSN',
    name: 'Design & Motion Creative Forum',
    description:
      'Creative technologists, WebGL artists, and product designers sharing real-world interactive craft.',
    venue: 'Bangalore International Centre, Bengaluru',
    category: 'conference',
    event_date: daysFromNowIso(52, 5),
    ticket_price_cents: 179900,
    seats_available: 120,
    total_seats: 120,
    image_url:
      'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80',
  },
];

async function ensureSeedUser(db, { name, email, password, role }) {
  const existing = await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [email]);
  if (existing) {
    return Number(existing.id);
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const inserted = await db.get(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
    [name, email.trim().toLowerCase(), passwordHash, role]
  );
  return Number(inserted.id);
}

export async function seedDatabase(db, config) {
  const primaryAdminId = await ensureSeedUser(db, {
    name: config.adminName,
    email: config.adminEmail,
    password: config.adminPassword,
    role: 'admin',
  });

  await ensureSeedUser(db, {
    name: 'Aarav Mehta',
    email: 'demo@eventix.com',
    password: 'EventixUser123!',
    role: 'user',
  });

  const countRow = await db.get('SELECT COUNT(*) AS count FROM events');
  if (Number(countRow?.count || 0) === 0) {
    await db.withTransaction(async (tx) => {
      for (const evt of SAMPLE_EVENTS) {
        await tx.query(
          `INSERT INTO events (
             created_by, event_code, name, description, venue, category,
             event_date, ticket_price_cents, seats_available, total_seats, image_url
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            primaryAdminId,
            evt.event_code,
            evt.name,
            evt.description,
            evt.venue,
            evt.category,
            evt.event_date,
            evt.ticket_price_cents,
            evt.seats_available,
            evt.total_seats,
            evt.image_url,
          ]
        );
      }
    });
  } else {
    await db.query('UPDATE events SET created_by = $1 WHERE created_by IS NULL', [primaryAdminId]);
  }
}
