/* =====================================================================
   ACER Innovation Symposium 2027 — project data
   Edit THIS file to change the projects. Nothing in index.html needs to
   change: the project cards, planets, jumper, zone lists and the
   booth counters are all built from the lists below.

   Each project:
     title        Full title shown on the card.
     shortTitle   (optional) Shorter name for the zone list and jumper.
     unit         (optional) Owning unit. Leave '' to hide it.
     description  Short description. Leave '' until it is ready; the card
                  hides the description area while it is empty.
     category     One of the keys in PROJECT_CATEGORIES (sets planet colour).
     zone         One of the keys in PROJECT_ZONES (sets the zone badge).
     original*    originalTitle / originalShortTitle / originalUnit: the real
                  (unmasked) names, kept for future use. NEVER displayed:
                  the page code only reads the fields listed above.
     tags         Extra tags shown as chips, e.g. ['AI', 'Data Analytics'].
                  Leave [] for none.

   The order in each list is the order on the page; S/N is numbered
   automatically. Keep text plain (no HTML).
   ===================================================================== */

const PROJECT_CATEGORIES = {
  ops:      'Ops',
  training: 'Training',
  safety:   'Safety',
  admin:    'Admin'
};

const PROJECT_ZONES = {
  secure: { name: 'Classified Zone' },
  open:   { name: 'Non-Classified Zone' }
};

const PROJECT_GROUPS = [
  {
    id: 'tier1',
    heading: 'Tier 1 Projects (Endorsed) WY 26/27',
    cardTag: 'Tier 1 · Endorsed',
    cardLabel: 'Tier 1 project',          // screen-reader label prefix
    projects: [
      {
        title: 'A',
        originalTitle: 'Project Lantern',
        originalUnit: 'HQ1387',
        unit: 'R5',
        description: '',
        category: 'ops',
        zone: 'secure',
        tags: []
      },
      {
        title: 'B',
        originalTitle: 'Project DIGLETT',
        originalUnit: 'HQ1387',
        unit: 'R5',
        description: '',
        category: 'ops',
        zone: 'secure',
        tags: []
      },
      {
        title: 'C',
        originalTitle: 'Project LATTICE',
        originalUnit: 'HQ1503',
        unit: 'STEC',
        description: '',
        category: 'training',
        zone: 'open',
        tags: []
      },
      {
        title: 'D',
        originalTitle: 'Ship Entity Exploration Knowledge Extraction Repository (SEEKER)',
        originalShortTitle: 'SEEKER',
        shortTitle: 'D',
        unit: 'SAC',
        description: '',
        category: 'ops',
        zone: 'secure',
        tags: []
      },
      {
        title: 'E',
        originalTitle: 'Hydra XML Info Viewer (Hydra XIV)',
        originalShortTitle: 'Hydra XIV',
        shortTitle: 'E',
        unit: 'SAC',
        description: '',
        category: 'ops',
        zone: 'secure',
        tags: []
      },
      {
        title: 'F',
        originalTitle: 'Safety Otter',
        unit: 'Ops Br',
        description: '',
        category: 'safety',
        zone: 'open',
        tags: []
      }
    ]
  },
  {
    id: 'hack26',
    heading: 'HACK 26 Top 3 Winners',
    cardTag: '#HACK26 Top 3',
    cardLabel: 'HACK 26 winner',
    projects: [
      {
        title: 'G',
        originalTitle: 'Team 3 - Admin Hub',
        description: '',
        category: 'admin',
        zone: 'open',
        tags: []
      },
      {
        title: 'H',
        originalTitle: 'Team 10 - ACERVerse',
        description: '',
        category: 'admin',
        zone: 'open',
        tags: []
      },
      {
        title: 'I',
        originalTitle: 'Team 2 - HR Parade State',
        description: '',
        category: 'admin',
        zone: 'open',
        tags: []
      }
    ]
  }
];
