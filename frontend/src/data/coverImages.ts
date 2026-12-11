import type { EventCategory } from '../types';

export interface CoverImageOption {
  id: string;
  category: EventCategory;
  label: string;
  url: string;
}

export const EVENT_COVER_IMAGES: CoverImageOption[] = [
  // Music / Concerts (6)
  {
    id: 'concert-01',
    category: 'concert',
    label: 'Orchestral Stage & Crowd Lights',
    url: '/images/covers/concert-01.jpg',
  },
  {
    id: 'concert-02',
    category: 'concert',
    label: 'Electronic Festival Lasers',
    url: '/images/covers/concert-02.jpg',
  },
  {
    id: 'concert-03',
    category: 'concert',
    label: 'Festival Confetti & Spotlights',
    url: '/images/covers/concert-03.jpg',
  },
  {
    id: 'concert-04',
    category: 'concert',
    label: 'Arena Crowd & Stage Beams',
    url: '/images/covers/concert-04.jpg',
  },
  {
    id: 'concert-05',
    category: 'concert',
    label: 'Live Rock Guitar Performance',
    url: '/images/covers/concert-05.jpg',
  },
  {
    id: 'concert-06',
    category: 'concert',
    label: 'Main Stage Night Festival',
    url: '/images/covers/concert-06.jpg',
  },

  // Sports (6)
  {
    id: 'sports-01',
    category: 'sports',
    label: 'Floodlit Cricket Stadium',
    url: '/images/covers/sports-01.jpg',
  },
  {
    id: 'sports-02',
    category: 'sports',
    label: 'Night Football Pitch Derby',
    url: '/images/covers/sports-02.jpg',
  },
  {
    id: 'sports-03',
    category: 'sports',
    label: 'National Cricket Floodlights',
    url: '/images/covers/sports-03.jpg',
  },
  {
    id: 'sports-04',
    category: 'sports',
    label: 'Illuminated Football Arena',
    url: '/images/covers/sports-04.jpg',
  },
  {
    id: 'sports-05',
    category: 'sports',
    label: 'Indoor Basketball Court Match',
    url: '/images/covers/sports-05.jpg',
  },
  {
    id: 'sports-06',
    category: 'sports',
    label: 'Floodlit Tennis Stadium Panorama',
    url: '/images/covers/sports-06.jpg',
  },

  // Theatre (6)
  {
    id: 'theatre-01',
    category: 'theatre',
    label: 'Grand Theatre Balcony & Velvet Hall',
    url: '/images/covers/theatre-01.jpg',
  },
  {
    id: 'theatre-02',
    category: 'theatre',
    label: 'Dramatic Stage Curtain Spotlight',
    url: '/images/covers/theatre-02.jpg',
  },
  {
    id: 'theatre-03',
    category: 'theatre',
    label: 'Opera Garnier Grand Stage',
    url: '/images/covers/theatre-03.jpg',
  },
  {
    id: 'theatre-04',
    category: 'theatre',
    label: 'Royal Albert Hall Concert Stage',
    url: '/images/covers/theatre-04.jpg',
  },
  {
    id: 'theatre-05',
    category: 'theatre',
    label: 'Royal Ballet Curtain Call',
    url: '/images/covers/theatre-05.jpg',
  },
  {
    id: 'theatre-06',
    category: 'theatre',
    label: 'Classical Stage Drama Performance',
    url: '/images/covers/theatre-06.jpg',
  },

  // Conferences (6)
  {
    id: 'conference-01',
    category: 'conference',
    label: 'Conference Auditorium Keynote',
    url: '/images/covers/conference-01.jpg',
  },
  {
    id: 'conference-02',
    category: 'conference',
    label: 'Tech Forum Speaker & Screen',
    url: '/images/covers/conference-02.jpg',
  },
  {
    id: 'conference-03',
    category: 'conference',
    label: 'Web Summit Main Keynote Stage',
    url: '/images/covers/conference-03.jpg',
  },
  {
    id: 'conference-04',
    category: 'conference',
    label: 'TechCrunch Disrupt Panel Stage',
    url: '/images/covers/conference-04.jpg',
  },
  {
    id: 'conference-05',
    category: 'conference',
    label: 'Symposium Keynote Presentation',
    url: '/images/covers/conference-05.jpg',
  },
  {
    id: 'conference-06',
    category: 'conference',
    label: 'Full Developer Auditorium Talk',
    url: '/images/covers/conference-06.jpg',
  },
];

export function getDefaultCoverForCategory(category: EventCategory): string {
  return (
    EVENT_COVER_IMAGES.find((img) => img.category === category)?.url ||
    EVENT_COVER_IMAGES[0].url
  );
}
